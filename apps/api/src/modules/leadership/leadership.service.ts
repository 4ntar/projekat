// The city overview for city and municipal leadership (Phase 14.5, docs/API_DESIGN.md §5.20, ADR 027), and since
// Phase 15.2 the staff's „Uvid" tab. Read-only.
// Every number is a DB query with the definitions of ARCHITECTURE §10.3 (and the leadership rows added there):
// visible, non-deleted reports of the city, optionally limited to one municipality and the areas inside it.
import { ACTIVE_STATUSES, KPI_MIN_N, type LeadershipOverview, type LeadershipRange } from "@mojgrad/shared";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { leadershipPolicy } from "../../core/auth/policies.ts";
import { forbidden, notFound } from "../../core/errors/app-error.ts";
import { unitSubtree } from "../admin-units/areas.ts";
import { bucketStarts, defaultInterval, resolvePeriod } from "../analytics/period.ts";

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
/** A median in hours, rounded to a tenth, withheld below KPI_MIN_N (ARCHITECTURE §10.3). */
const median = (value: unknown, n: number) => ({ value: n >= KPI_MIN_N && value !== null && value !== undefined ? Math.round(Number(value) * 10) / 10 : null, n });
const share = (part: number, whole: number) => (whole >= KPI_MIN_N ? part / whole : null);
const ACTIVE = [...ACTIVE_STATUSES] as string[];
const CATEGORY_LIMIT = 8;
const INITIATIVE_LIMIT = 6;

interface Unit {
  id: string;
  name: string;
  type: string;
  parentId: string | null;
  sortOrder: number;
}

