import {
  attachImagesBodySchema,
  createReportBodySchema,
  cursorMetaSchema,
  mapPointSchema,
  mapQuerySchema,
  myReportCardSchema,
  myReportsQuerySchema,
  reportCardSchema,
  reportDetailSchema,
  reportFeedQuerySchema,
  similarReportSchema,
  similarReportsQuerySchema,
  updateReportBodySchema,
} from "@mojgrad/shared";
import type { Response } from "express";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createReportsService, type FeedQuery } from "./reports.service.ts";

const TAGS = ["Reports"];

const reportIdParams = z.object({ reportId: z.uuid() });
const reportNumberParams = z.object({ number: z.coerce.number().int().positive().max(2_147_483_647) });
const feedResponse = z.strictObject({ data: z.array(reportCardSchema), meta: cursorMetaSchema }).meta({ id: "ReportFeedPage" });
const myReportsResponse = z.strictObject({ data: z.array(myReportCardSchema), meta: cursorMetaSchema }).meta({ id: "MyReportsPage" });
const mapResponse = envelope(
  z.strictObject({ points: z.array(mapPointSchema), truncated: z.boolean(), total: z.int().min(0) }).meta({ id: "ReportMapPoints" }),
);
const detailResponse = envelope(reportDetailSchema);

/** Guests share a short public cache; anything personalised is never stored. */
function cacheHeaders(res: Response, actor: Actor | null): void {
  res.vary("Cookie");
  res.setHeader("Cache-Control", actor ? "private, no-store" : "public, max-age=60, stale-while-revalidate=300");
}

const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });

