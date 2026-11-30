import { assignmentBodySchema, changeStatusBodySchema, reportDetailSchema, resolutionFeedbackBodySchema, reviewFeedbackBodySchema, triageBodySchema } from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createLifecycleService } from "./lifecycle.service.ts";

const reportParams = z.object({ reportId: z.uuid() });
const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });

export function lifecycleRoutes(deps: AppDeps) {
  const svc = createLifecycleService(deps);
  return [
    defineRoute({
      method: "patch",
      path: "/reports/{reportId}/status",
      summary: "Change the status (staff of the report's city)",
      tags: ["Lifecycle"],
      auth: "staff",
      request: { params: reportParams, body: changeStatusBodySchema },
      responses: { 200: { description: "Updated report", schema: envelope(reportDetailSchema) }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => ({ body: { data: await svc.changeStatus(ctx.actor!, ctx.params.reportId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "patch",
      path: "/reports/{reportId}/triage",
      summary: "Assess severity, reclassify, set area or expected date (audited)",
      tags: ["Lifecycle"],
      auth: "staff",
      request: { params: reportParams, body: triageBodySchema },
      responses: { 200: { description: "Updated report", schema: envelope(reportDetailSchema) }, ...problems(400, 401, 403, 404, 422) },
      handler: async (ctx) => ({ body: { data: await svc.triage(ctx.actor!, ctx.params.reportId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "put",
      path: "/reports/{reportId}/assignment",
      summary: "Assign to an institution (and department) of the report's city",
      tags: ["Lifecycle"],
      auth: "staff",
      request: { params: reportParams, body: assignmentBodySchema },
      responses: { 200: { description: "Updated report", schema: envelope(reportDetailSchema) }, ...problems(400, 401, 403, 404, 422) },
      handler: async (ctx) => ({ body: { data: await svc.assign(ctx.actor!, ctx.params.reportId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "delete",
      path: "/reports/{reportId}/assignment",
      summary: "Remove the current assignment",
      tags: ["Lifecycle"],
      auth: "staff",
      request: { params: reportParams },
      responses: { 204: { description: "Unassigned" }, ...problems(401, 403, 404, 409) },
      handler: async (ctx) => {
        await svc.unassign(ctx.actor!, ctx.params.reportId, meta(ctx));
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "post",
      path: "/reports/{reportId}/resolution-feedback",
      summary: "Citizen confirms the fix or says it is not resolved",
      tags: ["Lifecycle"],
      auth: "user",
      request: { params: reportParams, body: resolutionFeedbackBodySchema },
      responses: { 204: { description: "Recorded" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        await svc.giveFeedback(ctx.actor!, ctx.params.reportId, ctx.body);
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "post",
      path: "/reports/{reportId}/resolution-feedback/{feedbackId}/review",
      summary: "Accept (reopens) or decline a 'not resolved' feedback",
      tags: ["Lifecycle"],
      auth: "staff",
      request: { params: z.object({ reportId: z.uuid(), feedbackId: z.uuid() }), body: reviewFeedbackBodySchema },
      responses: { 204: { description: "Reviewed" }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => {
        await svc.reviewFeedback(ctx.actor!, ctx.params.reportId, ctx.params.feedbackId, ctx.body, meta(ctx));
        return { status: 204 };
      },
    }),
  ];
}
