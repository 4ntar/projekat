// Super Admin area (docs/API_DESIGN.md §5.16). Every mutation is audited; role and membership
// changes revoke the target's sessions so new privileges (or their loss) apply immediately.
import {
  adminInstitutionSchema,
  adminStatsSchema,
  adminUsersPageSchema,
  adminUsersQuerySchema,
  auditLogEntrySchema,
  auditLogQuerySchema,
  grantMembershipBodySchema,
  INSTITUTION_VERIFICATIONS,
  LEADERSHIP_INSTITUTION_TYPES,
  memberSchema,
  pageMetaSchema,
  REPORT_STATUSES,
  roleChangeBodySchema,
  suspendBodySchema,
  verificationBodySchema,
} from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { verifyPassword } from "../../core/auth/password.ts";
import { revokeAllSessions } from "../../core/auth/session.ts";
import { badRequest, conflict, forbidden, notFound, unprocessable } from "../../core/errors/app-error.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { DAY_MS } from "../../core/time/clock.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import { recordAudit } from "../audit/audit.ts";
import { cancelMembershipWorkTasks } from "../work/work.cancel.ts";

const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });
const userParams = z.object({ userId: z.uuid() });

/** UTF-8 byte order mark so Excel opens the file as UTF-8 (č, ć, đ, š, ž). */
const BOM = String.fromCharCode(0xfeff);

