// Seed v2: about 360 demo reports with replayed lifecycles and engagement (docs/DATABASE_DESIGN.md
// §13). The rows are planned in report-plan.ts and inserted here in one transaction.
//
// Report rows can never be deleted (their status history is append-only), so this step runs only
// on a database without demo reports. `--fresh` empties the tables and rebuilds everything.
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { SEED_ADMINS, SEED_CITIZENS, SEED_STAFF } from "./data/people.ts";
import { finalizePlan, planReportSeed, type PlanRefs } from "./report-plan.ts";

export type ReportSeedResult =
  | { skipped: true; existing: number }
  | { skipped: false; counts: Record<string, number>; statuses: Record<string, number> };

export async function seedReports(db: PrismaClient, refs: Omit<PlanRefs, "users">, now: Date): Promise<ReportSeedResult> {
  const existing = await db.report.count({ where: { isDemo: true } });
  if (existing > 0) return { skipped: true, existing };

  const emails = [...SEED_ADMINS, ...SEED_STAFF, ...SEED_CITIZENS].map((u) => u.email);
  const users = await db.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true } });
  const plan = planReportSeed({ ...refs, users: new Map(users.map((u) => [u.email, u.id])) }, now);

  await db.$transaction(
    async (tx) => {
      // Inserted oldest first, so the sequence gives older reports lower public numbers.
      await tx.report.createMany({ data: plan.reports });
      const ids = plan.reports.map((r) => r.id).filter((id): id is string => typeof id === "string");
      const numbers = await tx.report.findMany({ where: { id: { in: ids } }, select: { id: true, number: true } });
      finalizePlan(plan, new Map(numbers.map((r) => [r.id, r.number])));

      // Feedback before history (REOPENED rows cite it); comments before notifications.
      await tx.resolutionFeedback.createMany({ data: plan.feedback });
      await tx.reportStatusHistory.createMany({ data: plan.history });
      await tx.reportAssignment.createMany({ data: plan.assignments });
      await tx.reportComment.createMany({ data: plan.comments });
      await tx.reportVote.createMany({ data: plan.votes });
      await tx.reportFollower.createMany({ data: plan.followers });
      await tx.savedReport.createMany({ data: plan.saved });
      // Simulated activity never becomes a push on a real phone (ADR 028): the rows leave the outbox at once.
      await tx.notification.createMany({ data: plan.notifications.map((n) => ({ ...n, pushPending: false })) });

      // Demo accounts predate their seeded activity; memberships predate the first staff action.
      for (const [id, createdAt] of plan.accountsSince) {
        await tx.user.updateMany({ where: { id, createdAt: { gt: createdAt } }, data: { createdAt } });
      }
      for (const [userId, grantedAt] of plan.membershipsSince) {
        await tx.institutionMembership.updateMany({
          where: { userId, revokedAt: null, grantedAt: { gt: grantedAt } },
          data: { grantedAt, createdAt: grantedAt },
        });
      }
    },
    { maxWait: 10_000, timeout: 120_000 },
  );

  const statuses: Record<string, number> = {};
  for (const r of plan.reports) statuses[r.status ?? "SUBMITTED"] = (statuses[r.status ?? "SUBMITTED"] ?? 0) + 1;
  return {
    skipped: false,
    statuses,
    counts: {
      reports: plan.reports.length,
      history: plan.history.length,
      assignments: plan.assignments.length,
      votes: plan.votes.length,
      comments: plan.comments.length,
      followers: plan.followers.length,
      saved: plan.saved.length,
      feedback: plan.feedback.length,
      notifications: plan.notifications.length,
    },
  };
}
