// Field workers and their tasks (Phase 14.4, docs/API_DESIGN.md §5.20, ARCHITECTURE ADR 026). Every route
// loads the institution, report or task first and checks workPolicy (core/auth/policies.ts) in the service.
import {
  approveWorkTaskBodySchema,
  cancelWorkTaskBodySchema,
  createWorkTaskBodySchema,
  institutionWorkersSchema,
  myWorkTaskSchema,
  myWorkTasksSchema,
  reportWorkTasksSchema,
  returnWorkTaskBodySchema,
  submitWorkTaskBodySchema,
  workerAccountBodySchema,
  workerAccountCredentialsSchema,
  workerInvitationAcceptedSchema,
  workerInvitationBodySchema,
  workerInvitationPreviewSchema,
  workerInvitationSchema,
  workerInvitationTokenBodySchema,
  workspaceTasksQuerySchema,
  workTaskSchema,
} from "@mojgrad/shared";
import type { Response } from "express";
import { z } from "zod";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { defineRoute, type HandlerContext } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";
import { createWorkService } from "./work.service.ts";

const TAGS = ["Field work"];
const slugParams = z.object({ slug: z.string().min(1).max(120) });
const taskParams = z.object({ taskId: z.uuid() });
const meta = (ctx: Pick<HandlerContext<unknown, unknown, unknown>, "req" | "requestId">) => ({ requestId: ctx.requestId, ip: ctx.req.ip });
/** Names, e-mails and tasks are personal: never stored by a shared cache. */
const privateResponse = (res: Response) => res.setHeader("Cache-Control", "private, no-store");