export function reportsRoutes(deps: ResolvedAppDeps) {
  const reports = createReportsService(deps);
  const feedDescription =
    "Keyset-paginated cards. `status`, `category` (slugs) and `group` are comma-separated lists. `q` matches title and " +
    "description ignoring case, diacritics and script (Latin/Cyrillic). `near=lat,lng` limits results to `radius` metres " +
    "(default 1500) and is required for `sort=nearby`. `most_supported` ranks open reports only. HIDDEN and DELETED reports never appear.";

  return [
    defineRoute({
      method: "get",
      path: "/reports",
      summary: "Report feed of a city",
      description: feedDescription,
      tags: TAGS,
      auth: "public",
      request: { query: reportFeedQuerySchema },
      responses: { 200: { description: "One page of cards", schema: feedResponse }, ...problems(400, 404) },
      handler: async ({ query, actor, res }) => {
        cacheHeaders(res, actor);
        const { city, ...rest } = query;
        return { body: await reports.feed(city, rest satisfies FeedQuery, actor) };
      },
    }),
    defineRoute({
      method: "get",
      path: "/cities/{citySlug}/reports",
      summary: "Report feed of a city (alias of GET /reports?city=…)",
      description: feedDescription,
      tags: TAGS,
      auth: "public",
      request: { params: z.object({ citySlug: z.string().min(1).max(60) }), query: reportFeedQuerySchema.omit({ city: true }) },
      responses: { 200: { description: "One page of cards", schema: feedResponse }, ...problems(400, 404) },
      handler: async ({ params, query, actor, res }) => {
        cacheHeaders(res, actor);
        return { body: await reports.feed(params.citySlug, query, actor) };
      },
    }),
    defineRoute({
      method: "get",
      path: "/reports/map",
      summary: "Map points inside a bounding box",
      description: `bbox is "minLng,minLat,maxLng,maxLat" (span at most 1.5° × 1.5°). At most 2000 points, newest first; \`truncated\` tells the client to zoom in.`,
      tags: TAGS,
      auth: "public",
      request: { query: mapQuerySchema },
      responses: { 200: { description: "Points", schema: mapResponse }, ...problems(400, 404) },
      handler: async ({ query, res }) => {
        res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
        return { body: { data: await reports.map(query) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/reports/similar",
      summary: "Similar open or recently resolved reports nearby (duplicate prevention in the wizard)",
      description:
        "Same city and category family, within 250 m, open or resolved in the last 30 days. Ranked by proximity, text " +
        "similarity and same category; at most 5.",
      tags: TAGS,
      auth: "user",
      request: { query: similarReportsQuerySchema },
      responses: { 200: { description: "Up to 5 matches", schema: envelope(z.array(similarReportSchema)) }, ...problems(400, 401, 404) },
      handler: async ({ query, actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await reports.similar(actor, query) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/reports/ref/{number}",
      summary: "Report detail by public number",
      tags: TAGS,
      auth: "public",
      request: { params: reportNumberParams },
      responses: { 200: { description: "Report", schema: detailResponse }, ...problems(400, 404) },
      handler: async ({ params, actor, res }) => {
        cacheHeaders(res, actor);
        return { body: { data: await reports.detailByNumber(params.number, actor) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/reports",
      summary: "Create a report (idempotent by clientSubmissionId: a retry answers 200 with the existing report)",
      description:
        "The location must lie inside the city (422 LOCATION_OUT_OF_COVERAGE, with meta.suggestedCity when another city covers it). " +
        "imageIds are PENDING evidence uploads of the caller (422 PENDING_IMAGE_INVALID otherwise).",
      tags: TAGS,
      auth: "verified",
      request: { body: createReportBodySchema },
      responses: {
        201: { description: "Created", schema: detailResponse },
        200: { description: "Already created with this clientSubmissionId", schema: detailResponse },
        ...problems(400, 401, 403, 409, 422, 429),
      },
      handler: async (ctx) => {
        const { created, report } = await reports.create(ctx.actor!, ctx.body, meta(ctx));
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return {
          status: created ? 201 : 200,
          ...(created ? { headers: { Location: `/api/v1/reports/${report.id}` } } : {}),
          body: { data: report },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/reports/{reportId}",
      summary: "Report detail (HIDDEN/DELETED: only the author, staff of the city and moderators)",
      tags: TAGS,
      auth: "public",
      request: { params: reportIdParams },
      responses: { 200: { description: "Report", schema: detailResponse }, ...problems(400, 404) },
      handler: async ({ params, actor, res }) => {
        cacheHeaders(res, actor);
        return { body: { data: await reports.detailById(params.reportId, actor) } };
      },
    }),
    defineRoute({
      method: "patch",
      path: "/reports/{reportId}",
      summary: "Edit own report (only while SUBMITTED)",
      tags: TAGS,
      auth: "user",
      request: { params: reportIdParams, body: updateReportBodySchema },
      responses: { 200: { description: "Updated report", schema: detailResponse }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => {
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await reports.update(ctx.actor!, ctx.params.reportId, ctx.body, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/reports/{reportId}",
      summary: "Delete own report (soft delete, only while SUBMITTED)",
      tags: TAGS,
      auth: "user",
      request: { params: reportIdParams },
      responses: { 204: { description: "Deleted" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        await reports.remove(ctx.actor!, ctx.params.reportId, meta(ctx));
      },
    }),
    defineRoute({
      method: "post",
      path: "/reports/{reportId}/images",
      summary: "Attach PENDING photos to own report (non-terminal status, at most 6 photos)",
      tags: TAGS,
      auth: "user",
      request: { params: reportIdParams, body: attachImagesBodySchema },
      responses: { 200: { description: "Updated report", schema: detailResponse }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => {
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await reports.attachImages(ctx.actor!, ctx.params.reportId, ctx.body.imageIds, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/reports/{reportId}/images/{imageId}",
      summary: "Remove a photo from own report (only while SUBMITTED)",
      tags: TAGS,
      auth: "user",
      request: { params: z.object({ reportId: z.uuid(), imageId: z.uuid() }) },
      responses: { 204: { description: "Removed" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        await reports.removeImage(ctx.actor!, ctx.params.reportId, ctx.params.imageId, meta(ctx));
      },
    }),
    defineRoute({
      method: "get",
      path: "/users/me/reports",
      summary: "Own reports, newest first (including HIDDEN with the moderation reason; author-deleted ones are gone)",
      tags: ["Users", ...TAGS],
      auth: "user",
      request: { query: myReportsQuerySchema },
      responses: { 200: { description: "One page of own reports", schema: myReportsResponse }, ...problems(400, 401) },
      handler: async ({ query, actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { body: await reports.mine(actor!, query) };
      },
    }),
  ];
}
