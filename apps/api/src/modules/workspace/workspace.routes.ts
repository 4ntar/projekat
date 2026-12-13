// Staff workspace. Every city-scoped query checks that the actor is staff of that city; the
// queue sorts by the shared priority score (ARCHITECTURE §10.2) computed server-side. The overview is the
// command centre (Phase 14.5): the city's numbers for today plus the staff member's own institutions' reports,
// field work and citizens' feedback. Since Phase 15.2 a municipality's staff also see their area („Moje područje").
import {
  ACTIVE_STATUSES,
  LIMITS,
  mapPointSchema,
  STAFF_MEMBERSHIP_ROLES,
  pageMetaSchema,
  priorityScore,
  REPORT_STATUSES,
  reopenRequestSchema,
  WORKSPACE_AREAS,
  workspaceContextSchema,
  workspaceOverviewSchema,
  workspaceReportRowSchema,
  workspaceReportsQuerySchema,
  type AssessedSeverity,
} from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { forbidden, notFound } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { DAY_MS } from "../../core/time/clock.ts";
import { localDate, zonedMidnight } from "../analytics/period.ts";
import { createWorkService } from "../work/work.service.ts";
import { inAreaOrAssigned, staffArea } from "./area.ts";

const cityQuery = z.strictObject({ city: z.string().min(1).max(60) });
/** The map can show the staff member's area too (Phase 15.2). */
const mapQuery = z.strictObject({ city: z.string().min(1).max(60), area: z.enum(WORKSPACE_AREAS).optional() });
/** The command centre's feedback window. */
const FEEDBACK_DAYS = 90;
const workspaceMapSchema = z
  .strictObject({ points: z.array(mapPointSchema), truncated: z.boolean(), total: z.int().min(0) })
  .meta({ id: "WorkspaceMapPoints" });