export function workRoutes(deps: ResolvedAppDeps) {
  const svc = createWorkService(deps);
  return [
    // ── Workers and invitations (an institution's staff; admins manage) ─────────────────────────
    defineRoute({
      method: "get",
      path: "/institutions/{slug}/workers",
      summary: "The institution's field workers, and its open invitations for admins",
      tags: TAGS,
      auth: "staff",
      request: { params: slugParams },
      responses: { 200: { description: "Workers", schema: envelope(institutionWorkersSchema) }, ...problems(401, 403, 404) },
      handler: async ({ actor, params, res }) => {
        privateResponse(res);
        return { body: { data: await svc.listWorkers(actor!, params.slug) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/institutions/{slug}/worker-invitations",
      summary: "Invite a field worker by e-mail (institution admin; replaces an open invitation to the same address)",
      tags: TAGS,
      auth: "staff",
      middlewares: [deps.rateLimits.middleware("workerInvite", (req) => req.res?.locals.actor?.userId)],
      request: { params: slugParams, body: workerInvitationBodySchema },
      responses: { 201: { description: "Invitation sent", schema: envelope(workerInvitationSchema) }, ...problems(400, 401, 403, 404, 409, 429, 503) },
      handler: async (ctx) => {
        privateResponse(ctx.res);
        return { status: 201, body: { data: await svc.invite(ctx.actor!, ctx.params.slug, ctx.body, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/institutions/{slug}/worker-accounts",
      summary: "Make a field worker's account with a temporary password (institution admin, ADR 030)",
      description:
        "The temporary password is in this response only (`Cache-Control: no-store`) and works for 7 days, until the worker chooses their own at the first sign-in. 409 `EMAIL_TAKEN` when the address already has an account: invite it instead. An open invitation to the same address is withdrawn.",
      tags: TAGS,
      auth: "staff",
      middlewares: [deps.rateLimits.middleware("workerInvite", (req) => req.res?.locals.actor?.userId)],
      request: { params: slugParams, body: workerAccountBodySchema },
      responses: { 201: { description: "Account made", schema: envelope(workerAccountCredentialsSchema) }, ...problems(400, 401, 403, 404, 409, 429) },
      handler: async (ctx) => {
        privateResponse(ctx.res);
        return { status: 201, body: { data: await svc.createAccount(ctx.actor!, ctx.params.slug, ctx.body, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/institutions/{slug}/workers/{membershipId}/temporary-password",
      summary: "A new temporary password for a made account that awaits its first sign-in (institution admin, ADR 030)",
      description:
        "Only for an account this institution made (404 otherwise), and only until the worker has chosen their own password (409 after). The old temporary password and the account's sessions end.",
      tags: TAGS,
      auth: "staff",
      middlewares: [deps.rateLimits.middleware("workerInvite", (req) => req.res?.locals.actor?.userId)],
      request: { params: slugParams.extend({ membershipId: z.uuid() }) },
      responses: { 200: { description: "New temporary password", schema: envelope(workerAccountCredentialsSchema) }, ...problems(401, 403, 404, 409, 429) },
      handler: async (ctx) => {
        privateResponse(ctx.res);
        return { body: { data: await svc.newTemporaryPassword(ctx.actor!, ctx.params.slug, ctx.params.membershipId, meta(ctx)) } };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/institutions/{slug}/worker-invitations/{invitationId}",
      summary: "Withdraw an open invitation (institution admin)",
      tags: TAGS,
      auth: "staff",
      request: { params: slugParams.extend({ invitationId: z.uuid() }) },
      responses: { 204: { description: "Withdrawn" }, ...problems(401, 403, 404) },
      handler: async (ctx) => {
        await svc.revokeInvitation(ctx.actor!, ctx.params.slug, ctx.params.invitationId, meta(ctx));
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/institutions/{slug}/workers/{membershipId}",
      summary: "Remove a field worker (institution admin); their active tasks are cancelled and go back to the officers",
      description: "A made account that has never been used (ADR 030) is deleted with its membership.",
      tags: TAGS,
      auth: "staff",
      request: { params: slugParams.extend({ membershipId: z.uuid() }) },
      responses: { 204: { description: "Removed" }, ...problems(401, 403, 404) },
      handler: async (ctx) => {
        await svc.revokeWorker(ctx.actor!, ctx.params.slug, ctx.params.membershipId, meta(ctx));
        return { status: 204 };
      },
    }),

    // ── Accepting an invitation (the invitee) ──────────────────────────────────────────────────
    defineRoute({
      method: "post",
      path: "/worker-invitations/preview",
      summary: "What an invitation link is for (the token travels in the body, never in a URL the API logs)",
      tags: TAGS,
      auth: "public",
      middlewares: [deps.rateLimits.middleware("invitationToken", (req) => req.ip)],
      request: { body: workerInvitationTokenBodySchema },
      responses: { 200: { description: "The invitation", schema: envelope(workerInvitationPreviewSchema) }, ...problems(400, 429) },
      handler: async ({ body, res }) => {
        privateResponse(res);
        return { body: { data: await svc.previewInvitation(body.token) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/worker-invitations/accept",
      summary: "Accept an invitation with the signed-in, verified account of the invited e-mail address",
      tags: TAGS,
      auth: "verified",
      middlewares: [deps.rateLimits.middleware("invitationToken", (req) => req.ip)],
      request: { body: workerInvitationTokenBodySchema },
      responses: { 200: { description: "Joined as a field worker", schema: envelope(workerInvitationAcceptedSchema) }, ...problems(400, 401, 403, 409, 429) },
      handler: async (ctx) => ({ body: { data: await svc.acceptInvitation(ctx.actor!, ctx.body.token, meta(ctx)) } }),
    }),

    // ── Tasks (officers of the report's institution) ───────────────────────────────────────────
    defineRoute({
      method: "get",
      path: "/reports/{reportId}/work-tasks",
      summary: "The report's field tasks of the caller's institutions, and whom a new one can go to",
      tags: TAGS,
      auth: "staff",
      request: { params: z.object({ reportId: z.uuid() }) },
      responses: { 200: { description: "Tasks", schema: envelope(reportWorkTasksSchema) }, ...problems(401, 403, 404) },
      handler: async ({ actor, params, res }) => {
        privateResponse(res);
        return { body: { data: await svc.reportTasks(actor!, params.reportId) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/reports/{reportId}/work-tasks",
      summary: "Give a field task to a worker of the report's assigned institution (optionally moving the report to IN_PROGRESS)",
      tags: TAGS,
      auth: "staff",
      request: { params: z.object({ reportId: z.uuid() }), body: createWorkTaskBodySchema },
      responses: { 201: { description: "Task created", schema: envelope(workTaskSchema) }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => ({ status: 201, body: { data: await svc.createTask(ctx.actor!, ctx.params.reportId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "get",
      path: "/workspace/work-tasks",
      summary: "Field tasks of the caller's institutions: waiting for review first, then open work",
      tags: TAGS,
      auth: "staff",
      request: { query: workspaceTasksQuerySchema },
      responses: { 200: { description: "Tasks", schema: envelope(z.array(workTaskSchema)) }, ...problems(400, 401, 403, 404) },
      handler: async ({ actor, query, res }) => {
        privateResponse(res);
        return { body: { data: await svc.workspaceTasks(actor!, query) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/work-tasks/{taskId}/approve",
      summary: "Approve submitted work: resolves the report through the lifecycle (expectedStatus) with the worker's photos",
      tags: TAGS,
      auth: "staff",
      request: { params: taskParams, body: approveWorkTaskBodySchema },
      responses: { 200: { description: "Approved", schema: envelope(workTaskSchema) }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => ({ body: { data: await svc.approve(ctx.actor!, ctx.params.taskId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "post",
      path: "/work-tasks/{taskId}/return",
      summary: "Send submitted work back to the worker with a note",
      tags: TAGS,
      auth: "staff",
      request: { params: taskParams, body: returnWorkTaskBodySchema },
      responses: { 200: { description: "Returned", schema: envelope(workTaskSchema) }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => ({ body: { data: await svc.returnTask(ctx.actor!, ctx.params.taskId, ctx.body, meta(ctx)) } }),
    }),
    defineRoute({
      method: "post",
      path: "/work-tasks/{taskId}/cancel",
      summary: "Cancel an active task (its photos are released)",
      tags: TAGS,
      auth: "staff",
      request: { params: taskParams, body: cancelWorkTaskBodySchema },
      responses: { 200: { description: "Cancelled", schema: envelope(workTaskSchema) }, ...problems(400, 401, 403, 404, 409) },
      handler: async (ctx) => ({ body: { data: await svc.cancel(ctx.actor!, ctx.params.taskId, ctx.body, meta(ctx)) } }),
    }),

    // ── The worker's own tasks ─────────────────────────────────────────────────────────────────
    defineRoute({
      method: "get",
      path: "/users/me/work-tasks",
      summary: "My field tasks: active ones, and those approved or cancelled in the last 30 days",
      tags: TAGS,
      auth: "worker",
      responses: { 200: { description: "Tasks", schema: envelope(myWorkTasksSchema) }, ...problems(401, 403) },
      handler: async ({ actor, res }) => {
        privateResponse(res);
        return { body: { data: await svc.myTasks(actor!) } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/users/me/work-tasks/{taskId}",
      summary: "One of my field tasks",
      tags: TAGS,
      auth: "worker",
      request: { params: taskParams },
      responses: { 200: { description: "Task", schema: envelope(myWorkTaskSchema) }, ...problems(401, 403, 404) },
      handler: async ({ actor, params, res }) => {
        privateResponse(res);
        return { body: { data: await svc.myTask(actor!, params.taskId) } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/users/me/work-tasks/{taskId}/submit",
      summary: "Send the finished work: one to three of my RESOLUTION photos and an optional note",
      tags: TAGS,
      auth: "worker",
      request: { params: taskParams, body: submitWorkTaskBodySchema },
      responses: { 200: { description: "Submitted for review", schema: envelope(myWorkTaskSchema) }, ...problems(400, 401, 403, 404, 409, 422) },
      handler: async (ctx) => ({ body: { data: await svc.submit(ctx.actor!, ctx.params.taskId, ctx.body, meta(ctx)) } }),
    }),
  ];
}