/** Spreadsheet formula-injection defence (OWASP): cells starting with = + - @ get a leading quote. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
}

export function adminRoutes(deps: AppDeps) {
  const { db, clock, rateLimits } = deps;

  async function guardLastSuperAdmin(target: { id: string; role: string }) {
    if (target.role !== "SUPER_ADMIN") return;
    const others = await db.user.count({ where: { role: "SUPER_ADMIN", status: "ACTIVE", id: { not: target.id } } });
    if (others === 0) throw conflict("LAST_SUPER_ADMIN", "Ovo je posljednji aktivni Super Admin. Prvo dodijeli tu ulogu nekom drugom.");
  }
  const notSelf = (actor: Actor, userId: string, what: string) => {
    if (actor.userId === userId) throw forbidden(`Ne možeš ${what} vlastiti nalog.`);
  };
  async function institutionBySlug(slug: string) {
    const inst = await db.institution.findUnique({ where: { slug }, select: { id: true, cityId: true, name: true, type: true } });
    if (!inst) throw notFound("Institucija nije pronađena.");
    return inst;
  }

  function auditWhere(q: z.output<typeof auditLogQuerySchema>) {
    return {
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.action ? { action: { startsWith: q.action } } : {}),
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.cityId ? { cityId: q.cityId } : {}),
      ...(q.from || q.to
        ? { occurredAt: { ...(q.from ? { gte: new Date(`${q.from}T00:00:00Z`) } : {}), ...(q.to ? { lt: new Date(new Date(`${q.to}T00:00:00Z`).getTime() + DAY_MS) } : {}) } }
        : {}),
    };
  }
  const auditSelect = { id: true, occurredAt: true, actorRole: true, action: true, entityType: true, entityId: true, cityId: true, institutionId: true, requestId: true, metadata: true, actor: { select: { id: true, displayName: true } } } as const;

  return [
    defineRoute({
      method: "get",
      path: "/admin/stats",
      summary: "Platform counters (users, reports, flags, institutions)",
      tags: ["Admin"],
      auth: "superAdmin",
      responses: { 200: { description: "Stats", schema: envelope(adminStatsSchema) }, ...problems(401, 403) },
      handler: async () => {
        const [total, active, suspended, moderators, superAdmins, staff, reportsByStatus, hidden, openFlags, instByVer] = await Promise.all([
          db.user.count({ where: { status: { not: "DELETED" } } }),
          db.user.count({ where: { status: "ACTIVE" } }),
          db.user.count({ where: { status: "SUSPENDED" } }),
          db.user.count({ where: { role: "MODERATOR", status: { not: "DELETED" } } }),
          db.user.count({ where: { role: "SUPER_ADMIN", status: { not: "DELETED" } } }),
          db.institutionMembership.groupBy({ by: ["userId"], where: { revokedAt: null } }).then((r) => r.length),
          db.report.groupBy({ by: ["status"], where: { deletedAt: null }, _count: { _all: true } }),
          db.report.count({ where: { contentState: "HIDDEN" } }),
          db.contentFlag.count({ where: { status: "OPEN" } }),
          db.institution.groupBy({ by: ["verification"], _count: { _all: true } }),
        ]);
        return {
          body: {
            data: {
              users: { total, active, suspended, moderators, superAdmins, staff },
              reports: {
                total: reportsByStatus.reduce((s, r) => s + r._count._all, 0),
                hidden,
                byStatus: Object.fromEntries(REPORT_STATUSES.map((st) => [st, reportsByStatus.find((r) => r.status === st)?._count._all ?? 0])) as Record<(typeof REPORT_STATUSES)[number], number>,
              },
              flags: { open: openFlags },
              institutions: {
                total: instByVer.reduce((s, r) => s + r._count._all, 0),
                byVerification: Object.fromEntries(INSTITUTION_VERIFICATIONS.map((v) => [v, instByVer.find((r) => r.verification === v)?._count._all ?? 0])) as Record<(typeof INSTITUTION_VERIFICATIONS)[number], number>,
              },
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/admin/users",
      summary: "Search users (e-mail visible to Super Admin only)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { query: adminUsersQuerySchema },
      responses: { 200: { description: "Users", schema: adminUsersPageSchema }, ...problems(400, 401, 403) },
      handler: async ({ query }) => {
        const where = {
          ...(query.role ? { role: query.role } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(query.q ? { OR: [{ email: { contains: query.q, mode: "insensitive" as const } }, { displayName: { contains: query.q, mode: "insensitive" as const } }] } : {}),
        };
        const [total, rows] = await Promise.all([
          db.user.count({ where }),
          db.user.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
            select: {
              id: true,
              email: true,
              displayName: true,
              role: true,
              status: true,
              suspendedUntil: true,
              suspensionReason: true,
              emailVerifiedAt: true,
              createdAt: true,
              lastLoginAt: true,
              memberships: { where: { revokedAt: null }, select: { role: true, institution: { select: { name: true } } } },
            },
          }),
        ]);
        return {
          body: {
            data: rows.map((u) => ({
              id: u.id,
              email: u.email,
              displayName: u.displayName,
              role: u.role,
              status: u.status,
              suspendedUntil: u.suspendedUntil?.toISOString() ?? null,
              suspensionReason: u.suspensionReason,
              emailVerified: !!u.emailVerifiedAt,
              createdAt: u.createdAt.toISOString(),
              lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
              memberships: u.memberships.map((m) => ({ institutionName: m.institution.name, role: m.role })),
            })),
            meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
          },
        };
      },
    }),
    defineRoute({
      method: "patch",
      path: "/admin/users/{userId}/role",
      summary: "Change a user's platform role (not self; last Super Admin protected)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: userParams, body: roleChangeBodySchema },
      responses: { 204: { description: "Changed" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        notSelf(ctx.actor!, ctx.params.userId, "mijenjati ulogu za");
        const target = await db.user.findUnique({ where: { id: ctx.params.userId }, select: { id: true, role: true, status: true } });
        if (!target || target.status === "DELETED") throw notFound("Korisnik nije pronađen.");
        if (target.role === ctx.body.role) return { status: 204 };
        if (ctx.body.role !== "SUPER_ADMIN") await guardLastSuperAdmin(target);
        const now = clock.now();
        await db.$transaction(async (tx) => {
          await tx.user.update({ where: { id: target.id }, data: { role: ctx.body.role } });
          await revokeAllSessions(tx, target.id, "role_changed", now);
          await recordAudit(tx, { action: "user.role_changed", entityType: "user", entityId: target.id, actor: ctx.actor!, metadata: { from: target.role, to: ctx.body.role }, ...meta(ctx) });
        });
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "post",
      path: "/admin/users/{userId}/suspend",
      summary: "Suspend a user (optionally until a date) and sign them out everywhere",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: userParams, body: suspendBodySchema },
      responses: { 204: { description: "Suspended" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        notSelf(ctx.actor!, ctx.params.userId, "suspendovati");
        const target = await db.user.findUnique({ where: { id: ctx.params.userId }, select: { id: true, role: true, status: true } });
        if (!target || target.status === "DELETED") throw notFound("Korisnik nije pronađen.");
        await guardLastSuperAdmin(target);
        const until = ctx.body.until ? new Date(ctx.body.until) : null;
        if (until && until <= clock.now()) throw badRequest("VALIDATION_FAILED", "Datum mora biti u budućnosti.", [{ path: "until", code: "too_small", message: "Odaberi datum u budućnosti." }]);
        await db.$transaction(async (tx) => {
          await tx.user.update({ where: { id: target.id }, data: { status: "SUSPENDED", suspendedUntil: until, suspensionReason: ctx.body.reason } });
          await revokeAllSessions(tx, target.id, "suspended", clock.now());
          await recordAudit(tx, { action: "user.suspended", entityType: "user", entityId: target.id, actor: ctx.actor!, metadata: { until: until?.toISOString() ?? null, reason: ctx.body.reason }, ...meta(ctx) });
        });
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "post",
      path: "/admin/users/{userId}/unsuspend",
      summary: "Lift a suspension",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: userParams },
      responses: { 204: { description: "Lifted" }, ...problems(401, 403, 404, 409) },
      handler: async (ctx) => {
        const target = await db.user.findUnique({ where: { id: ctx.params.userId }, select: { id: true, status: true } });
        if (!target || target.status === "DELETED") throw notFound("Korisnik nije pronađen.");
        if (target.status !== "SUSPENDED") throw conflict("CONFLICT", "Korisnik nije suspendovan.");
        await db.$transaction(async (tx) => {
          await tx.user.update({ where: { id: target.id }, data: { status: "ACTIVE", suspendedUntil: null, suspensionReason: null } });
          await recordAudit(tx, { action: "user.unsuspended", entityType: "user", entityId: target.id, actor: ctx.actor!, ...meta(ctx) });
        });
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "get",
      path: "/admin/institutions",
      summary: "All institutions with verification state and member counts",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { query: z.strictObject({ city: z.string().max(60).optional() }) },
      responses: { 200: { description: "Institutions", schema: envelope(z.array(adminInstitutionSchema)) }, ...problems(401, 403) },
      handler: async ({ query }) => {
        const rows = await db.institution.findMany({
          where: query.city ? { city: { slug: query.city } } : {},
          orderBy: [{ city: { sortOrder: "asc" } }, { isCoordinator: "desc" }, { name: "asc" }],
          select: { id: true, slug: true, name: true, type: true, verification: true, isActive: true, city: { select: { slug: true, name: true } }, _count: { select: { memberships: { where: { revokedAt: null } } } } },
        });
        return { body: { data: rows.map(({ _count, ...r }) => ({ ...r, memberCount: _count.memberships })) } };
      },
    }),
    defineRoute({
      method: "patch",
      path: "/admin/institutions/{institutionId}/verification",
      summary: "Change verification state (step-up: password required)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: z.object({ institutionId: z.uuid() }), body: verificationBodySchema },
      responses: { 204: { description: "Changed" }, ...problems(400, 401, 403, 404) },
      handler: async (ctx) => {
        const me = await db.user.findUniqueOrThrow({ where: { id: ctx.actor!.userId }, select: { passwordHash: true } });
        if (!me.passwordHash || !(await verifyPassword(me.passwordHash, ctx.body.password))) {
          throw badRequest("VALIDATION_FAILED", "Lozinka nije tačna.", [{ path: "password", code: "invalid", message: "Lozinka nije tačna." }]);
        }
        const inst = await db.institution.findUnique({ where: { id: ctx.params.institutionId }, select: { id: true, cityId: true, verification: true } });
        if (!inst) throw notFound("Institucija nije pronađena.");
        if (inst.verification === ctx.body.verification) return { status: 204 };
        const now = clock.now();
        await db.$transaction(async (tx) => {
          await tx.institution.update({
            where: { id: inst.id },
            data: { verification: ctx.body.verification, verifiedAt: ctx.body.verification === "VERIFIED" ? now : null, verifiedById: ctx.body.verification === "VERIFIED" ? ctx.actor!.userId : null },
          });
          await recordAudit(tx, { action: "institution.verification_changed", entityType: "institution", entityId: inst.id, actor: ctx.actor!, cityId: inst.cityId, institutionId: inst.id, metadata: { from: inst.verification, to: ctx.body.verification }, ...meta(ctx) });
        });
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "get",
      path: "/institutions/{slug}/members",
      summary: "Active members of an institution",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: z.object({ slug: z.string().min(1).max(120) }) },
      responses: { 200: { description: "Members", schema: envelope(z.array(memberSchema)) }, ...problems(401, 403, 404) },
      handler: async ({ params }) => {
        const inst = await institutionBySlug(params.slug);
        const ms = await db.institutionMembership.findMany({
          where: { institutionId: inst.id, revokedAt: null },
          orderBy: { grantedAt: "asc" },
          select: { id: true, role: true, title: true, showNamePublicly: true, grantedAt: true, department: { select: { id: true, name: true } }, user: { select: { id: true, displayName: true, email: true } } },
        });
        return { body: { data: ms.map((m) => ({ membershipId: m.id, user: m.user, role: m.role, title: m.title, department: m.department, showNamePublicly: m.showNamePublicly, grantedAt: m.grantedAt.toISOString() })) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/institutions/{slug}/members",
      summary: "Grant staff membership to an existing user (their sessions are renewed)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: z.object({ slug: z.string().min(1).max(120) }), body: grantMembershipBodySchema },
      responses: { 201: { description: "Granted", schema: envelope(z.strictObject({ membershipId: z.uuid() })) }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => {
        const inst = await institutionBySlug(ctx.params.slug);
        // Leadership (ADR 027) belongs to a city administration, a municipality or a district government, and has no department.
        if (ctx.body.role === "LEADERSHIP") {
          if (!(LEADERSHIP_INSTITUTION_TYPES as readonly string[]).includes(inst.type)) {
            throw unprocessable("LEADERSHIP_NOT_ALLOWED", "Rukovodstvo se dodjeljuje samo u gradskoj upravi, općini ili vladi distrikta.");
          }
          if (ctx.body.departmentId) {
            throw badRequest("VALIDATION_FAILED", "Rukovodstvo nema odjel.", [{ path: "departmentId", code: "invalid", message: "Za rukovodstvo ne biraj odjel." }]);
          }
        }
        const user = await db.user.findUnique({ where: { email: ctx.body.userEmail }, select: { id: true, status: true } });
        if (!user || user.status !== "ACTIVE") throw notFound("Aktivan korisnik s tom e-mail adresom ne postoji.");
        if (ctx.body.departmentId) {
          const d = await db.department.findFirst({ where: { id: ctx.body.departmentId, institutionId: inst.id, isActive: true }, select: { id: true } });
          if (!d) throw badRequest("VALIDATION_FAILED", "Odjel ne pripada ovoj instituciji.", [{ path: "departmentId", code: "invalid", message: "Odaberi odjel ove institucije." }]);
        }
        try {
          const m = await db.$transaction(async (tx) => {
            const created = await tx.institutionMembership.create({
              data: {
                userId: user.id,
                institutionId: inst.id,
                departmentId: ctx.body.departmentId ?? null,
                role: ctx.body.role,
                title: ctx.body.title ?? null,
                showNamePublicly: ctx.body.showNamePublicly ?? false,
                grantedById: ctx.actor!.userId,
              },
              select: { id: true },
            });
            await revokeAllSessions(tx, user.id, "membership_granted", clock.now());
            await recordAudit(tx, { action: "membership.granted", entityType: "membership", entityId: created.id, actor: ctx.actor!, cityId: inst.cityId, institutionId: inst.id, metadata: { userId: user.id, role: ctx.body.role }, ...meta(ctx) });
            return created;
          });
          return { status: 201, body: { data: { membershipId: m.id } } };
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw conflict("CONFLICT", "Korisnik je već član ove institucije.");
          throw err;
        }
      },
    }),
    defineRoute({
      method: "delete",
      path: "/institutions/{slug}/members/{membershipId}",
      summary: "Revoke a membership (sessions renewed)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { params: z.object({ slug: z.string().min(1).max(120), membershipId: z.uuid() }) },
      responses: { 204: { description: "Revoked" }, ...problems(401, 403, 404) },
      handler: async (ctx) => {
        const inst = await institutionBySlug(ctx.params.slug);
        const m = await db.institutionMembership.findFirst({ where: { id: ctx.params.membershipId, institutionId: inst.id, revokedAt: null }, select: { id: true, userId: true } });
        if (!m) throw notFound("Članstvo nije pronađeno.");
        const now = clock.now();
        await db.$transaction(async (tx) => {
          await tx.institutionMembership.update({ where: { id: m.id }, data: { revokedAt: now, revokedById: ctx.actor!.userId } });
          // A field worker's active tasks go back to the officers (ADR 026); other roles have none.
          await cancelMembershipWorkTasks(tx, { membershipIds: [m.id], reason: "WORKER_REVOKED", actor: ctx.actor!, now, meta: meta(ctx) });
          await revokeAllSessions(tx, m.userId, "membership_revoked", now);
          await recordAudit(tx, { action: "membership.revoked", entityType: "membership", entityId: m.id, actor: ctx.actor!, cityId: inst.cityId, institutionId: inst.id, metadata: { userId: m.userId }, ...meta(ctx) });
        });
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "get",
      path: "/admin/audit-logs",
      summary: "Read-only audit viewer (no mutation endpoints exist)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { query: auditLogQuerySchema },
      responses: { 200: { description: "Entries", schema: z.strictObject({ data: z.array(auditLogEntrySchema), meta: pageMetaSchema }) }, ...problems(400, 401, 403) },
      handler: async ({ query }) => {
        const where = auditWhere(query);
        const [total, rows] = await Promise.all([
          db.auditLog.count({ where }),
          db.auditLog.findMany({ where, orderBy: { occurredAt: "desc" }, skip: (query.page - 1) * query.pageSize, take: query.pageSize, select: auditSelect }),
        ]);
        return {
          body: {
            data: rows.map((r) => ({ ...r, occurredAt: r.occurredAt.toISOString(), metadata: (r.metadata ?? {}) as Record<string, unknown> })),
            meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/admin/audit-logs/export.csv",
      summary: "CSV export of the audit log (UTF-8 with BOM, formula-injection safe)",
      tags: ["Admin"],
      auth: "superAdmin",
      request: { query: auditLogQuerySchema },
      responses: { 200: { description: "CSV file", contentType: "text/csv" }, ...problems(400, 401, 403, 429) },
      handler: async ({ query, res, actor }) => {
        await rateLimits.consume("csvExport", actor!.userId);
        const rows = await db.auditLog.findMany({ where: auditWhere(query), orderBy: { occurredAt: "desc" }, take: 10_000, select: auditSelect });
        const header = ["occurredAt", "actorId", "actorName", "actorRole", "action", "entityType", "entityId", "cityId", "institutionId", "requestId", "metadata"];
        const lines = rows.map((r) =>
          [r.occurredAt.toISOString(), r.actor?.id, r.actor?.displayName, r.actorRole, r.action, r.entityType, r.entityId, r.cityId, r.institutionId, r.requestId, r.metadata].map(csvCell).join(","),
        );
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="audit-log-${clock.now().toISOString().slice(0, 10)}.csv"`);
        res.setHeader("Cache-Control", "no-store");
        res.status(200).send(`${BOM}${[header.map(csvCell).join(","), ...lines].join("\r\n")}\r\n`);
        return {};
      },
    }),
  ];
}
