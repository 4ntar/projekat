import {
  createInitiativeBodySchema,
  createInitiativeUpdateBodySchema,
  cursorMetaSchema,
  endorseInitiativeBodySchema,
  initiativeCardSchema,
  initiativeDetailSchema,
  initiativeEngagementSchema,
  initiativeListQuerySchema,
  updateInitiativeBodySchema,
} from "@mojgrad/shared";
import type { Response } from "express";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createInitiativesService } from "./initiatives.service.ts";

const TAGS = ["Initiatives"];

const idParams = z.object({ initiativeId: z.uuid() });
const listResponse = z.strictObject({ data: z.array(initiativeCardSchema), meta: cursorMetaSchema }).meta({ id: "InitiativeListPage" });
const detailResponse = envelope(initiativeDetailSchema);
const engagementResponse = envelope(initiativeEngagementSchema);

/** Guests share a short public cache; anything personalised is never stored. */
function cacheHeaders(res: Response, actor: Actor | null): void {
  res.vary("Cookie");
  res.setHeader("Cache-Control", actor ? "private, no-store" : "public, max-age=60, stale-while-revalidate=300");
}

const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });

export function initiativesRoutes(deps: ResolvedAppDeps) {
  const initiatives = createInitiativesService(deps);

  return [
    defineRoute({
      method: "get",
      path: "/initiatives",
      summary: "Citizen initiatives of a city, newest first",
      description: "`status=active` (default) lists OPEN and SCHEDULED, `status=past` COMPLETED and CANCELLED. Hidden initiatives never appear.",
      tags: TAGS,
      auth: "public",
      request: { query: initiativeListQuerySchema },
      responses: { 200: { description: "One page of cards", schema: listResponse }, ...problems(400, 404) },
      handler: async ({ query, actor, res }) => {
        cacheHeaders(res, actor);
        return { body: await initiatives.list(query, actor) };
      },
    }),
    defineRoute({
      method: "post",
      path: "/initiatives",
      summary: "Start an initiative (verified e-mail; with a start time it is SCHEDULED, otherwise OPEN)",
      description: "imageIds are PENDING initiative photos of the caller from POST /initiatives/images (422 PENDING_IMAGE_INVALID otherwise).",
      tags: TAGS,
      auth: "verified",
      request: { body: createInitiativeBodySchema },
      responses: { 201: { description: "Created", schema: detailResponse }, ...problems(400, 401, 403, 422, 429) },
      handler: async (ctx) => {
        const data = await initiatives.create(ctx.actor!, ctx.body, meta(ctx));
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { status: 201, headers: { Location: `/api/v1/initiatives/${data.id}` }, body: { data } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/initiatives/{initiativeId}",
      summary: "Initiative detail (hidden: only the organiser, staff of the city and moderators)",
      description: "Participants are listed (display names only) for the organiser; everyone else sees the count.",
      tags: TAGS,
      auth: "public",
      request: { params: idParams },
      responses: { 200: { description: "Initiative", schema: detailResponse }, ...problems(400, 404) },
      handler: async ({ params, actor, res }) => {
        cacheHeaders(res, actor);
        return { body: { data: await initiatives.detail(params.initiativeId, actor) } };
      },
    }),
    defineRoute({
      method: "patch",
      path: "/initiatives/{initiativeId}",
      summary: "Organiser edit and status change (OPEN → SCHEDULED → COMPLETED, or CANCELLED)",
      description:
        "Only while OPEN or SCHEDULED (409 INITIATIVE_CLOSED). A status change, a new time or a new place notifies supporters and " +
        "participants once. `expectedStatus` guards against concurrent changes (409 INITIATIVE_STATUS_CONFLICT).",
      tags: TAGS,
      auth: "user",
      request: { params: idParams, body: updateInitiativeBodySchema },
      responses: { 200: { description: "Updated initiative", schema: detailResponse }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => {
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await initiatives.update(ctx.actor!, ctx.params.initiativeId, ctx.body, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/initiatives/{initiativeId}/updates",
      summary: "Organiser update (an important one notifies supporters and participants once)",
      tags: TAGS,
      auth: "user",
      request: { params: idParams, body: createInitiativeUpdateBodySchema },
      responses: { 201: { description: "Initiative with the new update", schema: detailResponse }, ...problems(400, 401, 403, 404, 409, 429) },
      handler: async (ctx) => {
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { status: 201, body: { data: await initiatives.postUpdate(ctx.actor!, ctx.params.initiativeId, ctx.body) } };
      },
    }),
    ...(["put", "delete"] as const).map((method) =>
      defineRoute({
        method,
        path: "/initiatives/{initiativeId}/support",
        summary: method === "put" ? "Support an initiative (idempotent)" : "Withdraw support (idempotent)",
        description: "Not for the organiser (403 CANNOT_SUPPORT_OWN_INITIATIVE); only while OPEN or SCHEDULED (409 INITIATIVE_CLOSED).",
        tags: TAGS,
        auth: "verified",
        request: { params: idParams },
        responses: { 200: { description: "Support state", schema: engagementResponse }, ...problems(400, 401, 403, 404, 409, 429) },
        handler: async ({ params, actor, res }) => {
          res.setHeader("Cache-Control", "private, no-store");
          return { body: { data: await initiatives.setSupport(actor!, params.initiativeId, method === "put") } };
        },
      }),
    ),
    ...(["put", "delete"] as const).map((method) =>
      defineRoute({
        method,
        path: "/initiatives/{initiativeId}/participation",
        summary: method === "put" ? "Sign up to take part (idempotent)" : "Cancel the sign-up (idempotent)",
        description: "Others see only the number of participants. Not for the organiser; only while OPEN or SCHEDULED.",
        tags: TAGS,
        auth: "verified",
        request: { params: idParams },
        responses: { 200: { description: "Participation state", schema: engagementResponse }, ...problems(400, 401, 403, 404, 409, 429) },
        handler: async ({ params, actor, res }) => {
          res.setHeader("Cache-Control", "private, no-store");
          return { body: { data: await initiatives.setParticipation(actor!, params.initiativeId, method === "put") } };
        },
      }),
    ),
    defineRoute({
      method: "put",
      path: "/initiatives/{initiativeId}/endorsement",
      summary: "Official endorsement by an institution of the initiative's city",
      description:
        "Staff endorse in the name of an institution they are a member of; a Super Admin may pick any institution of the city. " +
        "An endorsement given by one institution can be replaced only by that institution or a Super Admin (403 otherwise). " +
        "Not for CANCELLED or hidden initiatives (409). Notifies the organiser, supporters and participants once.",
      tags: TAGS,
      auth: "user",
      request: { params: idParams, body: endorseInitiativeBodySchema },
      responses: { 200: { description: "Endorsed initiative", schema: detailResponse }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => {
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await initiatives.endorse(ctx.actor!, ctx.params.initiativeId, ctx.body.institutionId, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/initiatives/{initiativeId}/endorsement",
      summary: "Withdraw the endorsement (the endorsing institution or a Super Admin)",
      tags: TAGS,
      auth: "user",
      request: { params: idParams },
      responses: { 200: { description: "Initiative without endorsement", schema: detailResponse }, ...problems(400, 401, 403, 404) },
      handler: async (ctx) => {
        ctx.res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await initiatives.removeEndorsement(ctx.actor!, ctx.params.initiativeId, meta(ctx)) } };
      },
    }),
  ];
}
