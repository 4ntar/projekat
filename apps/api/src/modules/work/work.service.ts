// Field workers and their tasks (Phase 14.4, docs/API_DESIGN.md §5.19, ARCHITECTURE ADR 026).
// An institution admin invites workers by e-mail; officers of the report's assigned institution give them tasks;
// the worker sends one to three photos of the finished work; an officer approves it (the report is resolved
// through the normal lifecycle, the photos join the „Riješeno" entry) or sends it back with a note.
// Since Phase 15.3 (ADR 030) the admin can also make the worker's account, with a temporary password.
import {
  ACTIVE_WORK_TASK_STATES,
  canReviewWorkTask,
  canSubmitWorkTask,
  isActiveWorkTask,
  LIMITS,
  reportAcceptsWork,
  STAFF_MEMBERSHIP_ROLES,
  TEMPORARY_PASSWORD_TTL_DAYS,
  WORKER_INVITATION_TTL_DAYS,
  workStartsProgress,
  type ApproveWorkTaskBody,
  type CancelWorkTaskBody,
  type CreateWorkTaskBody,
  type InstitutionWorkers,
  type MyWorkTask,
  type MyWorkTasks,
  type ReportWorkTasks,
  type ReturnWorkTaskBody,
  type SubmitWorkTaskBody,
  type WorkerAccountBody,
  type WorkerAccountCredentials,
  type WorkerInvitation,
  type WorkerInvitationBody,
  type WorkerInvitationPreview,
  type WorkTask,
  type WorkSummary,
  type WorkTaskState,
} from "@mojgrad/shared";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { randomToken, sha256Hex } from "../../core/auth/crypto.ts";
import { hashPassword, temporaryPassword } from "../../core/auth/password.ts";
import { revokeAllSessions } from "../../core/auth/session.ts";
import { reportPolicy, workPolicy } from "../../core/auth/policies.ts";
import type { DbClient } from "../../core/db/database.ts";
import { badRequest, conflict, forbidden, notFound, serviceUnavailable, unprocessable } from "../../core/errors/app-error.ts";
import { workerInvitationEmail } from "../../core/mail/templates.ts";
import { cleanUserText } from "../../core/text/user-text.ts";
import { DAY_MS } from "../../core/time/clock.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import { recordAudit } from "../audit/audit.ts";
import { displayNameError } from "../auth/auth.service.ts";
import { createLifecycleService } from "../lifecycle/lifecycle.service.ts";
import { imageRowSelect, toImageRef } from "../media/media.service.ts";
import { anonymizedUser, deleteAccountData } from "../users/anonymize.ts";
import { cancelMembershipWorkTasks, cancelOneWorkTask } from "./work.cancel.ts";

type Meta = { requestId: string; ip: string | undefined };

const ACTIVE: WorkTaskState[] = [...ACTIVE_WORK_TASK_STATES];
const FINISHED: WorkTaskState[] = ["APPROVED", "CANCELLED"];
const PHOTO_ALT = "Fotografija završenog posla";
const RECENT_DAYS = 30;

const invalidInvitation = () => badRequest("INVITATION_INVALID", "Poziv nije važeći: istekao je, već je iskorišten ili je povučen.");
const taskNotFound = () => notFound("Zadatak nije pronađen.");
const changedMeanwhile = (state: WorkTaskState | null) =>
  conflict("WORK_TASK_STATE_CONFLICT", "Zadatak se u međuvremenu promijenio. Osvježi i pokušaj ponovo.", { currentState: state });
const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";

const photosSelect = {
  where: { state: { not: "QUARANTINED" as const } },
  orderBy: [{ position: "asc" as const }, { createdAt: "asc" as const }],
  select: imageRowSelect,
};

const taskCoreSelect = {
  id: true,
  state: true,
  instructions: true,
  dueAt: true,
  createdAt: true,
  submittedAt: true,
  completionNote: true,
  reviewedAt: true,
  reviewNote: true,
  cancelledAt: true,
  cancelReason: true,
  reportId: true,
  institutionId: true,
  workerId: true,
  photos: photosSelect,
} satisfies Prisma.WorkTaskSelect;

const staffTaskSelect = {
  ...taskCoreSelect,
  membershipId: true,
  cancelNote: true,
  institution: { select: { id: true, slug: true, name: true, verification: true } },
  report: { select: { id: true, number: true, title: true, status: true } },
  worker: { select: { displayName: true } },
  membership: { select: { revokedAt: true } },
  createdBy: { select: { displayName: true } },
  reviewedBy: { select: { displayName: true } },
} satisfies Prisma.WorkTaskSelect;

const workerTaskSelect = {
  ...taskCoreSelect,
  institution: { select: { slug: true, name: true, verification: true } },
  report: {
    select: {
      id: true,
      number: true,
      title: true,
      description: true,
      latitude: true,
      longitude: true,
      addressText: true,
      locationNote: true,
      category: { select: { id: true, slug: true, name: true, iconKey: true, group: true } },
    },
  },
} satisfies Prisma.WorkTaskSelect;

type StaffTaskRow = Prisma.WorkTaskGetPayload<{ select: typeof staffTaskSelect }>;
type WorkerTaskRow = Prisma.WorkTaskGetPayload<{ select: typeof workerTaskSelect }>;

const iso = (d: Date | null) => d?.toISOString() ?? null;

/** Due first (soonest first, undated last), then the oldest. */
const byDue = (a: { dueAt: Date | null; createdAt: Date }, b: { dueAt: Date | null; createdAt: Date }) =>
  (a.dueAt?.getTime() ?? Infinity) - (b.dueAt?.getTime() ?? Infinity) || a.createdAt.getTime() - b.createdAt.getTime();

