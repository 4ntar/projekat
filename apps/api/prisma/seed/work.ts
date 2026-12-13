// Demo field tasks (Phase 14.4, docs/DATABASE_DESIGN.md §13). Every seeded worker (data/people.ts) gets up to
// two OPEN tasks on demo reports of their own institution that can still take field work, given by one of
// its officers. Only open tasks: completion photos cannot be invented, so no demo task is submitted,
// returned or approved. Like the reports, this step runs once; `--fresh` rebuilds it.
import { ACTIVE_WORK_TASK_STATES, REPORT_STATUSES, reportAcceptsWork } from "@mojgrad/shared";
import type { PrismaClient } from "../../src/generated/prisma/client.ts";
import { SEED_STAFF, SEED_WORKERS } from "./data/people.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TASKS_PER_WORKER = 2;
const INSTRUCTIONS = [
  "Izađi na lokaciju, provjeri stanje i otkloni problem. Kad završiš, pošalji fotografije s istog mjesta.",
  "Pregledaj mjesto iz prijave i uradi popravku. Ako treba dodatni materijal ili mehanizacija, napiši to u napomeni.",
];

export type WorkSeedResult = { skipped: true; existing: number } | { skipped: false; workers: number; tasks: number };

export async function seedWorkTasks(db: PrismaClient, now: Date): Promise<WorkSeedResult> {
  const existing = await db.workTask.count();
  if (existing > 0) return { skipped: true, existing };

  const order = new Map(SEED_WORKERS.map((w, i) => [w.email, i]));
  const workers = (
    await db.institutionMembership.findMany({
      where: { role: "WORKER", revokedAt: null, user: { email: { in: SEED_WORKERS.map((w) => w.email) } } },
      select: { id: true, userId: true, institutionId: true, user: { select: { email: true } }, institution: { select: { name: true } } },
    })
  ).sort((a, b) => (order.get(a.user.email) ?? 0) - (order.get(b.user.email) ?? 0));
  const accepting = REPORT_STATUSES.filter(reportAcceptsWork);
  const staffEmails = SEED_STAFF.map((s) => s.email);
  // The crews were formed a month before the reference time, before any of their seeded tasks.
  const crewSince = new Date(now.getTime() - 30 * DAY);
  let tasks = 0;

  await db.$transaction(
    async (tx) => {
      for (const w of workers) {
        await tx.user.updateMany({ where: { id: w.userId, createdAt: { gt: crewSince } }, data: { createdAt: crewSince } });
        await tx.institutionMembership.updateMany({ where: { id: w.id, grantedAt: { gt: crewSince } }, data: { grantedAt: crewSince, createdAt: crewSince } });
        // Tasks are given by an officer of the worker's institution (the first seeded one).
        const officer = await tx.institutionMembership.findFirst({
          where: { institutionId: w.institutionId, revokedAt: null, role: { not: "WORKER" }, user: { email: { in: staffEmails } } },
          orderBy: [{ grantedAt: "asc" }, { id: "asc" }],
          select: { userId: true },
        });
        if (!officer) continue;
        // The most recently confirmed reports first: field work follows verification.
        const reports = await tx.report.findMany({
          where: {
            isDemo: true,
            contentState: "VISIBLE",
            status: { in: accepting },
            assignments: { some: { institutionId: w.institutionId, endedAt: null } },
            workTasks: { none: { state: { in: [...ACTIVE_WORK_TASK_STATES] } } },
          },
          orderBy: [{ statusChangedAt: "desc" }, { number: "asc" }],
          take: TASKS_PER_WORKER,
          select: { id: true, number: true, title: true, statusChangedAt: true },
        });
        for (const [i, r] of reports.entries()) {
          const changed = r.statusChangedAt.getTime();
          // After the report's last change (an hour later, or halfway to now if that is sooner), at most a day ago.
          const createdAt = new Date(Math.max(changed + Math.min(HOUR, (now.getTime() - changed) / 2), now.getTime() - 26 * HOUR));
          const task = await tx.workTask.create({
            data: {
              reportId: r.id,
              institutionId: w.institutionId,
              membershipId: w.id,
              workerId: w.userId,
              createdById: officer.userId,
              instructions: INSTRUCTIONS[i % INSTRUCTIONS.length]!,
              dueAt: new Date(now.getTime() + (2 + i) * DAY),
              createdAt,
              updatedAt: createdAt,
            },
            select: { id: true },
          });
          await tx.notification.create({
            data: {
              userId: w.userId,
              type: "WORK_TASK_ASSIGNED",
              reportId: r.id,
              actorInstitutionId: w.institutionId,
              dedupeKey: `work-task-assigned:${task.id}`,
              data: { taskId: task.id, audience: "worker", reportNumber: r.number, title: r.title, institutionName: w.institution.name },
              createdAt,
              // Simulated: never a push (ADR 028).
              pushPending: false,
            },
          });
          tasks += 1;
        }
      }
    },
    { maxWait: 10_000, timeout: 60_000 },
  );
  return { skipped: false, workers: workers.length, tasks };
}
