// The signed-in user's notifications. Every query is scoped to the actor, so another user's
// notification id simply does not exist (404), never 403.
import { cursorMetaSchema, notificationSchema, notificationsQuerySchema, type NotificationType } from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { badRequest, notFound } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";

const encodeCursor = (createdAt: Date, id: string) => Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
function decodeCursor(raw: string): { createdAt: Date; id: string } {
  const [iso, id] = Buffer.from(raw, "base64url").toString("utf8").split("|");
  const createdAt = new Date(iso ?? "");
  if (!id || Number.isNaN(createdAt.getTime())) throw badRequest("VALIDATION_FAILED", "Neispravan kursor.");
  return { createdAt, id };
}

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

/** Where tapping the notification leads (relative app URL). */
function hrefFor(type: NotificationType, reportNumber: number | null, data: Record<string, string | number | null>): string {
  // Field tasks (Phase 14.4): the worker opens the task, staff open the report's task in the workspace.
  const taskId = typeof data.taskId === "string" && UUID_PATTERN.test(data.taskId) ? data.taskId : null;
  if (taskId) return data.audience === "staff" ? (reportNumber ? `/radni-prostor/radnici?prijava=${reportNumber}` : "/radni-prostor/radnici") : `/zadaci/${taskId}`;
  const initiativeId = typeof data.initiativeId === "string" && /^[0-9a-f-]{36}$/i.test(data.initiativeId) ? data.initiativeId : null;
  if (initiativeId) return type === "INITIATIVE_UPDATED" && data.kind === "update" ? `/inicijative/${initiativeId}#novosti` : `/inicijative/${initiativeId}`;
  if (!reportNumber) return "/aktivnosti";
  if (type === "REPORT_OFFICIAL_RESPONSE" || type === "COMMENT_REPLY") return `/prijave/${reportNumber}#komentari`;
  return `/prijave/${reportNumber}#tok`;
}

const toData = (v: unknown): Record<string, string | number | null> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string | number | null> = {};
  for (const [k, val] of Object.entries(v)) if (typeof val === "string" || typeof val === "number" || val === null) out[k] = val;
  return out;
};

export function notificationsRoutes(deps: AppDeps) {
  const { db, clock } = deps;
  return [
    defineRoute({
      method: "get",
      path: "/notifications",
      summary: "My notifications, newest first",
      tags: ["Notifications"],
      auth: "user",
      request: { query: notificationsQuerySchema },
      responses: { 200: { description: "Notifications", schema: z.strictObject({ data: z.array(notificationSchema), meta: cursorMetaSchema }) }, ...problems(400, 401) },
      handler: async ({ query, res }) => {
        const userId = res.locals.actor!.userId;
        const after = query.cursor ? decodeCursor(query.cursor) : null;
        const rows = await db.notification.findMany({
          where: {
            userId,
            ...(query.unreadOnly ? { readAt: null } : {}),
            ...(after ? { OR: [{ createdAt: { lt: after.createdAt } }, { createdAt: after.createdAt, id: { lt: after.id } }] } : {}),
          },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: query.limit + 1,
          select: {
            id: true,
            type: true,
            createdAt: true,
            readAt: true,
            data: true,
            report: { select: { id: true, number: true, title: true } },
            actorInstitution: { select: { name: true } },
          },
        });
        const page = rows.slice(0, query.limit);
        const last = page.at(-1);
        return {
          body: {
            data: page.map((n) => {
              const data = { ...toData(n.data), ...(n.actorInstitution ? { institutionName: n.actorInstitution.name } : {}) };
              return {
                id: n.id,
                type: n.type,
                createdAt: n.createdAt.toISOString(),
                readAt: n.readAt?.toISOString() ?? null,
                report: n.report,
                data,
                href: hrefFor(n.type, n.report?.number ?? null, data),
              };
            }),
            meta: { nextCursor: rows.length > query.limit && last ? encodeCursor(last.createdAt, last.id) : null, hasMore: rows.length > query.limit },
          },
        };
      },
    }),
    defineRoute({
      method: "get",
      path: "/notifications/unread-count",
      summary: "Number of unread notifications",
      tags: ["Notifications"],
      auth: "user",
      responses: { 200: { description: "Count", schema: envelope(z.strictObject({ count: z.int().min(0) })) }, ...problems(401) },
      handler: async ({ res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        const count = await db.notification.count({ where: { userId: res.locals.actor!.userId, readAt: null } });
        return { body: { data: { count } } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/notifications/{notificationId}/read",
      summary: "Mark one notification as read",
      tags: ["Notifications"],
      auth: "user",
      request: { params: z.object({ notificationId: z.uuid() }) },
      responses: { 204: { description: "Marked" }, ...problems(401, 404) },
      handler: async ({ params, res }) => {
        const { count } = await db.notification.updateMany({
          where: { id: params.notificationId, userId: res.locals.actor!.userId },
          data: { readAt: clock.now() },
        });
        if (!count) throw notFound("Obavijest nije pronađena.");
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "post",
      path: "/notifications/read-all",
      summary: "Mark all my notifications as read",
      tags: ["Notifications"],
      auth: "user",
      responses: { 204: { description: "Marked" }, ...problems(401) },
      handler: async ({ res }) => {
        await db.notification.updateMany({ where: { userId: res.locals.actor!.userId, readAt: null }, data: { readAt: clock.now() } });
        return { status: 204 };
      },
    }),
  ];
}