export function createWorkService(deps: AppDeps) {
  const { db, clock, config, mailer } = deps;
  const lifecycle = createLifecycleService(deps);

  const core = (row: Prisma.WorkTaskGetPayload<{ select: typeof taskCoreSelect }>, simulated: boolean) => ({
    id: row.id,
    state: row.state,
    instructions: row.instructions,
    dueAt: iso(row.dueAt),
    createdAt: row.createdAt.toISOString(),
    submittedAt: iso(row.submittedAt),
    completionNote: row.completionNote,
    photos: row.photos.map((p) => toImageRef(config, p, PHOTO_ALT)),
    reviewedAt: iso(row.reviewedAt),
    reviewNote: row.reviewNote,
    cancelledAt: iso(row.cancelledAt),
    cancelReason: row.cancelReason,
    simulated,
  });

  function toStaffTask(row: StaffTaskRow, actor: Actor): WorkTask {
    const manages = workPolicy.manageTasks(actor, row.institutionId);
    return {
      ...core(row, row.institution.verification === "SIMULATED"),
      report: row.report,
      institution: { id: row.institution.id, slug: row.institution.slug, name: row.institution.name },
      worker: { membershipId: row.membershipId, displayName: row.worker.displayName, active: row.membership.revokedAt === null },
      createdBy: row.createdBy.displayName,
      reviewedBy: row.reviewedBy?.displayName ?? null,
      cancelNote: row.cancelNote,
      permissions: { canReview: manages && canReviewWorkTask(row.state), canCancel: manages && isActiveWorkTask(row.state) },
    };
  }

  async function toWorkerTasks(rows: WorkerTaskRow[]): Promise<MyWorkTask[]> {
    const reportIds = [...new Set(rows.map((r) => r.report.id))];
    // The report's own gallery (the citizen's photos), as on its public page.
    const gallery = reportIds.length
      ? await db.reportImage.findMany({
          where: { reportId: { in: reportIds }, state: "ATTACHED", statusHistoryId: null, feedbackId: null },
          orderBy: [{ position: "asc" }, { createdAt: "asc" }],
          select: { ...imageRowSelect, reportId: true },
        })
      : [];
    return rows.map((row) => ({
      ...core(row, row.institution.verification === "SIMULATED"),
      institution: { slug: row.institution.slug, name: row.institution.name },
      report: {
        number: row.report.number,
        title: row.report.title,
        description: row.report.description,
        category: row.report.category,
        addressText: row.report.addressText,
        locationNote: row.report.locationNote,
        latitude: row.report.latitude,
        longitude: row.report.longitude,
        images: gallery.filter((g) => g.reportId === row.report.id).map((g) => toImageRef(config, g, `Fotografija prijave: ${row.report.title}`)),
      },
      canSubmit: canSubmitWorkTask(row.state),
    }));
  }

  async function loadStaffTask(taskId: string, actor: Actor): Promise<WorkTask> {
    const row = await db.workTask.findUnique({ where: { id: taskId }, select: staffTaskSelect });
    if (!row || !workPolicy.view(actor, row.institutionId)) throw taskNotFound();
    return toStaffTask(row, actor);
  }

  /** A task the actor's institution owns (404 otherwise: other institutions never learn it exists). */
  async function taskForStaff(actor: Actor, taskId: string) {
    const t = await db.workTask.findUnique({ where: { id: taskId }, select: { id: true, reportId: true, institutionId: true } });
    if (!t || !workPolicy.manageTasks(actor, t.institutionId)) throw taskNotFound();
    return t;
  }

  async function lockTaskState(tx: DbClient, taskId: string): Promise<WorkTaskState | null> {
    const rows = await tx.$queryRaw<{ state: WorkTaskState }[]>`SELECT state::text AS state FROM work_tasks WHERE id = ${taskId}::uuid FOR UPDATE`;
    return rows[0]?.state ?? null;
  }

  async function activeInstitution(slug: string) {
    const inst = await db.institution.findUnique({ where: { slug }, select: { id: true, slug: true, name: true, cityId: true, isActive: true } });
    if (!inst?.isActive) throw notFound("Institucija nije pronađena.");
    return inst;
  }

  async function activeWorkers(institutionId: string) {
    const [members, counts] = await Promise.all([
      db.institutionMembership.findMany({
        where: { institutionId, role: "WORKER", revokedAt: null, user: { status: "ACTIVE" } },
        select: {
          id: true,
          grantedAt: true,
          user: { select: { displayName: true, email: true, mustChangePassword: true, temporaryPasswordExpiresAt: true, provisionedByInstitutionId: true } },
        },
      }),
      db.workTask.groupBy({ by: ["membershipId"], where: { institutionId, state: { in: ACTIVE } }, _count: { _all: true } }),
    ]);
    const active = new Map(counts.map((c) => [c.membershipId, c._count._all]));
    return members
      .map((m) => ({ membershipId: m.id, displayName: m.user.displayName, joinedAt: m.grantedAt, activeTasks: active.get(m.id) ?? 0, user: m.user }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "bs"));
  }

  async function myTask(actor: Actor, taskId: string): Promise<MyWorkTask> {
    const row = await db.workTask.findFirst({ where: { id: taskId, report: { contentState: "VISIBLE" } }, select: workerTaskSelect });
    if (!row || !workPolicy.workOn(actor, row)) throw taskNotFound();
    return (await toWorkerTasks([row]))[0]!;
  }

  return {
    // ── Workers and invitations ────────────────────────────────────────────────────────────────

    async listWorkers(actor: Actor, slug: string): Promise<InstitutionWorkers> {
      const inst = await activeInstitution(slug);
      if (!workPolicy.view(actor, inst.id)) throw forbidden("Radnike vide samo službenici ove institucije.");
      const canManage = workPolicy.manageWorkers(actor, inst.id);
      const now = clock.now();
      const [workers, invitations] = await Promise.all([
        activeWorkers(inst.id),
        canManage
          ? db.workerInvitation.findMany({
              where: { institutionId: inst.id, acceptedAt: null, revokedAt: null },
              orderBy: { createdAt: "desc" },
              take: 100,
              select: { id: true, email: true, createdAt: true, expiresAt: true, invitedBy: { select: { displayName: true } } },
            })
          : Promise.resolve([]),
      ]);
      return {
        workers: workers.map(({ user, ...w }) => ({
          ...w,
          joinedAt: w.joinedAt.toISOString(),
          // The sign-in address and the temporary password's state: only the admins of the institution that made it.
          madeAccount:
            canManage && user.provisionedByInstitutionId === inst.id
              ? {
                  email: user.email,
                  awaitingFirstSignIn: user.mustChangePassword,
                  temporaryPasswordExpiresAt: user.temporaryPasswordExpiresAt?.toISOString() ?? null,
                  temporaryPasswordExpired: !!user.temporaryPasswordExpiresAt && user.temporaryPasswordExpiresAt <= now,
                }
              : null,
        })),
        invitations: invitations.map((i) => ({
          id: i.id,
          email: i.email,
          invitedBy: i.invitedBy.displayName,
          createdAt: i.createdAt.toISOString(),
          expiresAt: i.expiresAt.toISOString(),
          expired: i.expiresAt <= now,
        })),
        canManage,
      };
    },

    async invite(actor: Actor, slug: string, body: WorkerInvitationBody, meta: Meta): Promise<WorkerInvitation> {
      const inst = await activeInstitution(slug);
      if (!workPolicy.manageWorkers(actor, inst.id)) throw forbidden("Radnike poziva administrator institucije.");
      if (!config.mailEnabled) throw serviceUnavailable("SERVICE_UNAVAILABLE", "Slanje e-pošte nije uključeno, pa poziv ne bi stigao do radnika.");
      const member = await db.institutionMembership.findFirst({ where: { institutionId: inst.id, revokedAt: null, user: { email: body.email } }, select: { id: true } });
      if (member) throw conflict("ALREADY_MEMBER", "Osoba s tom e-mail adresom je već član ove institucije.");
      const now = clock.now();
      const token = randomToken();
      const expiresAt = new Date(now.getTime() + WORKER_INVITATION_TTL_DAYS * DAY_MS);
      let created: { id: string; createdAt: Date };
      try {
        created = await db.$transaction(async (tx) => {
          // Sending again replaces the open invitation: only the newest link works.
          const { count: replaced } = await tx.workerInvitation.updateMany({
            where: { institutionId: inst.id, email: body.email, acceptedAt: null, revokedAt: null },
            data: { revokedAt: now, revokedById: actor.userId },
          });
          const row = await tx.workerInvitation.create({
            data: { institutionId: inst.id, email: body.email, tokenHash: sha256Hex(token), invitedById: actor.userId, expiresAt, createdAt: now },
            select: { id: true, createdAt: true },
          });
          await recordAudit(tx, {
            action: "worker.invited",
            entityType: "worker_invitation",
            entityId: row.id,
            actor,
            cityId: inst.cityId,
            institutionId: inst.id,
            metadata: { replacedOpenInvitation: replaced > 0 },
            requestId: meta.requestId,
            ip: meta.ip,
          });
          return row;
        });
      } catch (err) {
        if (isUniqueViolation(err)) throw conflict("CONFLICT", "Poziv za ovu adresu je upravo poslan. Osvježi listu.");
        throw err;
      }
      mailer.sendLater(
        workerInvitationEmail({
          to: body.email,
          institutionName: inst.name,
          inviterName: actor.displayName,
          url: `${config.APP_ORIGIN}/pozivnica?token=${token}`,
          expiresAt,
          appOrigin: config.APP_ORIGIN,
        }),
      );
      return { id: created.id, email: body.email, invitedBy: actor.displayName, createdAt: created.createdAt.toISOString(), expiresAt: expiresAt.toISOString(), expired: false };
    },

    async revokeInvitation(actor: Actor, slug: string, invitationId: string, meta: Meta): Promise<void> {
      const inst = await activeInstitution(slug);
      if (!workPolicy.manageWorkers(actor, inst.id)) throw forbidden("Pozive povlači administrator institucije.");
      const now = clock.now();
      await db.$transaction(async (tx) => {
        const { count } = await tx.workerInvitation.updateMany({
          where: { id: invitationId, institutionId: inst.id, acceptedAt: null, revokedAt: null },
          data: { revokedAt: now, revokedById: actor.userId },
        });
        if (!count) throw notFound("Poziv nije pronađen.");
        await recordAudit(tx, { action: "worker.invitation_revoked", entityType: "worker_invitation", entityId: invitationId, actor, cityId: inst.cityId, institutionId: inst.id, requestId: meta.requestId, ip: meta.ip });
      });
    },

    /**
     * ADR 030: the institution admin makes a field worker's account. The temporary password is answered once and
     * kept only as its hash; an address that already has an account gets an invitation instead (409).
     */
    async createAccount(actor: Actor, slug: string, body: WorkerAccountBody, meta: Meta): Promise<WorkerAccountCredentials> {
      const inst = await activeInstitution(slug);
      if (!workPolicy.manageWorkers(actor, inst.id)) throw forbidden("Račune radnika pravi administrator institucije.");
      const nameError = displayNameError(body.displayName);
      if (nameError) throw badRequest("VALIDATION_FAILED", nameError, [{ path: "displayName", code: "reserved", message: nameError }]);
      const taken = () => conflict("EMAIL_TAKEN", "Ova adresa već ima račun na MojGrad.ba. Pošalji joj pozivnicu.");
      if (await db.user.findUnique({ where: { email: body.email }, select: { id: true } })) throw taken();
      const password = temporaryPassword();
      const passwordHash = await hashPassword(password);
      const now = clock.now();
      const expiresAt = new Date(now.getTime() + TEMPORARY_PASSWORD_TTL_DAYS * DAY_MS);
      try {
        const membershipId = await db.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              email: body.email,
              passwordHash,
              displayName: body.displayName,
              primaryCityId: inst.cityId,
              mustChangePassword: true,
              temporaryPasswordExpiresAt: expiresAt,
              provisionedByInstitutionId: inst.id,
            },
            select: { id: true },
          });
          const membership = await tx.institutionMembership.create({
            data: { userId: user.id, institutionId: inst.id, role: "WORKER", grantedById: actor.userId, grantedAt: now },
            select: { id: true },
          });
          // An open invitation to the same address is not needed any more.
          const { count: replaced } = await tx.workerInvitation.updateMany({
            where: { institutionId: inst.id, email: body.email, acceptedAt: null, revokedAt: null },
            data: { revokedAt: now, revokedById: actor.userId },
          });
          await recordAudit(tx, {
            action: "worker.account_created",
            entityType: "user",
            entityId: user.id,
            actor,
            cityId: inst.cityId,
            institutionId: inst.id,
            metadata: { membershipId: membership.id, withdrewOpenInvitation: replaced > 0 },
            requestId: meta.requestId,
            ip: meta.ip,
          });
          return membership.id;
        });
        return { membershipId, displayName: body.displayName, email: body.email, temporaryPassword: password, expiresAt: expiresAt.toISOString() };
      } catch (err) {
        // Two admins (or tabs) making an account for one address: the unique e-mail decides.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw taken();
        throw err;
      }
    },

    /**
     * ADR 030: a new temporary password, only for an account this institution made and only until the worker has chosen
     * their own. The old one and every session opened with it end.
     */
    async newTemporaryPassword(actor: Actor, slug: string, membershipId: string, meta: Meta): Promise<WorkerAccountCredentials> {
      const inst = await activeInstitution(slug);
      if (!workPolicy.manageWorkers(actor, inst.id)) throw forbidden("Privremenu lozinku daje administrator institucije.");
      const member = await db.institutionMembership.findFirst({
        where: { id: membershipId, institutionId: inst.id, role: "WORKER", revokedAt: null, user: { status: "ACTIVE", provisionedByInstitutionId: inst.id } },
        select: { userId: true, user: { select: { displayName: true, email: true, mustChangePassword: true } } },
      });
      if (!member) throw notFound("Račun radnika nije pronađen.");
      const ownPassword = () =>
        conflict("CONFLICT", "Radnik je već izabrao svoju lozinku. Ako je zaboravi, novu postavlja sam preko „Zaboravljena lozinka\".");
      if (!member.user.mustChangePassword) throw ownPassword();
      const password = temporaryPassword();
      const passwordHash = await hashPassword(password);
      const now = clock.now();
      const expiresAt = new Date(now.getTime() + TEMPORARY_PASSWORD_TTL_DAYS * DAY_MS);
      await db.$transaction(async (tx) => {
        const { count } = await tx.user.updateMany({ where: { id: member.userId, mustChangePassword: true }, data: { passwordHash, temporaryPasswordExpiresAt: expiresAt } });
        if (!count) throw ownPassword();
        await revokeAllSessions(tx, member.userId, "temporary_password", now);
        await recordAudit(tx, {
          action: "worker.temporary_password_reset",
          entityType: "user",
          entityId: member.userId,
          actor,
          cityId: inst.cityId,
          institutionId: inst.id,
          metadata: { membershipId },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return { membershipId, displayName: member.user.displayName, email: member.user.email, temporaryPassword: password, expiresAt: expiresAt.toISOString() };
    },

    async revokeWorker(actor: Actor, slug: string, membershipId: string, meta: Meta): Promise<void> {
      const inst = await activeInstitution(slug);
      if (!workPolicy.manageWorkers(actor, inst.id)) throw forbidden("Radnike uklanja administrator institucije.");
      const now = clock.now();
      const where = { id: membershipId, institutionId: inst.id, role: "WORKER" as const, revokedAt: null };
      const target = await db.institutionMembership.findFirst({ where, select: { userId: true, user: { select: { mustChangePassword: true, provisionedByInstitutionId: true } } } });
      if (!target) throw notFound("Radnik nije pronađen.");
      // A made account nobody has used yet (ADR 030) goes with its membership: without it nobody could ever get it back.
      const unused = target.user.mustChangePassword && target.user.provisionedByInstitutionId === inst.id;
      const unusable = unused ? await hashPassword(randomToken()) : null;
      await db.$transaction(async (tx) => {
        const { count } = await tx.institutionMembership.updateMany({ where, data: { revokedAt: now, revokedById: actor.userId } });
        if (!count) throw notFound("Radnik nije pronađen.");
        // Access ends with the membership (the actor is loaded per request); open work goes back to its officers.
        const cancelled = await cancelMembershipWorkTasks(tx, { membershipIds: [membershipId], reason: "WORKER_REVOKED", actor, now, meta });
        // Checked again by the update itself: the worker may have chosen their own password a moment ago.
        const deleted = unusable
          ? (
              await tx.user.updateMany({
                where: { id: target.userId, mustChangePassword: true, provisionedByInstitutionId: inst.id, memberships: { none: { revokedAt: null } } },
                data: anonymizedUser(target.userId, now, unusable),
              })
            ).count === 1
          : false;
        if (deleted) await deleteAccountData(tx, target.userId);
        await recordAudit(tx, {
          action: "worker.revoked",
          entityType: "membership",
          entityId: membershipId,
          actor,
          cityId: inst.cityId,
          institutionId: inst.id,
          metadata: { cancelledTasks: cancelled.length, unusedAccountDeleted: deleted },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
    },

    async previewInvitation(token: string): Promise<WorkerInvitationPreview> {
      const inv = await db.workerInvitation.findUnique({
        where: { tokenHash: sha256Hex(token) },
        select: { email: true, expiresAt: true, acceptedAt: true, revokedAt: true, institution: { select: { slug: true, name: true, isActive: true, city: { select: { name: true } } } } },
      });
      if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= clock.now() || !inv.institution.isActive) throw invalidInvitation();
      return {
        institution: { slug: inv.institution.slug, name: inv.institution.name, cityName: inv.institution.city.name },
        email: inv.email,
        expiresAt: inv.expiresAt.toISOString(),
      };
    },

    async acceptInvitation(actor: Actor, token: string, meta: Meta): Promise<{ institution: { slug: string; name: string } }> {
      const now = clock.now();
      const user = await db.user.findUniqueOrThrow({ where: { id: actor.userId }, select: { email: true, emailVerifiedAt: true } });
      try {
        return await db.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM worker_invitations WHERE token_hash = ${sha256Hex(token)} FOR UPDATE`;
          const inv = locked[0]
            ? await tx.workerInvitation.findUniqueOrThrow({
                where: { id: locked[0].id },
                select: {
                  id: true,
                  email: true,
                  expiresAt: true,
                  acceptedAt: true,
                  revokedAt: true,
                  invitedById: true,
                  institutionId: true,
                  institution: { select: { slug: true, name: true, isActive: true, cityId: true } },
                },
              })
            : null;
          if (!inv || inv.acceptedAt || inv.revokedAt || inv.expiresAt <= now || !inv.institution.isActive) throw invalidInvitation();
          if (inv.email !== user.email) {
            throw forbidden("Poziv je poslan na drugu e-mail adresu. Prijavi se nalogom s adresom na koju je poziv stigao.", "INVITATION_EMAIL_MISMATCH");
          }
          if (!user.emailVerifiedAt) throw forbidden("Potvrdi e-mail adresu pa prihvati poziv.", "EMAIL_NOT_VERIFIED");
          const member = await tx.institutionMembership.findFirst({ where: { userId: actor.userId, institutionId: inv.institutionId, revokedAt: null }, select: { id: true } });
          if (member) throw conflict("ALREADY_MEMBER", "Već si član ove institucije.");
          // The grant is the inviting admin's: only an admin of the institution can issue the invitation (ADR 026).
          const m = await tx.institutionMembership.create({
            data: { userId: actor.userId, institutionId: inv.institutionId, role: "WORKER", grantedById: inv.invitedById, grantedAt: now },
            select: { id: true },
          });
          await tx.workerInvitation.update({ where: { id: inv.id }, data: { acceptedAt: now, acceptedById: actor.userId } });
          await recordAudit(tx, {
            action: "worker.joined",
            entityType: "membership",
            entityId: m.id,
            actor,
            cityId: inv.institution.cityId,
            institutionId: inv.institutionId,
            metadata: { invitationId: inv.id },
            requestId: meta.requestId,
            ip: meta.ip,
          });
          return { institution: { slug: inv.institution.slug, name: inv.institution.name } };
        });
      } catch (err) {
        if (isUniqueViolation(err)) throw conflict("ALREADY_MEMBER", "Već si član ove institucije.");
        throw err;
      }
    },

    // ── Tasks: officers ────────────────────────────────────────────────────────────────────────

    async reportTasks(actor: Actor, reportId: string): Promise<ReportWorkTasks> {
      const r = await db.report.findUnique({
        where: { id: reportId },
        select: { id: true, authorId: true, cityId: true, status: true, contentState: true, assignments: { where: { endedAt: null }, select: { institutionId: true } } },
      });
      if (!r || !reportPolicy.read(actor, r)) throw notFound("Prijava nije pronađena.");
      if (!reportPolicy.manage(actor, r)) throw forbidden("Samo osoblje institucija ovog grada može upravljati prijavom.");
      const assignedId = r.assignments[0]?.institutionId ?? null;
      const holds = !!assignedId && workPolicy.manageTasks(actor, assignedId);
      const [rows, activeCount, workers] = await Promise.all([
        // Only the actor's own institutions' tasks: worker names stay inside the institution.
        db.workTask.findMany({
          where: { reportId, institutionId: { in: actor.memberships.map((m) => m.institutionId) } },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: staffTaskSelect,
        }),
        db.workTask.count({ where: { reportId, state: { in: ACTIVE } } }),
        holds ? activeWorkers(assignedId) : Promise.resolve([]),
      ]);
      return {
        tasks: rows.map((row) => toStaffTask(row, actor)),
        workers: workers.map(({ membershipId, displayName, activeTasks }) => ({ membershipId, displayName, activeTasks })),
        canCreate: holds && reportAcceptsWork(r.status) && r.contentState === "VISIBLE" && activeCount === 0,
      };
    },

    /** The command centre's field-work card: active tasks of the actor's institutions in one city (Phase 14.5). */
    async summary(actor: Actor, cityId: string): Promise<WorkSummary | null> {
      const institutionIds = actor.memberships.filter((m) => m.cityId === cityId).map((m) => m.institutionId);
      if (!institutionIds.length) return null;
      const [workerCount, groups] = await Promise.all([
        db.institutionMembership.count({ where: { institutionId: { in: institutionIds }, role: "WORKER", revokedAt: null, user: { status: "ACTIVE" } } }),
        db.workTask.groupBy({ by: ["membershipId", "state"], where: { institutionId: { in: institutionIds }, state: { in: ACTIVE } }, _count: { _all: true } }),
      ]);
      if (workerCount === 0 && groups.length === 0) return null;
      const members = await db.institutionMembership.findMany({
        where: { id: { in: [...new Set(groups.map((g) => g.membershipId))] } },
        select: { id: true, user: { select: { displayName: true } }, institution: { select: { name: true } } },
      });
      const byId = new Map(members.map((m) => [m.id, { membershipId: m.id, displayName: m.user.displayName, institutionName: m.institution.name, submitted: 0, open: 0, returned: 0 }]));
      const totals = { submitted: 0, open: 0, returned: 0 };
      for (const g of groups) {
        const key = g.state === "SUBMITTED" ? "submitted" : g.state === "RETURNED" ? "returned" : "open";
        totals[key] += g._count._all;
        const w = byId.get(g.membershipId);
        if (w) w[key] += g._count._all;
      }
      // Work waiting for review first, then the most to do; names break ties.
      const workers = [...byId.values()].sort(
        (a, b) => b.submitted - a.submitted || b.open + b.returned - (a.open + a.returned) || a.displayName.localeCompare(b.displayName, "bs"),
      );
      return { ...totals, workers };
    },

    async workspaceTasks(actor: Actor, query: { city?: string | undefined; state?: WorkTaskState | undefined }): Promise<WorkTask[]> {
      const city = query.city ? await db.city.findUnique({ where: { slug: query.city }, select: { id: true } }) : null;
      if (query.city && !city) throw notFound("Grad nije pronađen.");
      const institutionIds = actor.memberships.filter((m) => !city || m.cityId === city.id).map((m) => m.institutionId);
      if (!institutionIds.length) return [];
      const rows = await db.workTask.findMany({
        where: { institutionId: { in: institutionIds }, state: query.state ? query.state : { in: ACTIVE } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: staffTaskSelect,
      });
      // Work waiting for review first, then what the workers still have to do (soonest due first).
      const rank = (s: WorkTaskState) => (s === "SUBMITTED" ? 0 : s === "RETURNED" || s === "OPEN" ? 1 : 2);
      return rows.sort((a, b) => rank(a.state) - rank(b.state) || byDue(a, b)).map((row) => toStaffTask(row, actor));
    },

    async createTask(actor: Actor, reportId: string, body: CreateWorkTaskBody, meta: Meta): Promise<WorkTask> {
      const now = clock.now();
      let taskId: string;
      try {
        taskId = await db.$transaction(async (tx) => {
          const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM reports WHERE id = ${reportId}::uuid FOR UPDATE`;
          if (!locked.length) throw notFound("Prijava nije pronađena.");
          const r = await tx.report.findUniqueOrThrow({
            where: { id: reportId },
            select: { id: true, number: true, title: true, authorId: true, cityId: true, status: true, contentState: true, assignments: { where: { endedAt: null }, select: { institutionId: true } } },
          });
          if (!reportPolicy.read(actor, r)) throw notFound("Prijava nije pronađena.");
          if (!reportPolicy.manage(actor, r)) throw forbidden("Samo osoblje institucija ovog grada može upravljati prijavom.");
          const assignedId = r.assignments[0]?.institutionId;
          if (!assignedId) throw conflict("REPORT_NOT_READY_FOR_WORK", "Prijava prvo mora biti dodijeljena instituciji.");
          if (!workPolicy.manageTasks(actor, assignedId)) throw forbidden("Terenske zadatke daju službenici institucije kojoj je prijava dodijeljena.");
          if (r.status !== body.expectedStatus) {
            throw conflict("REPORT_STATUS_CONFLICT", "Status se u međuvremenu promijenio. Osvježi prijavu i pokušaj ponovo.", { currentStatus: r.status });
          }
          if (!reportAcceptsWork(r.status) || r.contentState !== "VISIBLE") {
            throw conflict("REPORT_NOT_READY_FOR_WORK", "Terenski zadatak se daje za potvrđenu prijavu koja još čeka rješenje.");
          }
          if (await tx.workTask.count({ where: { reportId, state: { in: ACTIVE } } })) {
            throw conflict("WORK_TASK_ALREADY_ACTIVE", "Prijava već ima aktivan terenski zadatak.");
          }
          const worker = await tx.institutionMembership.findFirst({
            where: { id: body.workerMembershipId, institutionId: assignedId, role: "WORKER", revokedAt: null, user: { status: "ACTIVE" } },
            select: { id: true, userId: true, institution: { select: { name: true } } },
          });
          if (!worker) {
            throw unprocessable("VALIDATION_FAILED", "Odaberi radnika ove institucije.", [{ path: "workerMembershipId", code: "invalid", message: "Odaberi radnika ove institucije." }]);
          }
          const dueAt = body.dueAt ? new Date(body.dueAt) : null;
          if (dueAt && dueAt <= now) {
            throw unprocessable("VALIDATION_FAILED", "Rok mora biti u budućnosti.", [{ path: "dueAt", code: "too_small", message: "Rok mora biti u budućnosti." }]);
          }
          const instructions = cleanUserText(body.instructions, { multiline: true });
          if (instructions.length < LIMITS.workTaskInstructions.min) {
            throw unprocessable("VALIDATION_FAILED", "Napiši šta treba uraditi.", [{ path: "instructions", code: "too_small", message: "Napiši šta treba uraditi." }]);
          }
          const startsWork = !!body.startWork && workStartsProgress(r.status);
          if (startsWork) {
            await lifecycle.changeStatusInTx(tx, actor, r.id, { expectedStatus: r.status, toStatus: "IN_PROGRESS", isPublic: true }, meta, { institutionId: assignedId });
          }
          const task = await tx.workTask.create({
            data: { reportId, institutionId: assignedId, membershipId: worker.id, workerId: worker.userId, createdById: actor.userId, instructions, dueAt, createdAt: now },
            select: { id: true },
          });
          await tx.notification.createMany({
            data: [
              {
                userId: worker.userId,
                type: "WORK_TASK_ASSIGNED",
                reportId,
                actorInstitutionId: assignedId,
                dedupeKey: `work-task-assigned:${task.id}`,
                data: { taskId: task.id, audience: "worker", reportNumber: r.number, title: r.title, institutionName: worker.institution.name },
              },
            ],
            skipDuplicates: true,
          });
          await recordAudit(tx, {
            action: "work_task.created",
            entityType: "work_task",
            entityId: task.id,
            actor,
            cityId: r.cityId,
            institutionId: assignedId,
            metadata: { reportId, startedWork: startsWork },
            requestId: meta.requestId,
            ip: meta.ip,
          });
          return task.id;
        });
      } catch (err) {
        // The partial unique index is the last word on "one active task per report".
        if (isUniqueViolation(err)) throw conflict("WORK_TASK_ALREADY_ACTIVE", "Prijava već ima aktivan terenski zadatak.");
        throw err;
      }
      return loadStaffTask(taskId, actor);
    },

    async approve(actor: Actor, taskId: string, body: ApproveWorkTaskBody, meta: Meta): Promise<WorkTask> {
      const t = await taskForStaff(actor, taskId);
      const now = clock.now();
      await db.$transaction(async (tx) => {
        // Report first, then the task: the same order as every other path that touches both.
        await tx.$queryRaw`SELECT id FROM reports WHERE id = ${t.reportId}::uuid FOR UPDATE`;
        const state = await lockTaskState(tx, taskId);
        if (!state || !canReviewWorkTask(state)) throw changedMeanwhile(state);
        // The normal lifecycle resolves the report exactly once: expectedStatus, transition, public note, notifications.
        const { historyId } = await lifecycle.changeStatusInTx(
          tx,
          actor,
          t.reportId,
          { expectedStatus: body.expectedStatus, toStatus: "RESOLVED", reason: body.resolutionNote, isPublic: true },
          meta,
          { institutionId: t.institutionId, workTaskId: taskId },
        );
        const task = await tx.workTask.update({
          where: { id: taskId },
          data: { state: "APPROVED", reviewedById: actor.userId, reviewedAt: now, statusHistoryId: historyId },
          select: { workerId: true, report: { select: { number: true, title: true, cityId: true } }, institution: { select: { name: true } } },
        });
        await tx.notification.createMany({
          data: [
            {
              userId: task.workerId,
              type: "WORK_TASK_APPROVED",
              reportId: t.reportId,
              actorInstitutionId: t.institutionId,
              dedupeKey: `work-task-approved:${taskId}`,
              data: { taskId, audience: "worker", reportNumber: task.report.number, title: task.report.title, institutionName: task.institution.name },
            },
          ],
          skipDuplicates: true,
        });
        await recordAudit(tx, {
          action: "work_task.approved",
          entityType: "work_task",
          entityId: taskId,
          actor,
          cityId: task.report.cityId,
          institutionId: t.institutionId,
          metadata: { reportId: t.reportId, statusHistoryId: historyId },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return loadStaffTask(taskId, actor);
    },

    async returnTask(actor: Actor, taskId: string, body: ReturnWorkTaskBody, meta: Meta): Promise<WorkTask> {
      const t = await taskForStaff(actor, taskId);
      const now = clock.now();
      const note = cleanUserText(body.note, { multiline: true });
      if (note.length < LIMITS.workTaskReturnNote.min) {
        throw unprocessable("VALIDATION_FAILED", "Napiši šta treba doraditi.", [{ path: "note", code: "too_small", message: "Napiši šta treba doraditi." }]);
      }
      await db.$transaction(async (tx) => {
        const state = await lockTaskState(tx, taskId);
        if (!state || !canReviewWorkTask(state)) throw changedMeanwhile(state);
        const task = await tx.workTask.update({
          where: { id: taskId },
          data: { state: "RETURNED", reviewNote: note, reviewedById: actor.userId, reviewedAt: now },
          select: { workerId: true, report: { select: { number: true, title: true, cityId: true } }, institution: { select: { name: true } } },
        });
        await tx.notification.createMany({
          data: [
            {
              userId: task.workerId,
              type: "WORK_TASK_RETURNED",
              reportId: t.reportId,
              actorInstitutionId: t.institutionId,
              dedupeKey: `work-task-returned:${taskId}:${now.getTime()}`,
              data: { taskId, audience: "worker", reportNumber: task.report.number, title: task.report.title, institutionName: task.institution.name },
            },
          ],
          skipDuplicates: true,
        });
        await recordAudit(tx, { action: "work_task.returned", entityType: "work_task", entityId: taskId, actor, cityId: task.report.cityId, institutionId: t.institutionId, metadata: { reportId: t.reportId }, requestId: meta.requestId, ip: meta.ip });
      });
      return loadStaffTask(taskId, actor);
    },

    async cancel(actor: Actor, taskId: string, body: CancelWorkTaskBody, meta: Meta): Promise<WorkTask> {
      await taskForStaff(actor, taskId);
      const now = clock.now();
      const note = body.note ? cleanUserText(body.note, { multiline: true }) || null : null;
      await db.$transaction(async (tx) => {
        const cancelled = await cancelOneWorkTask(tx, { taskId, reason: "STAFF", actor, now, note, meta });
        if (!cancelled.length) throw conflict("WORK_TASK_STATE_CONFLICT", "Zadatak više nije aktivan.");
      });
      return loadStaffTask(taskId, actor);
    },

    // ── Tasks: the worker ──────────────────────────────────────────────────────────────────────

    async myTasks(actor: Actor): Promise<MyWorkTasks> {
      const institutionIds = actor.workerMemberships.map((m) => m.institutionId);
      const since = new Date(clock.now().getTime() - RECENT_DAYS * DAY_MS);
      const mine = { workerId: actor.userId, institutionId: { in: institutionIds }, report: { contentState: "VISIBLE" as const } };
      const [active, recent] = await Promise.all([
        db.workTask.findMany({ where: { ...mine, state: { in: ACTIVE } }, take: 100, select: workerTaskSelect }),
        db.workTask.findMany({ where: { ...mine, state: { in: FINISHED }, updatedAt: { gte: since } }, orderBy: { updatedAt: "desc" }, take: 20, select: workerTaskSelect }),
      ]);
      // What needs the worker comes first (returned work before new, then by due time); work waiting for review last.
      const rank = (s: WorkTaskState) => (s === "RETURNED" ? 0 : s === "OPEN" ? 1 : 2);
      active.sort((a, b) => rank(a.state) - rank(b.state) || byDue(a, b));
      const all = await toWorkerTasks([...active, ...recent]);
      return { active: all.slice(0, active.length), recent: all.slice(active.length) };
    },

    myTask,

    async submit(actor: Actor, taskId: string, body: SubmitWorkTaskBody, meta: Meta): Promise<MyWorkTask> {
      const now = clock.now();
      await db.$transaction(async (tx) => {
        const state = await lockTaskState(tx, taskId);
        const task = state
          ? await tx.workTask.findUnique({
              where: { id: taskId },
              select: {
                workerId: true,
                institutionId: true,
                reportId: true,
                createdById: true,
                reviewedById: true,
                report: { select: { number: true, title: true, cityId: true, contentState: true } },
                institution: { select: { name: true } },
              },
            })
          : null;
        if (!state || !task || !workPolicy.workOn(actor, task) || task.report.contentState !== "VISIBLE") throw taskNotFound();
        if (!canSubmitWorkTask(state)) throw conflict("WORK_TASK_STATE_CONFLICT", "Zadatak je već poslan na pregled ili je zatvoren.", { currentState: state });
        // Photos left out of a new submission (after a return) are released to the purge.
        await tx.$executeRaw`
          UPDATE report_images SET work_task_id = NULL, expires_at = ${now}, updated_at = ${now}
          WHERE work_task_id = ${taskId}::uuid AND state = 'PENDING' AND report_id IS NULL AND NOT (id = ANY(${body.imageIds}::uuid[]))`;
        // Only the worker's own completion uploads: fresh ones, or ones this task already holds.
        const claimed = await tx.$executeRaw`
          UPDATE report_images
          SET work_task_id = ${taskId}::uuid, expires_at = NULL, position = (array_position(${body.imageIds}::uuid[], id) - 1)::smallint, updated_at = ${now}
          WHERE id = ANY(${body.imageIds}::uuid[]) AND uploader_id = ${actor.userId}::uuid AND state = 'PENDING' AND report_id IS NULL
            AND kind = 'RESOLUTION' AND ((work_task_id IS NULL AND expires_at > ${now}) OR work_task_id = ${taskId}::uuid)`;
        if (claimed !== body.imageIds.length) throw unprocessable("PENDING_IMAGE_INVALID", "Neka fotografija nije dostupna. Dodaj je ponovo.");
        const note = body.note ? cleanUserText(body.note, { multiline: true }) || null : null;
        await tx.workTask.update({ where: { id: taskId }, data: { state: "SUBMITTED", completionNote: note, submittedAt: now } });
        // The officer who gave the task (and the one who sent it back) review it; if neither is staff there any more, all its staff.
        const named = [...new Set([task.createdById, task.reviewedById].filter((u): u is string => !!u))];
        const staff = await tx.institutionMembership.findMany({
          where: { institutionId: task.institutionId, revokedAt: null, role: { in: [...STAFF_MEMBERSHIP_ROLES] } },
          select: { userId: true },
        });
        const staffIds = new Set(staff.map((s) => s.userId));
        const reviewers = named.filter((u) => staffIds.has(u));
        const recipients = (reviewers.length ? reviewers : [...staffIds]).filter((u) => u !== actor.userId);
        if (recipients.length) {
          await tx.notification.createMany({
            data: recipients.map((userId) => ({
              userId,
              type: "WORK_TASK_SUBMITTED" as const,
              reportId: task.reportId,
              actorInstitutionId: task.institutionId,
              dedupeKey: `work-task-submitted:${taskId}:${now.getTime()}`,
              data: { taskId, audience: "staff", reportNumber: task.report.number, title: task.report.title, institutionName: task.institution.name },
            })),
            skipDuplicates: true,
          });
        }
        await recordAudit(tx, {
          action: "work_task.submitted",
          entityType: "work_task",
          entityId: taskId,
          actor,
          cityId: task.report.cityId,
          institutionId: task.institutionId,
          metadata: { reportId: task.reportId, photos: body.imageIds.length },
          requestId: meta.requestId,
          ip: meta.ip,
        });
      });
      return myTask(actor, taskId);
    },
  };
}