export function workspaceRoutes(deps: AppDeps) {
  const { db, clock } = deps;
  const work = createWorkService(deps);

  async function staffCity(actor: Actor, slug: string) {
    const city = await db.city.findFirst({ where: { slug, isActive: true }, select: { id: true, timezone: true } });
    if (!city) throw notFound("Grad nije pronađen.");
    if (!actor.staffCityIds.includes(city.id)) throw forbidden("Nisi član nijedne institucije u ovom gradu.");
    return city;
  }
  const visible = { contentState: "VISIBLE" as const, deletedAt: null };
  /** The actor's institutions in one city (the command centre's "mine"). */
  const mineIn = (actor: Actor, cityId: string) => {
    const ms = actor.memberships.filter((m) => m.cityId === cityId);
    return {
      ids: [...new Set(ms.map((m) => m.institutionId))],
      institutions: [...new Map(ms.map((m) => [m.institutionSlug, { slug: m.institutionSlug, name: m.institutionName }])).values()],
    };
  };
  const assignedTo = (institutionIds: string[]) => ({ assignments: { some: { endedAt: null, institutionId: { in: institutionIds } } } });
  const author = (u: { id: string; displayName: string; status: string }, anonymous = false) =>
    anonymous ? ({ kind: "anonymous" } as const) : u.status === "DELETED" ? ({ kind: "former_user" } as const) : ({ kind: "user", id: u.id, displayName: u.displayName, avatarUrl: null } as const);

  return [
    defineRoute({
      method: "get",
      path: "/workspace/context",
      summary: "Memberships and assignable institutions of the signed-in staff member",
      tags: ["Workspace"],
      auth: "staff",
      responses: { 200: { description: "Context", schema: envelope(workspaceContextSchema) }, ...problems(401, 403) },
      handler: async ({ actor }) => {
        // Staff memberships only: a worker membership elsewhere carries no staff authority (ADR 026).
        const ms = await db.institutionMembership.findMany({
          where: { userId: actor!.userId, revokedAt: null, role: { in: [...STAFF_MEMBERSHIP_ROLES] }, institution: { isActive: true } },
          select: {
            id: true,
            role: true,
            title: true,
            department: { select: { id: true, name: true } },
            institution: { select: { id: true, slug: true, name: true, verification: true, city: { select: { slug: true, name: true } } } },
          },
        });
        const staffCities = await db.city.findMany({ where: { id: { in: actor!.staffCityIds } }, orderBy: { name: "asc" }, select: { id: true, slug: true } });
        const areas = (await Promise.all(staffCities.map(async (c) => ({ citySlug: c.slug, area: await staffArea(db, actor!, c.id) })))).flatMap(({ citySlug, area }) =>
          area ? [{ citySlug, units: area.units }] : [],
        );
        const assignable = await db.institution.findMany({
          where: { cityId: { in: actor!.staffCityIds }, isActive: true },
          orderBy: [{ isCoordinator: "desc" }, { name: "asc" }],
          select: { id: true, slug: true, name: true, city: { select: { slug: true } }, departments: { where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } } },
        });
        return {
          body: {
            data: {
              memberships: ms.map((m) => ({
                membershipId: m.id,
                role: m.role,
                title: m.title,
                department: m.department,
                institution: { id: m.institution.id, slug: m.institution.slug, name: m.institution.name, verification: m.institution.verification },
                city: m.institution.city,
              })),
              areas,
              assignable: assignable.map((i) => ({ id: i.id, slug: i.slug, name: i.name, citySlug: i.city.slug, departments: i.departments })),
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/workspace/overview",
      summary: "What needs attention today in a city",
      tags: ["Workspace"],
      auth: "staff",
      request: { query: cityQuery },
      responses: { 200: { description: "Overview", schema: envelope(workspaceOverviewSchema) }, ...problems(401, 403, 404) },
      handler: async ({ query, actor }) => {
        const city = await staffCity(actor!, query.city);
        const now = clock.now();
        const todayStart = zonedMidnight(localDate(now, city.timezone), city.timezone);
        const base = { cityId: city.id, ...visible };
        const active = { in: [...ACTIVE_STATUSES] };
        const mine = mineIn(actor!, city.id);
        const mineWhere = { ...base, ...assignedTo(mine.ids) };
        const feedbackWhere = { createdAt: { gte: new Date(now.getTime() - FEEDBACK_DAYS * DAY_MS) }, report: mineWhere };
        const area = await staffArea(db, actor!, city.id);
        const areaWhere = area ? { ...base, ...inAreaOrAssigned(area) } : null;
        const [areaByStatus, areaOverdue] = areaWhere
          ? await Promise.all([
              db.report.groupBy({ by: ["status"], where: areaWhere, _count: { _all: true } }),
              db.report.count({ where: { ...areaWhere, status: active, estimatedResolutionAt: { lt: now } } }),
            ])
          : [[], 0];
        const areaCount = new Map(areaByStatus.map((g) => [g.status, g._count._all]));
        const [mineByStatus, mineOverdue, feedbackCounts, latestFeedback, fieldWork] = await Promise.all([
          db.report.groupBy({ by: ["status"], where: { ...mineWhere, status: active }, _count: { _all: true } }),
          db.report.count({ where: { ...mineWhere, status: active, estimatedResolutionAt: { lt: now } } }),
          db.resolutionFeedback.groupBy({ by: ["type"], where: feedbackWhere, _count: { _all: true } }),
          db.resolutionFeedback.findMany({
            where: { ...feedbackWhere, AND: [{ comment: { not: null } }, { NOT: { comment: "" } }] },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 5,
            select: { id: true, type: true, comment: true, createdAt: true, report: { select: { number: true, title: true } } },
          }),
          work.summary(actor!, city.id),
        ]);
        const statusCount = new Map(mineByStatus.map((g) => [g.status, g._count._all]));
        const feedbackOf = (type: string) => feedbackCounts.find((g) => g.type === type)?._count._all ?? 0;
        const [incomingToday, incomingWeek, unassigned, overdue, awaitingFirstResponse, pendingReopenRequests, possibleDuplicates] = await Promise.all([
          db.report.count({ where: { ...base, createdAt: { gte: todayStart } } }),
          db.report.count({ where: { ...base, createdAt: { gte: new Date(now.getTime() - 7 * DAY_MS) } } }),
          db.report.count({ where: { ...base, status: active, assignments: { none: { endedAt: null } } } }),
          db.report.count({ where: { ...base, status: active, estimatedResolutionAt: { lt: now } } }),
          db.report.count({ where: { ...base, status: "SUBMITTED", firstResponseAt: null, createdAt: { lt: new Date(now.getTime() - 3 * DAY_MS) } } }),
          db.resolutionFeedback.count({ where: { type: "NOT_RESOLVED", review: "PENDING", report: base } }),
          db.contentFlag.count({ where: { status: "OPEN", reason: "POSSIBLE_DUPLICATE", report: base } }),
        ]);
        return {
          body: {
            data: {
              incomingToday,
              incomingWeek,
              unassigned,
              overdue,
              awaitingFirstResponse,
              pendingReopenRequests,
              possibleDuplicates,
              mine: {
                institutions: mine.institutions,
                open: [...statusCount.values()].reduce((n, c) => n + c, 0),
                overdue: mineOverdue,
                byStatus: ACTIVE_STATUSES.flatMap((status) => (statusCount.get(status) ? [{ status, count: statusCount.get(status)! }] : [])),
              },
              area: area
                ? {
                    units: area.units,
                    total: [...areaCount.values()].reduce((n, c) => n + c, 0),
                    open: ACTIVE_STATUSES.reduce((n, s) => n + (areaCount.get(s) ?? 0), 0),
                    overdue: areaOverdue,
                    resolved: areaCount.get("RESOLVED") ?? 0,
                    byStatus: REPORT_STATUSES.flatMap((status) => (areaCount.get(status) ? [{ status, count: areaCount.get(status)! }] : [])),
                  }
                : null,
              fieldWork,
              feedback: {
                days: FEEDBACK_DAYS,
                confirmed: feedbackOf("CONFIRMED_RESOLVED"),
                notResolved: feedbackOf("NOT_RESOLVED"),
                latest: latestFeedback.map((f) => ({
                  id: f.id,
                  reportNumber: f.report.number,
                  reportTitle: f.report.title,
                  type: f.type,
                  comment: f.comment!,
                  createdAt: f.createdAt.toISOString(),
                })),
              },
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/workspace/map",
      summary: "Open reports assigned to the staff member's institutions in a city, or in their area, as map points",
      description: `The command centre's map (Phase 14.5). \`area=mine\` (Phase 15.2): open reports in the staff member's area or assigned to their institutions; without an area, as without the parameter. At most ${LIMITS.mapPointCap} points, newest first; \`truncated\` says some were left out.`,
      tags: ["Workspace"],
      auth: "staff",
      request: { query: mapQuery },
      responses: { 200: { description: "Points", schema: envelope(workspaceMapSchema) }, ...problems(400, 401, 403, 404) },
      handler: async ({ query, actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        const city = await staffCity(actor!, query.city);
        const area = query.area === "mine" ? await staffArea(db, actor!, city.id) : null;
        const where = { cityId: city.id, ...visible, status: { in: [...ACTIVE_STATUSES] }, ...(area ? inAreaOrAssigned(area) : assignedTo(mineIn(actor!, city.id).ids)) };
        const [rows, total] = await Promise.all([
          db.report.findMany({
            where,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: LIMITS.mapPointCap,
            select: { id: true, number: true, latitude: true, longitude: true, status: true, categoryId: true, upvoteCount: true, downvoteCount: true, title: true },
          }),
          db.report.count({ where }),
        ]);
        return {
          body: {
            data: {
              points: rows.map((r) => ({
                id: r.id,
                number: r.number,
                lat: r.latitude,
                lng: r.longitude,
                status: r.status,
                categoryId: r.categoryId,
                net: r.upvoteCount - r.downvoteCount,
                title: r.title.length > 80 ? `${r.title.slice(0, 79)}…` : r.title,
              })),
              truncated: total > rows.length,
              total,
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/workspace/reports",
      summary: "Triage queue with priority scores",
      tags: ["Workspace"],
      auth: "staff",
      request: { query: workspaceReportsQuerySchema },
      responses: { 200: { description: "Rows", schema: z.strictObject({ data: z.array(workspaceReportRowSchema), meta: pageMetaSchema }) }, ...problems(400, 401, 403, 404) },
      handler: async ({ query, actor }) => {
        const city = await staffCity(actor!, query.city);
        const now = clock.now();
        const myInstitutions = actor!.memberships.filter((m) => m.cityId === city.id).map((m) => m.institutionId);
        // „Moje područje" (Phase 15.2): in the area or assigned to the actor's institutions; without an area, the whole city.
        const area = query.area === "mine" ? await staffArea(db, actor!, city.id) : null;
        const categoryIds = query.category?.length
          ? (await db.category.findMany({ where: { OR: [{ slug: { in: query.category } }, { id: { in: query.category.filter((c) => /^[0-9a-f-]{36}$/i.test(c)) } }] }, select: { id: true } })).map((c) => c.id)
          : null;
        const assignedFilter =
          query.assigned === "unassigned"
            ? { assignments: { none: { endedAt: null } } }
            : query.assigned === "my_institution"
              ? { assignments: { some: { endedAt: null, institutionId: { in: myInstitutions } } } }
              : query.assigned === "me"
                ? { assignments: { some: { endedAt: null, assignedById: actor!.userId } } }
                : {};
        // Overdue = active and past the estimated resolution date (ARCHITECTURE §10.3), whatever else is chosen.
        const statuses = query.status?.length ? query.status : [...ACTIVE_STATUSES];
        const where = {
          cityId: city.id,
          ...visible,
          status: { in: query.overdue ? statuses.filter((s) => (ACTIVE_STATUSES as readonly string[]).includes(s)) : statuses },
          ...(query.overdue ? { estimatedResolutionAt: { lt: now } } : {}),
          ...(query.severity?.length ? { severity: { in: query.severity } } : {}),
          ...(categoryIds ? { categoryId: { in: categoryIds } } : {}),
          ...(query.minAgeDays ? { createdAt: { lt: new Date(now.getTime() - query.minAgeDays * DAY_MS) } } : {}),
          ...(query.q ? { OR: [{ title: { contains: query.q, mode: "insensitive" as const } }, { addressText: { contains: query.q, mode: "insensitive" as const } }, ...(/^\d+$/.test(query.q) ? [{ number: Number(query.q) }] : [])] } : {}),
          ...(query.institution ? { assignments: { some: { endedAt: null, institution: { slug: query.institution } } } } : assignedFilter),
          ...(query.department ? { assignments: { some: { endedAt: null, departmentId: query.department } } } : {}),
          // AND, so it never replaces the search's own OR.
          ...(area ? { AND: [inAreaOrAssigned(area)] } : {}),
        };
        // 1) Score every matching report from a narrow projection (the priority formula lives only in
        //    @mojgrad/shared), 2) sort, 3) load full rows for the requested page only. Ranking and total
        //    stay correct at any queue size (an earlier `take: 2000` without ORDER BY scored an arbitrary subset).
        const [candidates, categoryDefaults] = await Promise.all([
          db.report.findMany({ where, select: { id: true, severity: true, categoryId: true, createdAt: true, upvoteCount: true, downvoteCount: true, estimatedResolutionAt: true } }),
          db.category.findMany({ select: { id: true, defaultSeverity: true } }),
        ]);
        const defaultSeverity = new Map(categoryDefaults.map((c) => [c.id, c.defaultSeverity as AssessedSeverity]));
        const scored = candidates.map((r) => ({
          r,
          p: priorityScore({ severity: r.severity, categoryDefaultSeverity: defaultSeverity.get(r.categoryId) ?? "MEDIUM", createdAt: r.createdAt, now, upvotes: r.upvoteCount, downvotes: r.downvoteCount }),
        }));
        const byDue = (x: (typeof scored)[number]) => x.r.estimatedResolutionAt?.getTime() ?? Number.POSITIVE_INFINITY;
        scored.sort((a, b) =>
          query.sort === "oldest"
            ? a.r.createdAt.getTime() - b.r.createdAt.getTime()
            : query.sort === "newest"
              ? b.r.createdAt.getTime() - a.r.createdAt.getTime()
              : query.sort === "due"
                ? byDue(a) - byDue(b)
                : b.p.score - a.p.score || a.r.createdAt.getTime() - b.r.createdAt.getTime(),
        );
        const total = scored.length;
        const pageScored = scored.slice((query.page - 1) * query.pageSize, query.page * query.pageSize);
        const details = await db.report.findMany({
          where: { id: { in: pageScored.map((s) => s.r.id) } },
          select: {
            id: true,
            number: true,
            title: true,
            status: true,
            statusChangedAt: true,
            severity: true,
            addressText: true,
            createdAt: true,
            estimatedResolutionAt: true,
            upvoteCount: true,
            downvoteCount: true,
            commentCount: true,
            isDemo: true,
            isAnonymousPublic: true,
            author: { select: { id: true, displayName: true, status: true } },
            adminUnit: { select: { id: true, name: true } },
            category: { select: { id: true, slug: true, name: true, iconKey: true, group: true, defaultSeverity: true } },
            assignments: {
              where: { endedAt: null },
              take: 1,
              select: { dueAt: true, department: { select: { id: true, name: true } }, institution: { select: { slug: true, name: true, logoKey: true, verification: true } } },
            },
          },
        });
        const detailById = new Map(details.map((d) => [d.id, d]));
        const page = pageScored.flatMap(({ r: c, p }) => {
          const r = detailById.get(c.id);
          return r ? [{ r, p }] : []; // a row deleted between the two reads simply drops out
        });
        return {
          body: {
            data: page.map(({ r, p }) => {
              const a = r.assignments[0];
              return {
                id: r.id,
                number: r.number,
                title: r.title,
                category: { id: r.category.id, slug: r.category.slug, name: r.category.name, iconKey: r.category.iconKey, group: r.category.group },
                status: r.status,
                statusChangedAt: r.statusChangedAt.toISOString(),
                severity: r.severity,
                location: { addressText: r.addressText, adminUnit: r.adminUnit },
                // Staff see the author's name for follow-up questions; anonymity is a public-display setting.
                author: author(r.author),
                createdAt: r.createdAt.toISOString(),
                ageDays: Math.max(0, Math.floor((now.getTime() - r.createdAt.getTime()) / DAY_MS)),
                estimatedResolutionAt: r.estimatedResolutionAt?.toISOString() ?? null,
                assignment: a
                  ? { institution: { slug: a.institution.slug, name: a.institution.name, logoUrl: null, verification: a.institution.verification }, department: a.department, dueAt: a.dueAt?.toISOString() ?? null }
                  : null,
                support: { up: r.upvoteCount, down: r.downvoteCount, net: r.upvoteCount - r.downvoteCount },
                commentCount: r.commentCount,
                priority: { score: p.score, band: p.band, severityEffective: p.severityEffective, severityFromCategory: p.severityFromCategory, agePoints: p.agePoints, supportPoints: p.supportPoints },
                isDemo: r.isDemo,
              };
            }),
            meta: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/workspace/reopen-requests",
      summary: "Pending 'not resolved' feedback in a city",
      tags: ["Workspace"],
      auth: "staff",
      request: { query: cityQuery },
      responses: { 200: { description: "Requests", schema: z.strictObject({ data: z.array(reopenRequestSchema), meta: pageMetaSchema }) }, ...problems(401, 403, 404) },
      handler: async ({ query, actor }) => {
        const city = await staffCity(actor!, query.city);
        const rows = await db.resolutionFeedback.findMany({
          where: { type: "NOT_RESOLVED", review: "PENDING", report: { cityId: city.id, ...visible } },
          orderBy: { createdAt: "asc" },
          take: 100,
          select: {
            id: true,
            comment: true,
            createdAt: true,
            user: { select: { id: true, displayName: true, status: true } },
            report: { select: { id: true, number: true, title: true, resolvedAt: true } },
          },
        });
        return {
          body: {
            data: rows.map((f) => ({
              feedbackId: f.id,
              report: { id: f.report.id, number: f.report.number, title: f.report.title, resolvedAt: f.report.resolvedAt?.toISOString() ?? null },
              author: author(f.user),
              comment: f.comment,
              createdAt: f.createdAt.toISOString(),
            })),
            meta: { page: 1, pageSize: 100, total: rows.length, totalPages: rows.length ? 1 : 0 },
          },
        };
      },
    }),
  ];
}
