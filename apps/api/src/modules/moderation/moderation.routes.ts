import { createFlagBodySchema, flagQueueItemSchema, flagQueueQuerySchema, moderationActionBodySchema, moderationSummarySchema, pageMetaSchema, resolveFlagBodySchema } from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createModerationService } from "./moderation.service.ts";

const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });

export function moderationRoutes(deps: AppDeps) {
  const svc = createModerationService(deps);
  return [
    defineRoute({
      method: "post",
      path: "/moderation/flags",
      summary: "Flag a report, comment, photo or user (one open flag per target per user)",
      tags: ["Moderation"],
      auth: "user",
      request: { body: createFlagBodySchema },
      responses: { 201: { description: "Flagged", schema: envelope(z.strictObject({ id: z.uuid() })) }, ...problems(400, 401, 403, 404, 409, 422, 429) },
      handler: async ({ body, actor }) => ({ status: 201, body: { data: await svc.createFlag(actor!, body) } }),
    }),
    defineRoute({
      method: "get",
      path: "/moderation/flags",
      summary: "Moderation queue (privacy first, then oldest)",
      tags: ["Moderation"],
      auth: "moderator",
      request: { query: flagQueueQuerySchema },
      responses: { 200: { description: "Queue", schema: z.strictObject({ data: z.array(flagQueueItemSchema), meta: pageMetaSchema }) }, ...problems(400, 401, 403) },
      handler: async ({ query }) => ({ body: await svc.queue(query) }),
    }),
    defineRoute({
      method: "post",
      path: "/moderation/flags/{flagId}/resolve",
      summary: "Close the open flags on a target with an outcome and a note",
      tags: ["Moderation"],
      auth: "moderator",
      request: { params: z.object({ flagId: z.uuid() }), body: resolveFlagBodySchema },
      responses: { 200: { description: "Closed", schema: envelope(z.strictObject({ closed: z.int().min(0) })) }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => ({ body: { data: await svc.resolve(ctx.actor!, ctx.params.flagId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "post",
      path: "/moderation/actions",
      summary: "Hide or restore a report, comment or photo (with a reason; author notified on hide)",
      tags: ["Moderation"],
      auth: "moderator",
      request: { body: moderationActionBodySchema },
      responses: { 204: { description: "Done" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        await svc.act(ctx.actor!, ctx.body, meta(ctx));
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "get",
      path: "/moderation/summary",
      summary: "Open flags by reason",
      tags: ["Moderation"],
      auth: "moderator",
      responses: { 200: { description: "Summary", schema: envelope(moderationSummarySchema) }, ...problems(401, 403) },
      handler: async () => ({ body: { data: await svc.summary() } }),
    }),
  ];
}