export function createLeadershipService(deps: Pick<AppDeps, "db" | "clock">) {
  const { db, clock } = deps;

  /**
   * A municipal leader opens on their own municipality; city-wide leadership and Super Admins on the whole city.
   * Without leadership in the city, staff of municipal services open on their municipality (the „Uvid" tab, Phase 15.2).
   */
  async function defaultUnitId(actor: Actor, cityId: string): Promise<string | null> {
    if (actor.role === "SUPER_ADMIN") return null;
    const leading = actor.leadershipMemberships.filter((m) => m.cityId === cityId);
    let institutionIds: string[];
    if (leading.length) {
      if (leading.some((m) => m.institutionType !== "MUNICIPALITY")) return null;
      institutionIds = leading.map((m) => m.institutionId);
    } else {
      institutionIds = [...new Set(actor.memberships.filter((m) => m.cityId === cityId).map((m) => m.institutionId))];
      if (!institutionIds.length) return null;
      const cityWide = await db.institution.count({ where: { id: { in: institutionIds }, type: { not: "MUNICIPALITY" } } });
      if (cityWide > 0) return null;
    }
    const j = await db.institutionJurisdiction.findFirst({
      where: { institutionId: { in: institutionIds }, adminUnit: { type: "MUNICIPALITY", isActive: true, cityId } },
      orderBy: { adminUnit: { sortOrder: "asc" } },
      select: { adminUnitId: true },
    });
    return j?.adminUnitId ?? null;
  }

  return {
    async overview(actor: Actor, citySlug: string, query: { range: LeadershipRange; unit?: string | undefined; scope?: "city" | undefined }): Promise<LeadershipOverview> {
      const city = await db.city.findFirst({ where: { slug: citySlug, isActive: true }, select: { id: true, slug: true, name: true, timezone: true } });
      if (!city) throw notFound("Grad nije pronađen.");
      if (!leadershipPolicy.viewCity(actor, city.id)) throw forbidden("Pregled grada vide rukovodstvo i službe ovog grada.");
      const now = clock.now();
      const p = resolvePeriod({ range: query.range }, now, city.timezone);
      const units: Unit[] = await db.administrativeUnit.findMany({
        where: { cityId: city.id, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, type: true, parentId: true, sortOrder: true },
      });
      const municipalities = units.filter((u) => u.type === "MUNICIPALITY");
      const unitId = query.unit ?? (query.scope === "city" ? null : await defaultUnitId(actor, city.id));
      const unit = unitId ? municipalities.find((u) => u.id === unitId) : null;
      if (unitId && !unit) throw notFound("Općina nije pronađena.");
      // null = the whole city; otherwise the municipality and every area inside it.
      const scope: string[] | null = unit ? unitSubtree(units, [unit.id]) : null;
      const inScope = scope ? { adminUnitId: { in: scope } } : {};
      const reportWhere = { cityId: city.id, contentState: "VISIBLE" as const, deletedAt: null, ...inScope };
      const interval = defaultInterval(p);
      const tz = city.timezone;

      const [kpiRows, reopenRows, feedbackRows, institutionRows, unitRows, categoryGroups, created, resolved, initiatives] = await Promise.all([
        db.$queryRaw<Record<string, unknown>[]>`
          SELECT
            count(*) FILTER (WHERE r.status::text = ANY(${ACTIVE}::text[])) AS open,
            count(*) FILTER (WHERE r.status::text = ANY(${ACTIVE}::text[]) AND r.estimated_resolution_at < ${now}) AS overdue,
            count(*) FILTER (WHERE r.status::text = ANY(${ACTIVE}::text[])
              AND NOT EXISTS (SELECT 1 FROM report_assignments a WHERE a.report_id = r.id AND a.ended_at IS NULL)) AS unassigned,
            count(*) FILTER (WHERE r.created_at >= ${p.from} AND r.created_at < ${p.to}) AS created,
            count(*) FILTER (WHERE r.resolved_at >= ${p.from} AND r.resolved_at < ${p.to}) AS resolved,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM r.resolved_at - r.created_at) / 3600)
              FILTER (WHERE r.resolved_at >= ${p.from} AND r.resolved_at < ${p.to}) AS median_resolution_h,
            count(*) FILTER (WHERE r.first_response_at >= ${p.from} AND r.first_response_at < ${p.to}) AS n_first,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM r.first_response_at - r.created_at) / 3600)
              FILTER (WHERE r.first_response_at >= ${p.from} AND r.first_response_at < ${p.to}) AS median_first_h
          FROM reports r
          WHERE r.city_id = ${city.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))`,
        // Resolutions recorded in the period, and how many of those reports were reopened afterwards.
        db.$queryRaw<Record<string, unknown>[]>`
          SELECT count(*) AS resolutions,
            count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM report_status_history later
              WHERE later.report_id = h.report_id AND later.to_status = 'REOPENED' AND later.created_at > h.created_at)) AS reopened
          FROM report_status_history h JOIN reports r ON r.id = h.report_id
          WHERE h.to_status = 'RESOLVED' AND h.created_at >= ${p.from} AND h.created_at < ${p.to}
            AND r.city_id = ${city.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))`,
        db.$queryRaw<Record<string, unknown>[]>`
          SELECT count(*) FILTER (WHERE f.type = 'CONFIRMED_RESOLVED') AS confirmed, count(*) AS answers
          FROM resolution_feedback f JOIN reports r ON r.id = f.report_id
          WHERE f.created_at >= ${p.from} AND f.created_at < ${p.to}
            AND r.city_id = ${city.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))`,
        // Every active institution of the city with the reports assigned to it now (a resolved report keeps its assignment).
        db.$queryRaw<Record<string, unknown>[]>`
          SELECT i.slug, i.name, i.type::text AS type,
            count(r.id) FILTER (WHERE r.status::text = ANY(${ACTIVE}::text[])) AS open,
            count(r.id) FILTER (WHERE r.status::text = ANY(${ACTIVE}::text[]) AND r.estimated_resolution_at < ${now}) AS overdue,
            count(r.id) FILTER (WHERE r.resolved_at >= ${p.from} AND r.resolved_at < ${p.to}) AS resolved,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM r.resolved_at - r.created_at) / 3600)
              FILTER (WHERE r.resolved_at >= ${p.from} AND r.resolved_at < ${p.to}) AS median_resolution_h
          FROM institutions i
          LEFT JOIN report_assignments a ON a.institution_id = i.id AND a.ended_at IS NULL
          LEFT JOIN reports r ON r.id = a.report_id AND r.city_id = i.city_id AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))
          WHERE i.city_id = ${city.id}::uuid AND i.is_active
          GROUP BY i.id`,
        db.$queryRaw<{ unit_id: string | null; created: bigint; open: bigint }[]>`
          SELECT r.admin_unit_id AS unit_id,
            count(*) FILTER (WHERE r.created_at >= ${p.from} AND r.created_at < ${p.to}) AS created,
            count(*) FILTER (WHERE r.status::text = ANY(${ACTIVE}::text[])) AS open
          FROM reports r
          WHERE r.city_id = ${city.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))
          GROUP BY r.admin_unit_id`,
        db.report.groupBy({ by: ["categoryId"], where: { ...reportWhere, createdAt: { gte: p.from, lt: p.to } }, _count: { _all: true } }),
        db.$queryRaw<{ bucket: string; n: bigint }[]>`
          SELECT to_char(date_trunc(${interval}, r.created_at AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS bucket, count(*) AS n
          FROM reports r
          WHERE r.city_id = ${city.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND r.created_at >= ${p.from} AND r.created_at < ${p.to}
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))
          GROUP BY 1`,
        db.$queryRaw<{ bucket: string; n: bigint }[]>`
          SELECT to_char(date_trunc(${interval}, r.resolved_at AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS bucket, count(*) AS n
          FROM reports r
          WHERE r.city_id = ${city.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
            AND r.resolved_at >= ${p.from} AND r.resolved_at < ${p.to}
            AND (${scope}::uuid[] IS NULL OR r.admin_unit_id = ANY(${scope}::uuid[]))
          GROUP BY 1`,
        db.citizenInitiative.findMany({
          where: { cityId: city.id, contentState: "VISIBLE", endorsedByInstitutionId: { not: null }, endorsedAt: { not: null } },
          orderBy: [{ endorsedAt: "desc" }, { id: "desc" }],
          take: INITIATIVE_LIMIT,
          select: { id: true, title: true, status: true, endorsedAt: true, endorsedBy: { select: { slug: true, name: true } } },
        }),
      ]);

      const k = kpiRows[0] ?? {};
      const resolutions = num(reopenRows[0]?.resolutions);
      const reopened = num(reopenRows[0]?.reopened);
      const answers = num(feedbackRows[0]?.answers);
      const confirmed = num(feedbackRows[0]?.confirmed);

      // Areas: the top-level areas (the municipalities, where the city has them) or the chosen municipality's own areas.
      const byUnit = new Map(unitRows.map((r) => [r.unit_id, { created: num(r.created), open: num(r.open) }]));
      const rowsFor = unit ? units.filter((u) => u.parentId === unit.id) : units.filter((u) => u.parentId === null);
      const counted = new Set<string>();
      const areas: LeadershipOverview["areas"] = rowsFor.map((u) => {
        const ids = unitSubtree(units, [u.id]);
        let createdN = 0;
        let openN = 0;
        for (const id of ids) {
          counted.add(id);
          createdN += byUnit.get(id)?.created ?? 0;
          openN += byUnit.get(id)?.open ?? 0;
        }
        return { unit: { id: u.id, name: u.name }, created: createdN, open: openN };
      });
      // Reports in no listed area: without any area (whole city) or on the municipality itself.
      let restCreated = 0;
      let restOpen = 0;
      for (const [id, c] of byUnit) {
        if (id && counted.has(id)) continue;
        restCreated += c.created;
        restOpen += c.open;
      }
      if (restCreated + restOpen > 0) areas.push({ unit: null, created: restCreated, open: restOpen });

      const topCategories = [...categoryGroups].sort((a, b) => b._count._all - a._count._all).slice(0, CATEGORY_LIMIT);
      const categoryRows = await db.category.findMany({
        where: { id: { in: topCategories.map((c) => c.categoryId) } },
        select: { id: true, slug: true, name: true, iconKey: true, group: true },
      });
      const categoryById = new Map(categoryRows.map((c) => [c.id, c]));
      const createdBy = new Map(created.map((r) => [r.bucket, Number(r.n)]));
      const resolvedBy = new Map(resolved.map((r) => [r.bucket, Number(r.n)]));

      return {
        city: { slug: city.slug, name: city.name },
        period: { from: p.from.toISOString(), to: p.to.toISOString(), preset: query.range },
        timezone: city.timezone,
        unit: unit ? { id: unit.id, name: unit.name } : null,
        units: municipalities.map((u) => ({ id: u.id, name: u.name })),
        kpis: {
          open: num(k.open),
          overdue: num(k.overdue),
          unassigned: num(k.unassigned),
          created: num(k.created),
          resolved: num(k.resolved),
          medianFirstResponseHours: median(k.median_first_h, num(k.n_first)),
          medianResolutionHours: median(k.median_resolution_h, num(k.resolved)),
          reopenRate: { value: share(reopened, resolutions), resolutions, reopened },
          satisfaction: { value: share(confirmed, answers), confirmed, answers },
        },
        institutions: institutionRows
          .map((r) => ({
            slug: String(r.slug),
            name: String(r.name),
            type: r.type as LeadershipOverview["institutions"][number]["type"],
            open: num(r.open),
            overdue: num(r.overdue),
            resolved: num(r.resolved),
            medianResolutionHours: median(r.median_resolution_h, num(r.resolved)),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "bs")),
        areas,
        categories: topCategories.flatMap((c) => {
          const cat = categoryById.get(c.categoryId);
          return cat ? [{ category: cat, created: c._count._all }] : [];
        }),
        trend: {
          interval,
          points: bucketStarts(p, interval).map((bucket) => ({ bucket, created: createdBy.get(bucket) ?? 0, resolved: resolvedBy.get(bucket) ?? 0 })),
        },
        endorsedInitiatives: initiatives.map((i) => ({
          id: i.id,
          title: i.title,
          status: i.status,
          endorsedBy: { slug: i.endorsedBy!.slug, name: i.endorsedBy!.name },
          endorsedAt: i.endorsedAt!.toISOString(),
        })),
      };
    },
  };
}
