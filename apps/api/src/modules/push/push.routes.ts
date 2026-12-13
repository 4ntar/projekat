// Web Push (Phase 14.6, docs/API_DESIGN.md §5.21, ADR 028): the person's own push settings, devices and a
// test message. Everything here acts on the signed-in person's own rows; nothing names another user.
import {
  pushConfigSchema,
  pushEndpointBodySchema,
  pushPreferencesSchema,
  pushSettingsQuerySchema,
  pushSettingsSchema,
  pushSubscriptionBodySchema,
  pushTestResultSchema,
} from "@mojgrad/shared";
import type { ResolvedAppDeps } from "../../app-deps.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems } from "../../core/http/responses.ts";

const TAGS = ["Push"];

export function pushRoutes(deps: ResolvedAppDeps) {
  const { push, rateLimits } = deps;
  return [
    defineRoute({
      method: "get",
      path: "/push/config",
      summary: "Whether Web Push is on, and the VAPID public key for PushManager.subscribe",
      tags: TAGS,
      auth: "user",
      responses: { 200: { description: "Config", schema: envelope(pushConfigSchema) }, ...problems(401) },
      handler: async () => ({ body: { data: { enabled: push.enabled, publicKey: push.publicKey } } }),
    }),
    defineRoute({
      method: "get",
      path: "/push/settings",
      summary: "My push kinds, how many devices receive pushes, and whether this one does",
      description: "`endpointHash` is the SHA-256 (hex) of this browser's endpoint, so the endpoint itself never travels in a URL.",
      tags: TAGS,
      auth: "user",
      request: { query: pushSettingsQuerySchema },
      responses: { 200: { description: "Settings", schema: envelope(pushSettingsSchema) }, ...problems(400, 401) },
      handler: async ({ actor, query, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await push.settings(actor!.userId, query.endpointHash) } };
      },
    }),
    defineRoute({
      method: "put",
      path: "/push/preferences",
      summary: "Choose which kinds of push I get (on all my devices)",
      tags: TAGS,
      auth: "user",
      request: { body: pushPreferencesSchema },
      responses: { 200: { description: "Saved", schema: envelope(pushSettingsSchema) }, ...problems(400, 401) },
      handler: async ({ actor, body }) => ({ body: { data: await push.savePreferences(actor!.userId, body) } }),
    }),
    defineRoute({
      method: "post",
      path: "/push/subscriptions",
      summary: "Receive pushes on this browser (its PushSubscription)",
      description:
        "Only endpoints of the known push services (Google, Mozilla, Apple, Microsoft) over https; the browser's keys must be a P-256 point and a 16-octet secret. A browser belongs to the last person who subscribed with it. 30 an hour per person.",
      tags: TAGS,
      auth: "user",
      request: { body: pushSubscriptionBodySchema },
      responses: { 201: { description: "Subscribed", schema: envelope(pushSettingsSchema) }, ...problems(400, 401, 404, 422, 429) },
      handler: async ({ actor, body, req }) => {
        await rateLimits.consume("pushSubscribe", actor!.userId);
        return { status: 201, body: { data: await push.subscribe(actor!, body, req.get("user-agent")) } };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/push/subscriptions",
      summary: "Stop pushes on this browser",
      tags: TAGS,
      auth: "user",
      request: { body: pushEndpointBodySchema },
      responses: { 204: { description: "Removed (or never there)" }, ...problems(400, 401) },
      handler: async ({ actor, body }) => {
        await push.unsubscribe(actor!.userId, body.endpoint);
        return { status: 204 };
      },
    }),
    defineRoute({
      method: "post",
      path: "/push/test",
      summary: "Send a test push to this browser",
      description: "`gone` means the push service no longer knows the browser; its subscription is removed. 10 an hour per person.",
      tags: TAGS,
      auth: "user",
      request: { body: pushEndpointBodySchema },
      responses: { 200: { description: "Outcome", schema: envelope(pushTestResultSchema) }, ...problems(400, 401, 404, 429) },
      handler: async ({ actor, body }) => {
        await rateLimits.consume("pushTest", actor!.userId);
        return { body: { data: { result: await push.sendTest(actor!.userId, body.endpoint) } } };
      },
    }),
  ];
}
