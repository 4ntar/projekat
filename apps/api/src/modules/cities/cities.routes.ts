import { ACTIVE_STATUSES, categorySchema, cityDetailSchema, cityLocalizedNamesSchema, citySummarySchema } from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { notFound } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { mediaUrl } from "../../core/storage/urls.ts";

const citySelect = {
  id: true,
  slug: true,
  code: true,
  kind: true,
  name: true,
  localizedNames: true,
  description: true,
  coverImageKey: true,
  coverAttribution: true,
  centerLat: true,
  centerLng: true,
  defaultZoom: true,
  bboxMinLat: true,
  bboxMinLng: true,
  bboxMaxLat: true,
  bboxMaxLng: true,
} as const;

const attributionSchema = z
  .object({ author: z.string(), license: z.string(), licenseUrl: z.string().optional(), sourceUrl: z.string().optional() })
  .nullable()
  .catch(null);

export function citiesRoutes(deps: AppDeps) {
  const { db, config } = deps;

  async function activeCounts(): Promise<Map<string, number>> {
    const rows = await db.report.groupBy({
      by: ["cityId"],
      where: { status: { in: [...ACTIVE_STATUSES] }, contentState: "VISIBLE" },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.cityId, r._count._all]));
  }

  type CityRow = Awaited<ReturnType<typeof db.city.findMany<{ select: typeof citySelect }>>>[number];
  const toSummary = (c: CityRow, active: number) => ({
    slug: c.slug,
    code: c.code,
    kind: c.kind,
    name: c.name,
    localizedNames: cityLocalizedNamesSchema.parse(c.localizedNames),
    description: c.description,
    center: { lat: c.centerLat, lng: c.centerLng },
    defaultZoom: c.defaultZoom,
    bbox: { minLat: c.bboxMinLat, minLng: c.bboxMinLng, maxLat: c.bboxMaxLat, maxLng: c.bboxMaxLng },
    coverImage: c.coverImageKey
      ? {
          url: mediaUrl(config, c.coverImageKey, "1600.webp"),
          srcSet: ["800", "1600"].map((w) => `${mediaUrl(config, c.coverImageKey!, `${w}.webp`)} ${w}w`).join(", "),
        }
      : null,
    coverAttribution: attributionSchema.parse(c.coverAttribution ?? null),
    activeReports: active,
  });

  return [
    defineRoute({
      method: "get",
      path: "/cities",
      summary: "Active cities",
      tags: ["Cities"],
      auth: "public",
      responses: { 200: { description: "Cities", schema: envelope(z.array(citySummarySchema)) } },
      handler: async ({ res }) => {
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        const [cities, counts] = await Promise.all([
          db.city.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: citySelect }),
          activeCounts(),
        ]);
        return { body: { data: cities.map((c) => toSummary(c, counts.get(c.id) ?? 0)) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/cities/{citySlug}",
      summary: "City profile with administrative units and institutions",
      tags: ["Cities"],
      auth: "public",
      request: { params: z.object({ citySlug: z.string().min(1).max(60) }) },
      responses: { 200: { description: "City", schema: envelope(cityDetailSchema) }, ...problems(404) },
      handler: async ({ params, res }) => {
        const city = await db.city.findFirst({ where: { slug: params.citySlug, isActive: true }, select: citySelect });
        if (!city) throw notFound("Grad nije pronađen.");
        const [units, institutions, active] = await Promise.all([
          db.administrativeUnit.findMany({
            where: { cityId: city.id, isActive: true },
            orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
            select: { id: true, parentId: true, type: true, name: true, slug: true },
          }),
          db.institution.findMany({
            where: { cityId: city.id, isActive: true },
            orderBy: { name: "asc" },
            select: { slug: true, name: true, type: true, verification: true, logoKey: true },
          }),
          db.report.count({ where: { cityId: city.id, status: { in: [...ACTIVE_STATUSES] }, contentState: "VISIBLE" } }),
        ]);
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        return {
          body: {
            data: {
              ...toSummary(city, active),
              units,
              institutions: institutions.map(({ logoKey, ...i }) => ({ ...i, logoUrl: logoKey ? mediaUrl(config, logoKey, "256.webp") : null })),
            },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/categories",
      summary: "Active problem categories",
      tags: ["Categories"],
      auth: "public",
      responses: { 200: { description: "Categories", schema: envelope(z.array(categorySchema)) } },
      handler: async ({ res }) => {
        res.setHeader("Cache-Control", "public, max-age=3600");
        const categories = await db.category.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }],
          select: { id: true, slug: true, group: true, name: true, description: true, examples: true, iconKey: true, defaultSeverity: true, safetyHint: true },
        });
        return { body: { data: categories } };
      },
    }),
  ];
}
