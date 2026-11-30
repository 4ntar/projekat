import { commentSchema, commentsQuerySchema, createCommentBodySchema, cursorMetaSchema, updateCommentBodySchema, voteBodySchema, voteResultSchema } from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createEngagementService } from "./engagement.service.ts";

const reportParams = z.object({ reportId: z.uuid() });
const commentParams = z.object({ commentId: z.uuid() });
const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });

export function engagementRoutes(deps: AppDeps) {
  const svc = createEngagementService(deps);
  const toggle = (path: "follow" | "save", on: boolean) =>
    defineRoute({
      method: on ? "put" : "delete",
      path: `/reports/{reportId}/${path}`,
      summary: on ? `${path === "follow" ? "Follow" : "Save"} a report` : `Stop ${path === "follow" ? "following" : "saving"} a report`,
      tags: ["Engagement"],
      auth: "user",
      request: { params: reportParams },
      responses: { 204: { description: "Done" }, ...problems(401, 404) },
      handler: async ({ params, actor }) => {
        await (path === "follow" ? svc.follow(actor!, params.reportId, on) : svc.save(actor!, params.reportId, on));
        return { status: 204 };
      },
    });

  return [
    defineRoute({
      method: "put",
      path: "/reports/{reportId}/vote",
      summary: "Support (1) or not a priority (-1)",
      tags: ["Engagement"],
      auth: "user",
      request: { params: reportParams, body: voteBodySchema },
      responses: { 200: { description: "Counters", schema: envelope(voteResultSchema) }, ...problems(400, 401, 403, 404, 409, 429) },
      handler: async ({ params, body, actor }) => ({ body: { data: await svc.vote(actor!, params.reportId, body.value) } }),
    }),
    defineRoute({
      method: "delete",
      path: "/reports/{reportId}/vote",
      summary: "Remove my vote",
      tags: ["Engagement"],
      auth: "user",
      request: { params: reportParams },
      responses: { 200: { description: "Counters", schema: envelope(voteResultSchema) }, ...problems(401, 403, 404, 409, 429) },
      handler: async ({ params, actor }) => ({ body: { data: await svc.vote(actor!, params.reportId, null) } }),
    }),
    toggle("follow", true),
    toggle("follow", false),
    toggle("save", true),
    toggle("save", false),
    defineRoute({
      method: "get",
      path: "/reports/{reportId}/comments",
      summary: "Comments, oldest first, with replies embedded",
      tags: ["Engagement"],
      auth: "public",
      request: { params: reportParams, query: commentsQuerySchema },
      responses: { 200: { description: "Comments", schema: z.strictObject({ data: z.array(commentSchema), meta: cursorMetaSchema }) }, ...problems(400, 404) },
      handler: async ({ params, query, actor }) => ({ body: await svc.listComments(actor ?? null, params.reportId, query) }),
    }),
    defineRoute({
      method: "post",
      path: "/reports/{reportId}/comments",
      summary: "Comment or reply; staff may post an official response",
      tags: ["Engagement"],
      auth: "user",
      request: { params: reportParams, body: createCommentBodySchema },
      responses: { 201: { description: "Created", schema: envelope(commentSchema) }, ...problems(400, 401, 403, 404, 422, 429) },
      handler: async (ctx) => ({ status: 201, body: { data: await svc.createComment(ctx.actor!, ctx.params.reportId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "patch",
      path: "/comments/{commentId}",
      summary: "Edit my comment",
      tags: ["Engagement"],
      auth: "user",
      request: { params: commentParams, body: updateCommentBodySchema },
      responses: { 200: { description: "Updated", schema: envelope(commentSchema) }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => ({ body: { data: await svc.updateComment(ctx.actor!, ctx.params.commentId, ctx.body.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "delete",
      path: "/comments/{commentId}",
      summary: "Delete my comment (moderators: any)",
      tags: ["Engagement"],
      auth: "user",
      request: { params: commentParams },
      responses: { 204: { description: "Deleted" }, ...problems(401, 403, 404) },
      handler: async ({ params, actor }) => {
        await svc.deleteComment(actor!, params.commentId);
        return { status: 204 };
      },
    }),
  ];
}
