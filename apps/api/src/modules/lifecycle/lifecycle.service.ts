// Report lifecycle for staff (docs/API_DESIGN.md §7). Order of checks: policy → expectedStatus
// (409) → allowed transition (409 + allowed targets) → required fields → evidence images.
// Lifecycle rules come only from packages/shared/lifecycle.ts.
import {
  allowedTransitions,
  canTransition,
  reportAcceptsWork,
  transitionRequirements,
  type ChangeStatusBody,
  type ReportDetail,
  type ReportStatus,
  type ReviewFeedbackBody,
} from "@mojgrad/shared";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { canActAsCitizen, reportPolicy } from "../../core/auth/policies.ts";
import type { DbClient } from "../../core/db/database.ts";
import { badRequest, conflict, forbidden, notFound, unprocessable } from "../../core/errors/app-error.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import { recordAudit } from "../audit/audit.ts";
import { createReportViews } from "../reports/reports.views.ts";
import { cancelReportWorkTasks } from "../work/work.cancel.ts";

type Meta = { requestId: string; ip: string | undefined };

/** How a status change made for another flow differs from the officer's own (field work, Phase 14.4). */
export interface StatusChangeOptions {
  /** The institution recorded on the history entry (default: the actor's acting institution). */
  institutionId?: string;
  /** Attach this task's completion photos to the new entry; the task itself is not cancelled by the change. */
  workTaskId?: string;
}

