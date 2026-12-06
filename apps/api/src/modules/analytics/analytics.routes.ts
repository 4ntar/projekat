// Public city analytics. Definitions follow ARCHITECTURE §10.3 exactly; moderated (HIDDEN) and
// deleted reports never count. Raw SQL uses Prisma's tagged templates only (parameterised).
import {
  analyticsQuerySchema,
  analyticsSummarySchema,
  areaBreakdownSchema,
  categoryBreakdownSchema,
  DENSITY_CELL_CAP,
  DENSITY_CELL_METERS,
  densityQuerySchema,
  densitySchema,
  KPI_MIN_N,
  statusMixSchema,
  timeseriesQuerySchema,
  timeseriesSchema,
  type ReportStatus,
} from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { notFound } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { cellBounds, queryDensity } from "./density.ts";
import { bucketStarts, defaultInterval, resolvePeriod, type Period } from "./period.ts";

export const METHODOLOGY_VERSION = "2026-11";

const cityParams = z.object({ citySlug: z.string().min(1).max(60) });

const STATUS_GROUP: Record<ReportStatus, "open" | "progress" | "resolved" | "closed"> = {
  SUBMITTED: "open",
  UNDER_REVIEW: "open",
  VERIFIED: "open",
  REOPENED: "open",
  PLANNED: "progress",
  IN_PROGRESS: "progress",
  RESOLVED: "resolved",
  REJECTED: "closed",
  DUPLICATE: "closed",
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
const nullableNum = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const periodOut = (p: Period) => ({ from: p.from.toISOString(), to: p.to.toISOString(), preset: p.preset });
const deltaPct = (value: number, previous: number) => (previous >= KPI_MIN_N ? Math.round(((value - previous) / previous) * 1000) / 10 : null);

export function analyticsRoutes(deps: AppDeps) {
  const { db, clock } = deps;

  async function cityOf(slug: string) {
    const city = await db.city.findFirst({ where: { slug, isActive: true }, select: { id: true, timezone: true, centerLat: true } });
    if (!city) throw notFound("Grad nije pronađen.");
    return city;
  }

  /** Category slugs or ids, as the map sends them. "none" when none of them exists (then nothing matches). */
  async function categoryIdsOf(entries: string[] | undefined): Promise<string[] | null | "none"> {
    if (!entries?.length) return null;
    const ids = entries.filter((e) => UUID_PATTERN.test(e));
    const slugs = entries.filter((e) => !UUID_PATTERN.test(e));
    const rows = await db.category.findMany({
      where: { OR: [...(ids.length ? [{ id: { in: ids } }] : []), ...(slugs.length ? [{ slug: { in: slugs } }] : [])] },
      select: { id: true },
    });
    return rows.length ? rows.map((r) => r.id) : "none";
  }
  const cache = (res: { setHeader(name: string, value: string): unknown }) => res.setHeader("Cache-Control", "public, max-age=120, stale-while-revalidate=600");

  const summaryHandler = async ({ params, query, res }: { params: { citySlug: string }; query: z.output<typeof analyticsQuerySchema>; res: Parameters<typeof cache>[0] }) => {
    const city = await cityOf(params.citySlug);
    const p = resolvePeriod(query, clock.now(), city.timezone);
    const [row] = await db.$queryRaw<Record<string, unknown>[]>`
      SELECT
        count(*) FILTER (WHERE created_at >= ${p.from} AND created_at < ${p.to}) AS total,
        count(*) FILTER (WHERE created_at >= ${p.prevFrom} AND created_at < ${p.from}) AS prev_total,
        count(*) FILTER (WHERE status IN ('SUBMITTED','UNDER_REVIEW','VERIFIED','PLANNED','IN_PROGRESS','REOPENED')) AS active,
        count(*) FILTER (WHERE status IN ('PLANNED','IN_PROGRESS')) AS in_progress,
        count(*) FILTER (WHERE resolved_at >= ${p.from} AND resolved_at < ${p.to}) AS resolved_in_p,
        count(*) FILTER (WHERE resolved_at >= ${p.prevFrom} AND resolved_at < ${p.from}) AS prev_resolved,
        count(*) FILTER (WHERE created_at >= ${p.from} AND created_at < ${p.to} AND status = 'RESOLVED') AS cohort_resolved,
        count(*) FILTER (WHERE created_at >= ${p.from} AND created_at < ${p.to} AND status = 'REJECTED') AS cohort_rejected,
        count(*) FILTER (WHERE created_at >= ${p.from} AND created_at < ${p.to} AND status = 'DUPLICATE') AS cohort_duplicate,
        count(*) FILTER (WHERE resolved_at >= ${p.from} AND resolved_at < ${p.to}) AS n_resolution,
        avg(extract(epoch FROM resolved_at - created_at) / 3600) FILTER (WHERE resolved_at >= ${p.from} AND resolved_at < ${p.to}) AS avg_h,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resolved_at - created_at) / 3600)
          FILTER (WHERE resolved_at >= ${p.from} AND resolved_at < ${p.to}) AS median_h
      FROM reports
      WHERE city_id = ${city.id}::uuid AND content_state = 'VISIBLE' AND deleted_at IS NULL`;
    const total = num(row?.total);
    const resolvedInP = num(row?.resolved_in_p);
    const cohortResolved = num(row?.cohort_resolved);
    const rejected = num(row?.cohort_rejected);
    const duplicate = num(row?.cohort_duplicate);
    const valid = total - rejected - duplicate;
    const n = num(row?.n_resolution);
    const round1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);
    cache(res);
    return {
      body: {
        data: {
          period: periodOut(p),
          timezone: city.timezone,
          methodologyVersion: METHODOLOGY_VERSION,
          kpis: {
            totalReported: { value: total, previous: num(row?.prev_total), deltaPct: deltaPct(total, num(row?.prev_total)) },
            active: { value: num(row?.active) },
            inProgress: { value: num(row?.in_progress) },
            resolvedInPeriod: { value: resolvedInP, previous: num(row?.prev_resolved), deltaPct: deltaPct(resolvedInP, num(row?.prev_resolved)) },
            resolutionRate: { value: valid > 0 ? cohortResolved / valid : null, resolved: cohortResolved, valid: Math.max(0, valid), rejected, duplicate },
            avgResolutionHours: { value: n >= KPI_MIN_N ? round1(nullableNum(row?.avg_h)) : null, n },
            medianResolutionHours: { value: n >= KPI_MIN_N ? round1(nullableNum(row?.median_h)) : null, n },
          },
          sufficiency: { cohortSize: total, sufficient: total >= KPI_MIN_N },
        },
      },
    };
  };

  const summaryRoute = (path: string, summary: string) =>
    defineRoute({
      method: "get",
      path,
      summary,
      tags: ["Analytics"],
      auth: "public",
      request: { params: cityParams, query: analyticsQuerySchema },
      responses: { 200: { description: "KPI summary", schema: envelope(analyticsSummarySchema) }, ...problems(400, 404) },
      handler: summaryHandler,
    });

  return [
    summaryRoute("/analytics/cities/{citySlug}/summary", "City KPIs with previous-period comparison"),
    summaryRoute("/cities/{citySlug}/analytics", "Alias of the analytics summary"),
    defineRoute({
      method: "get",
      path: "/analytics/cities/{citySlug}/timeseries",
      summary: "Created and resolved reports per bucket (city time)",
      tags: ["Analytics"],
      auth: "public",
      request: { params: cityParams, query: timeseriesQuerySchema },
      responses: { 200: { description: "Time series", schema: envelope(timeseriesSchema) }, ...problems(400, 404) },
      handler: async ({ params, query, res }) => {
        const city = await cityOf(params.citySlug);
        const p = resolvePeriod(query, clock.now(), city.timezone);
        const interval = query.interval ?? defaultInterval(p);
        const tz = city.timezone;
        const [created, resolved] = await Promise.all([
          db.$queryRaw<{ bucket: string; n: bigint }[]>`
            SELECT to_char(date_trunc(${interval}, created_at AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS bucket, count(*) AS n
            FROM reports
            WHERE city_id = ${city.id}::uuid AND content_state = 'VISIBLE' AND deleted_at IS NULL
              AND created_at >= ${p.from} AND created_at < ${p.to}
            GROUP BY 1`,
          db.$queryRaw<{ bucket: string; n: bigint }[]>`
            SELECT to_char(date_trunc(${interval}, resolved_at AT TIME ZONE ${tz}), 'YYYY-MM-DD') AS bucket, count(*) AS n
            FROM reports
            WHERE city_id = ${city.id}::uuid AND content_state = 'VISIBLE' AND deleted_at IS NULL
              AND resolved_at >= ${p.from} AND resolved_at < ${p.to}
            GROUP BY 1`,
        ]);
        const c = new Map(created.map((r) => [r.bucket, Number(r.n)]));
        const r = new Map(resolved.map((x) => [x.bucket, Number(x.n)]));
        cache(res);
        return {
          body: {
            data: {
              period: periodOut(p),
              interval,
              points: bucketStarts(p, interval).map((bucket) => ({ bucket, created: c.get(bucket) ?? 0, resolved: r.get(bucket) ?? 0 })),
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/analytics/cities/{citySlug}/categories",
      summary: "Reports in the period by category",
      tags: ["Analytics"],
      auth: "public",
      request: { params: cityParams, query: analyticsQuerySchema },
      responses: { 200: { description: "Category breakdown", schema: envelope(categoryBreakdownSchema) }, ...problems(400, 404) },
      handler: async ({ params, query, res }) => {
        const city = await cityOf(params.citySlug);
        const p = resolvePeriod(query, clock.now(), city.timezone);
        const rows = await db.report.groupBy({
          by: ["categoryId"],
          where: { cityId: city.id, contentState: "VISIBLE", deletedAt: null, createdAt: { gte: p.from, lt: p.to } },
          _count: { _all: true },
        });
        const total = rows.reduce((s, x) => s + x._count._all, 0);
        const cats = await db.category.findMany({
          where: { id: { in: rows.map((x) => x.categoryId) } },
          select: { id: true, slug: true, name: true, iconKey: true, group: true },
        });
        const byId = new Map(cats.map((x) => [x.id, x]));
        cache(res);
        return {
          body: {
            data: {
              period: periodOut(p),
              total,
              items: rows
                .flatMap((x) => {
                  const category = byId.get(x.categoryId);
                  return category ? [{ category, count: x._count._all, share: total ? x._count._all / total : 0 }] : [];
                })
                .sort((a, b) => b.count - a.count),
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/analytics/cities/{citySlug}/areas",
      summary: "Reports in the period by administrative unit",
      tags: ["Analytics"],
      auth: "public",
      request: { params: cityParams, query: analyticsQuerySchema },
      responses: { 200: { description: "Area breakdown", schema: envelope(areaBreakdownSchema) }, ...problems(400, 404) },
      handler: async ({ params, query, res }) => {
        const city = await cityOf(params.citySlug);
        const p = resolvePeriod(query, clock.now(), city.timezone);
        const rows = await db.report.groupBy({
          by: ["adminUnitId"],
          where: { cityId: city.id, contentState: "VISIBLE", deletedAt: null, createdAt: { gte: p.from, lt: p.to } },
          _count: { _all: true },
        });
        const total = rows.reduce((s, x) => s + x._count._all, 0);
        const ids = rows.flatMap((x) => (x.adminUnitId ? [x.adminUnitId] : []));
        const units = await db.administrativeUnit.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
        const byId = new Map(units.map((u) => [u.id, u]));
        cache(res);
        return {
          body: {
            data: {
              period: periodOut(p),
              total,
              items: rows
                .map((x) => ({ unit: x.adminUnitId ? (byId.get(x.adminUnitId) ?? null) : null, count: x._count._all, share: total ? x._count._all / total : 0 }))
                .sort((a, b) => b.count - a.count),
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/analytics/cities/{citySlug}/statuses",
      summary: "Status mix of reports created in the period (four public groups)",
      tags: ["Analytics"],
      auth: "public",
      request: { params: cityParams, query: analyticsQuerySchema },
      responses: { 200: { description: "Status mix", schema: envelope(statusMixSchema) }, ...problems(400, 404) },
      handler: async ({ params, query, res }) => {
        const city = await cityOf(params.citySlug);
        const p = resolvePeriod(query, clock.now(), city.timezone);
        const rows = await db.report.groupBy({
          by: ["status"],
          where: { cityId: city.id, contentState: "VISIBLE", deletedAt: null, createdAt: { gte: p.from, lt: p.to } },
          _count: { _all: true },
        });
        const groups = { open: 0, resolved: 0, progress: 0, closed: 0 };
        for (const x of rows) groups[STATUS_GROUP[x.status]] += x._count._all;
        const total = Object.values(groups).reduce((s, v) => s + v, 0);
        cache(res);
        return {
          body: {
            data: {
              period: periodOut(p),
              total,
              items: (["open", "resolved", "progress", "closed"] as const).map((group) => ({ group, count: groups[group], share: total ? groups[group] / total : 0 })),
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/analytics/cities/{citySlug}/density",
      summary: "Reports per grid cell of about 300 m (problem heat map)",
      description:
        "Visible reports without duplicates, created in the period (range=all: every report), counted per cell of a fixed grid of about 300 × 300 m. " +
        "Takes the map's status and category filters. Busiest cells first, at most 2000: truncated says when more exist, while total and cellCount cover every cell. " +
        "Each cell has its bounds, its main category, the administrative unit most of its reports belong to and the address its reporters gave most often.",
      tags: ["Analytics"],
      auth: "public",
      request: { params: cityParams, query: densityQuerySchema },
      responses: { 200: { description: "Density grid", schema: envelope(densitySchema) }, ...problems(400, 404) },
      handler: async ({ params, query, res }) => {
        const city = await cityOf(params.citySlug);
        const p = query.range === "all" ? null : resolvePeriod({ range: query.range, from: query.from, to: query.to }, clock.now(), city.timezone);
        const period = p ? periodOut(p) : { from: null, to: null, preset: "all" as const };
        const categoryIds = await categoryIdsOf(query.category);
        cache(res);
        if (categoryIds === "none") return { body: { data: { period, cellMeters: DENSITY_CELL_METERS, total: 0, cellCount: 0, truncated: false, cells: [] } } };
        const { rows, cellCount, total } = await queryDensity(db, {
          cityId: city.id,
          centerLat: city.centerLat,
          from: p?.from ?? null,
          to: p?.to ?? null,
          statuses: query.status?.length ? [...new Set(query.status)] : null,
          categoryIds,
          cap: DENSITY_CELL_CAP,
        });
        const [categories, units] = await Promise.all([
          db.category.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.topCategoryId))] } }, select: { id: true, slug: true, name: true, iconKey: true, group: true } }),
          db.administrativeUnit.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => (r.unitId ? [r.unitId] : [])))] } }, select: { id: true, name: true } }),
        ]);
        const categoryById = new Map(categories.map((c) => [c.id, c]));
        const unitById = new Map(units.map((u) => [u.id, u]));
        return {
          body: {
            data: {
              period,
              cellMeters: DENSITY_CELL_METERS,
              total,
              cellCount,
              truncated: cellCount > rows.length,
              cells: rows.flatMap((r) => {
                const category = categoryById.get(r.topCategoryId);
                if (!category) return [];
                return [
                  {
                    id: `${r.row}:${r.col}`,
                    ...cellBounds(r.row, r.col, city.centerLat),
                    count: r.count,
                    topCategory: { category, count: r.topCategoryCount },
                    unit: r.unitId ? (unitById.get(r.unitId) ?? null) : null,
                    address: r.address,
                  },
                ];
              }),
            },
          },
        };
      },
    }),
  ];
}
