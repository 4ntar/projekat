// Public institution directory and profiles. Stats are computed from real assignments and
// status history only; medians are withheld below KPI_MIN_N (no misleading small samples).
import { ACTIVE_STATUSES, institutionListItemSchema, institutionProfileSchema, institutionsQuerySchema, KPI_MIN_N } from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { notFound } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { mediaUrl } from "../../core/storage/urls.ts";

export function institutionsRoutes(deps: AppDeps) {
  const { db, config } = deps;
  const logo = (key: string | null) => (key ? mediaUrl(config, key, "256.webp") : null);

  async function openCounts(ids: string[]): Promise<Map<string, number>> {
    if (!ids.length) return new Map();
    const rows = await db.reportAssignment.groupBy({
      by: ["institutionId"],
      where: { institutionId: { in: ids }, endedAt: null, report: { status: { in: [...ACTIVE_STATUSES] }, contentState: "VISIBLE", deletedAt: null } },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.institutionId, r._count._all]));
  }

  return [
    defineRoute({
      method: "get",
      path: "/institutions",
      summary: "Active institutions (optionally per city or type)",
      tags: ["Institutions"],
      auth: "public",
      request: { query: institutionsQuerySchema },
      responses: { 200: { description: "Institutions", schema: envelope(z.array(institutionListItemSchema)) }, ...problems(400) },
      handler: async ({ query, res }) => {
        const rows = await db.institution.findMany({
          where: { isActive: true, ...(query.type ? { type: query.type } : {}), ...(query.city ? { city: { slug: query.city, isActive: true } } : { city: { isActive: true } }) },
          orderBy: [{ isCoordinator: "desc" }, { name: "asc" }],
          select: { id: true, slug: true, name: true, shortName: true, type: true, verification: true, logoKey: true, isCoordinator: true, city: { select: { slug: true, name: true } } },
        });
        const counts = await openCounts(rows.map((r) => r.id));
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        return {
          body: {
            data: rows.map(({ id, logoKey, ...r }) => ({ ...r, logoUrl: logo(logoKey), assignedOpen: counts.get(id) ?? 0 })),
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/institutions/{slug}",
      summary: "Institution profile with jurisdiction, departments and performance stats",
      tags: ["Institutions"],
      auth: "public",
      request: { params: z.object({ slug: z.string().min(1).max(120) }) },
      responses: { 200: { description: "Profile", schema: envelope(institutionProfileSchema) }, ...problems(404) },
      handler: async ({ params, res }) => {
        const inst = await db.institution.findFirst({
          where: { slug: params.slug, isActive: true, city: { isActive: true } },
          select: {
            id: true,
            slug: true,
            name: true,
            shortName: true,
            type: true,
            verification: true,
            description: true,
            logoKey: true,
            websiteUrl: true,
            publicEmail: true,
            publicPhone: true,
            emergencyPhone: true,
            address: true,
            workingHours: true,
            isCoordinator: true,
            city: { select: { slug: true, name: true } },
            jurisdictions: { select: { adminUnit: { select: { id: true, name: true, type: true, sortOrder: true } } } },
            categories: { select: { category: { select: { id: true, slug: true, name: true, iconKey: true, group: true, sortOrder: true } } } },
            departments: { where: { isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, description: true } },
          },
        });
        if (!inst) throw notFound("Institucija nije pronađena.");

        const [stats] = await db.$queryRaw<Record<string, unknown>[]>`
          WITH assigned AS (
            SELECT DISTINCT r.id, r.status, r.created_at, r.first_response_at, r.resolved_at
            FROM report_assignments a
            JOIN reports r ON r.id = a.report_id
            WHERE a.institution_id = ${inst.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
          )
          SELECT
            count(*) FILTER (WHERE status = 'RESOLVED') AS resolved_total,
            count(*) FILTER (WHERE resolved_at IS NOT NULL) AS n,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM first_response_at - created_at) / 3600)
              FILTER (WHERE first_response_at IS NOT NULL) AS median_first_h,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM resolved_at - created_at) / 3600)
              FILTER (WHERE resolved_at IS NOT NULL) AS median_resolution_h,
            (SELECT count(DISTINCT h.report_id) FROM report_status_history h WHERE h.to_status = 'REOPENED' AND h.report_id IN (SELECT id FROM assigned)) AS reopened
          FROM assigned`;
        const open = (await openCounts([inst.id])).get(inst.id) ?? 0;
        const n = Number(stats?.n ?? 0);
        const resolvedTotal = Number(stats?.resolved_total ?? 0);
        const reopened = Number(stats?.reopened ?? 0);
        const median = (v: unknown) => (n >= KPI_MIN_N && v !== null && v !== undefined ? Math.round(Number(v) * 10) / 10 : null);
        const { id: _id, logoKey, jurisdictions, categories, ...rest } = inst;
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        return {
          body: {
            data: {
              ...rest,
              logoUrl: logo(logoKey),
              jurisdiction: jurisdictions
                .map((j) => j.adminUnit)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map(({ sortOrder: _s, ...u }) => u),
              categories: categories
                .map((c) => c.category)
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map(({ sortOrder: _s, ...c }) => c),
              stats: {
                assignedOpen: open,
                resolvedTotal,
                medianFirstResponseHours: median(stats?.median_first_h),
                medianResolutionHours: median(stats?.median_resolution_h),
                reopenRate: n >= KPI_MIN_N ? Math.min(1, reopened / Math.max(1, n)) : null,
                n,
              },
            },
          },
        };
      },
    }),
  ];
}