export function createLifecycleService(deps: AppDeps) {
  const { db, clock, config } = deps;
  const views = createReportViews(deps);

  async function detailOf(reportId: string, actor: Actor): Promise<ReportDetail> {
    const row = await views.loadRow({ id: reportId });
    if (!row) throw notFound("Prijava nije pronađena.");
    return views.detail(row, actor);
  }

  /** Lock the report row and check staff authority in its city (cityId comes from the report, never the client). */
  async function lockForStaff(tx: DbClient, actor: Actor, reportId: string) {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM reports WHERE id = ${reportId}::uuid FOR UPDATE`;
    if (!locked.length) throw notFound("Prijava nije pronađena.");
    const r = await tx.report.findUniqueOrThrow({
      where: { id: reportId },
      select: {
        id: true,
        number: true,
        title: true,
        authorId: true,
        cityId: true,
        status: true,
        contentState: true,
        resolvedAt: true,
        firstResponseAt: true,
        resolutionCycle: true,
        assignments: { where: { endedAt: null }, select: { id: true, institutionId: true } },
      },
    });
    if (!reportPolicy.read(actor, r)) throw notFound("Prijava nije pronađena.");
    if (!reportPolicy.manage(actor, r)) throw forbidden("Samo osoblje institucija ovog grada može upravljati prijavom.");
    return r;
  }

  /** The institution the actor acts for: the assigned one if they belong to it, else their first in the city. */
  function actingInstitution(actor: Actor, cityId: string, assignedIds: string[]): string {
    const inCity = actor.memberships.filter((m) => m.cityId === cityId);
    return (inCity.find((m) => assignedIds.includes(m.institutionId)) ?? inCity[0])!.institutionId;
  }

  async function notifyStatus(tx: DbClient, r: { id: string; number: number; title: string; authorId: string }, actorId: string, historyId: string, from: ReportStatus, to: ReportStatus, institutionId: string) {
    const followers = await tx.reportFollower.findMany({ where: { reportId: r.id }, select: { userId: true } });
    const users = [...new Set([r.authorId, ...followers.map((f) => f.userId)])].filter((u) => u !== actorId);
    if (!users.length) return;
    await tx.notification.createMany({
      data: users.map((userId) => ({
        userId,
        type: "REPORT_STATUS_CHANGED" as const,
        reportId: r.id,
        actorInstitutionId: institutionId,
        dedupeKey: `status:${historyId}`,
        data: { fromStatus: from, toStatus: to, reportNumber: r.number, title: r.title },
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Changes the status inside the caller's transaction (docs/API_DESIGN.md §7): the officer's own change and the
   * approval of field work share every check, the history entry, the notifications and the audit entry.
   */
  async function changeStatusInTx(tx: DbClient, actor: Actor, reportId: string, body: ChangeStatusBody, meta: Meta, opts: StatusChangeOptions = {}): Promise<{ historyId: string }> {
    const now = clock.now();
    const r = await lockForStaff(tx, actor, reportId);
    if (r.status !== body.expectedStatus) {
      throw conflict("REPORT_STATUS_CONFLICT", "Status se u međuvremenu promijenio. Osvježi prijavu i pokušaj ponovo.", { currentStatus: r.status });
    }
    const to = body.toStatus;
    if (!canTransition(r.status, to)) {
      throw conflict("REPORT_INVALID_TRANSITION", "Ova promjena statusa nije dozvoljena.", { allowed: allowedTransitions(r.status) });
    }
    const req = transitionRequirements(r.status, to);
    const reason = body.reason ? cleanUserText(body.reason, { multiline: true }) || null : null;
    if (req.reasonRequired && !reason) {
      throw badRequest("REASON_REQUIRED", "Za ovu promjenu je potrebno obrazloženje.", [{ path: "reason", code: "required", message: "Napiši obrazloženje." }]);
    }
    let duplicateOfId: string | null = null;
    if (req.duplicateTargetRequired) {
      const target = body.duplicateOfId
        ? await tx.report.findUnique({ where: { id: body.duplicateOfId }, select: { id: true, cityId: true, status: true, contentState: true } })
        : null;
      if (!target || target.id === r.id || target.cityId !== r.cityId || target.status === "DUPLICATE" || target.contentState !== "VISIBLE") {
        throw unprocessable("DUPLICATE_TARGET_INVALID", "Izvorna prijava mora biti druga vidljiva prijava iz istog grada.", [
          { path: "duplicateOfId", code: "invalid", message: "Odaberi drugu prijavu iz istog grada." },
        ]);
      }
      duplicateOfId = target.id;
    }
    const institutionId = opts.institutionId ?? actingInstitution(actor, r.cityId, r.assignments.map((a) => a.institutionId));
    const history = await tx.reportStatusHistory.create({
      data: { reportId: r.id, fromStatus: r.status, toStatus: to, changedById: actor.userId, institutionId, reason, isPublic: body.isPublic ?? true, createdAt: now },
      select: { id: true },
    });
    if (body.evidenceImageIds?.length) {
      const claimed = await tx.$executeRaw`
        UPDATE report_images
        SET report_id = ${r.id}::uuid, status_history_id = ${history.id}::uuid, state = 'ATTACHED', expires_at = NULL, updated_at = ${now}
        WHERE id = ANY(${body.evidenceImageIds}::uuid[]) AND uploader_id = ${actor.userId}::uuid AND state = 'PENDING'
          AND report_id IS NULL AND kind IN ('PROGRESS', 'RESOLUTION') AND expires_at > ${now}`;
      if (claimed !== body.evidenceImageIds.length) {
        throw unprocessable("PENDING_IMAGE_INVALID", "Neka fotografija nije dostupna. Dodaj je ponovo.");
      }
    }
    if (opts.workTaskId) {
      // A worker's approved completion photos join the „Riješeno" entry (they stay linked to their task).
      await tx.$executeRaw`
        UPDATE report_images
        SET report_id = ${r.id}::uuid, status_history_id = ${history.id}::uuid, state = 'ATTACHED', updated_at = ${now}
        WHERE work_task_id = ${opts.workTaskId}::uuid AND state = 'PENDING' AND report_id IS NULL`;
    }
    await tx.report.update({
      where: { id: r.id },
      data: {
        status: to,
        statusChangedAt: now,
        ...(r.firstResponseAt ? {} : { firstResponseAt: now }),
        // resolution_cycle counts resolutions (docs/DATABASE_DESIGN.md: "incremented on every RESOLVED");
        // feedback is once per user and cycle.
        ...(to === "RESOLVED" ? { resolvedAt: now, resolutionCycle: { increment: 1 } } : {}),
        ...(to === "REOPENED" ? { resolvedAt: null } : {}),
        ...(to === "DUPLICATE" ? { duplicateOfId } : r.status === "DUPLICATE" ? { duplicateOfId: null } : {}),
        ...(body.estimatedResolutionAt ? { estimatedResolutionAt: new Date(body.estimatedResolutionAt) } : {}),
      },
    });
    // Field work fits only a report that can still be resolved; elsewhere its active task ends (ADR 026).
    if (!reportAcceptsWork(to)) {
      await cancelReportWorkTasks(tx, { reportId: r.id, reason: "REPORT_CLOSED", actor, now, exceptTaskId: opts.workTaskId, meta });
    }
    await notifyStatus(tx, r, actor.userId, history.id, r.status, to, institutionId);
    await recordAudit(tx, {
      action: "report.status_changed",
      entityType: "report",
      entityId: r.id,
      actor,
      cityId: r.cityId,
      institutionId,
      metadata: { from: r.status, to, isPublic: body.isPublic ?? true },
      requestId: meta.requestId,
      ip: meta.ip,
    });
    return { historyId: history.id };
  }

  return {
    changeStatusInTx,

    async changeStatus(actor: Actor, reportId: string, body: ChangeStatusBody, meta: Meta): Promise<ReportDetail> {
      await db.$transaction((tx) => changeStatusInTx(tx, actor, reportId, body, meta));
      return detailOf(reportId, actor);
    },

    async triage(actor: Actor, reportId: string, body: { severity?: string | undefined; categoryId?: string | undefined; adminUnitId?: string | null | undefined; estimatedResolutionAt?: string | null | undefined }, meta: Meta) {
      await db.$transaction(async (tx) => {
        const r = await lockForStaff(tx, actor, reportId);
        const data: Record<string, unknown> = {};
        if (body.severity) data.severity = body.severity;
        if (body.categoryId) {
          const c = await tx.category.findUnique({ where: { id: body.categoryId }, select: { isActive: true } });
          if (!c?.isActive) throw unprocessable("CATEGORY_INACTIVE", "Kategorija nije dostupna.");
          data.categoryId = body.categoryId;
        }
        if (body.adminUnitId !== undefined) {
          if (body.adminUnitId) {
            const u = await tx.administrativeUnit.findFirst({ where: { id: body.adminUnitId, cityId: r.cityId, isActive: true }, select: { id: true } });
            if (!u) throw unprocessable("VALIDATION_FAILED", "Područje ne pripada ovom gradu.", [{ path: "adminUnitId", code: "invalid", message: "Odaberi područje iz ovog grada." }]);
          }
          data.adminUnitId = body.adminUnitId;
        }
        if (body.estimatedResolutionAt !== undefined) data.estimatedResolutionAt = body.estimatedResolutionAt ? new Date(body.estimatedResolutionAt) : null;
        await tx.report.update({ where: { id: r.id }, data });
        await recordAudit(tx, { action: "report.triaged", entityType: "report", entityId: r.id, actor, cityId: r.cityId, metadata: { changes: Object.keys(data) }, requestId: meta.requestId, ip: meta.ip });
      });
      return detailOf(reportId, actor);
    },

    async assign(actor: Actor, reportId: string, body: { institutionId: string; departmentId?: string | undefined; dueAt?: string | undefined; note?: string | undefined }, meta: Meta) {
      const now = clock.now();
      await db.$transaction(async (tx) => {
        const r = await lockForStaff(tx, actor, reportId);
        const inst = await tx.institution.findFirst({ where: { id: body.institutionId, cityId: r.cityId, isActive: true }, select: { id: true, name: true } });
        if (!inst) throw unprocessable("VALIDATION_FAILED", "Institucija nije iz grada prijave.", [{ path: "institutionId", code: "invalid", message: "Odaberi instituciju iz ovog grada." }]);
        if (body.departmentId) {
          const d = await tx.department.findFirst({ where: { id: body.departmentId, institutionId: inst.id, isActive: true }, select: { id: true } });
          if (!d) throw unprocessable("VALIDATION_FAILED", "Odjel ne pripada toj instituciji.", [{ path: "departmentId", code: "invalid", message: "Odaberi odjel te institucije." }]);
        }
        await tx.reportAssignment.updateMany({ where: { reportId: r.id, endedAt: null }, data: { endedAt: now, endedById: actor.userId } });
        // Another institution's field task cannot continue on a report it no longer holds (ADR 026).
        await cancelReportWorkTasks(tx, { reportId: r.id, reason: "REPORT_REASSIGNED", actor, now, keepInstitutionId: inst.id, meta });
        const a = await tx.reportAssignment.create({
          data: {
            reportId: r.id,
            institutionId: inst.id,
            departmentId: body.departmentId ?? null,
            assignedById: actor.userId,
            note: body.note ? cleanUserText(body.note, { multiline: false }) : null,
            dueAt: body.dueAt ? new Date(body.dueAt) : null,
            createdAt: now,
          },
          select: { id: true },
        });
        if (r.authorId !== actor.userId) {
          await tx.notification.createMany({
            data: [{ userId: r.authorId, type: "REPORT_ASSIGNED", reportId: r.id, actorInstitutionId: inst.id, dedupeKey: `assigned:${a.id}`, data: { reportNumber: r.number, title: r.title, institutionName: inst.name } }],
            skipDuplicates: true,
          });
        }
        await recordAudit(tx, { action: "report.assigned", entityType: "report", entityId: r.id, actor, cityId: r.cityId, institutionId: inst.id, requestId: meta.requestId, ip: meta.ip });
      });
      return detailOf(reportId, actor);
    },

    async unassign(actor: Actor, reportId: string, meta: Meta) {
      await db.$transaction(async (tx) => {
        const r = await lockForStaff(tx, actor, reportId);
        const now = clock.now();
        const { count } = await tx.reportAssignment.updateMany({ where: { reportId: r.id, endedAt: null }, data: { endedAt: now, endedById: actor.userId } });
        if (!count) throw conflict("ASSIGNMENT_CONFLICT", "Prijava nije dodijeljena.");
        await cancelReportWorkTasks(tx, { reportId: r.id, reason: "REPORT_REASSIGNED", actor, now, meta });
        await recordAudit(tx, { action: "report.unassigned", entityType: "report", entityId: r.id, actor, cityId: r.cityId, requestId: meta.requestId, ip: meta.ip });
      });
    },

    async giveFeedback(actor: Actor, reportId: string, body: { type: "CONFIRMED_RESOLVED" | "NOT_RESOLVED"; comment?: string | undefined }) {
      const r = await db.report.findUnique({ where: { id: reportId }, select: { id: true, authorId: true, cityId: true, status: true, contentState: true, resolvedAt: true, resolutionCycle: true } });
      if (!r || !reportPolicy.read(actor, r)) throw notFound("Prijava nije pronađena.");
      const ctx = { mailEnabled: config.mailEnabled, now: clock.now() };
      if (!canActAsCitizen(actor, ctx)) throw forbidden("Potvrdi e-mail adresu da možeš učestvovati.", "EMAIL_NOT_VERIFIED");
      if (!reportPolicy.giveFeedback(actor, r, ctx)) throw conflict("FEEDBACK_WINDOW_CLOSED", "Povratna informacija je moguća samo za riješene prijave, do 30 dana od rješenja.");
      const exists = await db.resolutionFeedback.findUnique({ where: { reportId_userId_resolutionCycle: { reportId, userId: actor.userId, resolutionCycle: r.resolutionCycle } }, select: { id: true } });
      if (exists) throw conflict("FEEDBACK_ALREADY_GIVEN", "Već si dao/la povratnu informaciju za ovo rješenje.");
      await db.resolutionFeedback.create({
        data: {
          reportId,
          userId: actor.userId,
          resolutionCycle: r.resolutionCycle,
          type: body.type,
          comment: body.comment ? cleanUserText(body.comment, { multiline: true }) || null : null,
          // Confirmations need no review; only "not resolved" waits for staff.
          review: body.type === "CONFIRMED_RESOLVED" ? "ACCEPTED" : "PENDING",
        },
      });
    },

    async reviewFeedback(actor: Actor, reportId: string, feedbackId: string, body: ReviewFeedbackBody, meta: Meta): Promise<void> {
      const now = clock.now();
      await db.$transaction(async (tx) => {
        const r = await lockForStaff(tx, actor, reportId);
        const fb = await tx.resolutionFeedback.findFirst({ where: { id: feedbackId, reportId }, select: { id: true, type: true, review: true } });
        if (!fb) throw notFound("Povratna informacija nije pronađena.");
        if (fb.type !== "NOT_RESOLVED" || fb.review !== "PENDING") throw conflict("CONFLICT", "Ovaj zahtjev je već obrađen.");
        const note = cleanUserText(body.note, { multiline: true });
        await tx.resolutionFeedback.update({ where: { id: fb.id }, data: { review: body.outcome === "ACCEPT" ? "ACCEPTED" : "DECLINED", reviewedById: actor.userId, reviewedAt: now, reviewNote: note } });
        if (body.outcome === "ACCEPT") {
          if (r.status !== "RESOLVED") throw conflict("REPORT_STATUS_CONFLICT", "Prijava više nije u statusu riješeno.", { currentStatus: r.status });
          const institutionId = actingInstitution(actor, r.cityId, r.assignments.map((a) => a.institutionId));
          const h = await tx.reportStatusHistory.create({
            data: { reportId: r.id, fromStatus: "RESOLVED", toStatus: "REOPENED", changedById: actor.userId, institutionId, reason: note, isPublic: true, feedbackId: fb.id, createdAt: now },
            select: { id: true },
          });
          await tx.report.update({ where: { id: r.id }, data: { status: "REOPENED", statusChangedAt: now, resolvedAt: null } });
          await notifyStatus(tx, r, actor.userId, h.id, "RESOLVED", "REOPENED", institutionId);
        }
        await recordAudit(tx, { action: "report.reopen_reviewed", entityType: "report", entityId: r.id, actor, cityId: r.cityId, metadata: { outcome: body.outcome, feedbackId: fb.id }, requestId: meta.requestId, ip: meta.ip });
      });
    },
  };
}

