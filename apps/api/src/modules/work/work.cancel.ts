// Ending field tasks from other flows (Phase 14.4, ARCHITECTURE ADR 026). These run inside the caller's
// transaction: the lifecycle (a report that can no longer take work, or moves to another institution), the
// revocation of a worker (by an institution admin, a Super Admin or the worker's own account deletion), and an
// officer's explicit cancel. Every cancelled task releases its pending photos (the upload purge deletes them),
// tells the person now waiting on it, and is audited.
import type { WorkTaskCancelReason } from "@mojgrad/shared";
import type { Actor } from "../../core/auth/actor.ts";
import type { DbClient } from "../../core/db/database.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import { recordAudit } from "../audit/audit.ts";

type Meta = { requestId: string; ip: string | undefined };

interface CancelledRow {
  id: string;
  report_id: string;
  institution_id: string;
  worker_id: string;
  created_by_id: string;
}

interface CancelInput {
  reason: WorkTaskCancelReason;
  /** Who ended the work; null when no request actor did it directly. */
  actor: Actor | null;
  now: Date;
  note?: string | null;
  meta?: Meta;
}

async function cancelWhere(tx: DbClient, condition: Prisma.Sql, input: CancelInput): Promise<CancelledRow[]> {
  const rows = await tx.$queryRaw<CancelledRow[]>`
    UPDATE work_tasks
    SET state = 'CANCELLED', cancelled_at = ${input.now}, cancelled_by_id = ${input.actor?.userId ?? null}::uuid,
        cancel_reason = ${input.reason}::"WorkTaskCancelReason", cancel_note = ${input.note ?? null}, updated_at = ${input.now}
    WHERE state IN ('OPEN', 'SUBMITTED', 'RETURNED') AND ${condition}
    RETURNING id, report_id, institution_id, worker_id, created_by_id`;
  if (!rows.length) return rows;
  const ids = rows.map((r) => r.id);
  // The photos were never public: release them to the purge of expired uploads.
  await tx.$executeRaw`
    UPDATE report_images SET work_task_id = NULL, expires_at = ${input.now}, updated_at = ${input.now}
    WHERE work_task_id = ANY(${ids}::uuid[]) AND state = 'PENDING' AND report_id IS NULL`;

  const details = await tx.workTask.findMany({
    where: { id: { in: ids } },
    select: { id: true, report: { select: { number: true, title: true, cityId: true } }, institution: { select: { name: true } } },
  });
  const byId = new Map(details.map((d) => [d.id, d]));
  // A revoked worker's tasks go back to the officer who gave them; otherwise the worker learns the job ended.
  const toStaff = input.reason === "WORKER_REVOKED";
  const notifications = rows.flatMap((row) => {
    const d = byId.get(row.id)!;
    const userId = toStaff ? row.created_by_id : row.worker_id;
    if (userId === input.actor?.userId) return [];
    return [
      {
        userId,
        type: "WORK_TASK_CANCELLED" as const,
        reportId: row.report_id,
        actorInstitutionId: row.institution_id,
        dedupeKey: `work-task-cancelled:${row.id}`,
        data: { taskId: row.id, audience: toStaff ? "staff" : "worker", reason: input.reason, reportNumber: d.report.number, title: d.report.title, institutionName: d.institution.name },
      },
    ];
  });
  if (notifications.length) await tx.notification.createMany({ data: notifications, skipDuplicates: true });
  for (const row of rows) {
    await recordAudit(tx, {
      action: "work_task.cancelled",
      entityType: "work_task",
      entityId: row.id,
      actor: input.actor,
      cityId: byId.get(row.id)!.report.cityId,
      institutionId: row.institution_id,
      metadata: { reason: input.reason, reportId: row.report_id },
      ...(input.meta ? { requestId: input.meta.requestId, ip: input.meta.ip } : {}),
    });
  }
  return rows;
}

/**
 * Ends the report's active task when the report no longer takes field work (REPORT_CLOSED) or moves away from
 * the task's institution (REPORT_REASSIGNED; `keepInstitutionId` spares a task of the new assignee).
 */
export function cancelReportWorkTasks(
  tx: DbClient,
  input: CancelInput & { reportId: string; exceptTaskId?: string | undefined; keepInstitutionId?: string },
): Promise<CancelledRow[]> {
  const parts = [Prisma.sql`report_id = ${input.reportId}::uuid`];
  if (input.exceptTaskId) parts.push(Prisma.sql`id <> ${input.exceptTaskId}::uuid`);
  if (input.keepInstitutionId) parts.push(Prisma.sql`institution_id <> ${input.keepInstitutionId}::uuid`);
  return cancelWhere(tx, Prisma.join(parts, " AND "), input);
}

/** Ends every active task of a worker membership that was just revoked (WORKER_REVOKED). */
export function cancelMembershipWorkTasks(tx: DbClient, input: CancelInput & { membershipIds: string[] }): Promise<CancelledRow[]> {
  if (!input.membershipIds.length) return Promise.resolve([]);
  return cancelWhere(tx, Prisma.sql`membership_id = ANY(${input.membershipIds}::uuid[])`, input);
}

/** An officer's explicit cancel of one task (STAFF); empty when the task is no longer active. */
export function cancelOneWorkTask(tx: DbClient, input: CancelInput & { taskId: string }): Promise<CancelledRow[]> {
  return cancelWhere(tx, Prisma.sql`id = ${input.taskId}::uuid`, input);
}
