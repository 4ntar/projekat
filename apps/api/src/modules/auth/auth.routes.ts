import {
  forgotPasswordBodySchema,
  loginBodySchema,
  registerBodySchema,
  resendVerificationBodySchema,
  resetPasswordBodySchema,
  sessionResponseSchema,
  tokenBodySchema,
} from "@mojgrad/shared";
import type { AppDeps } from "../../app.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { problems, statusOnly } from "../../core/http/responses.ts";
import { createAuthService } from "./auth.service.ts";

const TAGS = ["Auth"];

export function authRoutes(deps: AppDeps) {
  const auth = createAuthService(deps);
  const registerLimit = deps.rateLimits.middleware("register", (req) => req.ip);

  return [
    defineRoute({
      method: "get",
      path: "/auth/session",
      summary: "Current session (guest when not signed in) with the CSRF token",
      tags: TAGS,
      auth: "public",
      responses: { 200: { description: "Session", schema: sessionResponseSchema } },
      handler: async ({ res, actor }) => {
        res.setHeader("Cache-Control", "private, no-store");
        const data = actor ? await auth.sessionPayload(actor.userId, res.locals.csrfToken) : { user: null, memberships: [] };
        return { body: { data } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/auth/register",
      summary: "Register (202 'verification_sent' when e-mail is configured, 201 + session otherwise)",
      tags: TAGS,
      auth: "public",
      middlewares: [registerLimit],
      request: { body: registerBodySchema },
      responses: {
        201: { description: "Registered and signed in (no mail driver)", schema: sessionResponseSchema },
        202: { description: "Verification e-mail sent", schema: statusOnly("verification_sent") },
        ...problems(400, 403, 409, 429),
      },
      handler: async ({ req, res, body }) => {
        const result = await auth.register(req, res, body);
        if (result.status === 202) return { status: 202, body: { data: { status: "verification_sent" } } };
        return { status: 201, body: { data: result.payload } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/auth/login",
      summary: "Sign in",
      tags: TAGS,
      auth: "public",
      request: { body: loginBodySchema },
      responses: { 200: { description: "Signed in", schema: sessionResponseSchema }, ...problems(400, 401, 403, 429) },
      handler: async ({ req, res, body }) => ({ body: { data: await auth.login(req, res, body) } }),
    }),
    defineRoute({
      method: "post",
      path: "/auth/logout",
      summary: "Sign out (revokes the current session; a no-op without one)",
      tags: TAGS,
      // Not "user": signing out must also work for suspended accounts. A presented session still needs the CSRF token.
      auth: "public",
      responses: { 204: { description: "Signed out" }, ...problems(403) },
      handler: async ({ res }) => {
        await auth.logout(res);
      },
    }),
    defineRoute({
      method: "post",
      path: "/auth/verify-email",
      summary: "Confirm the e-mail address with the emailed token (signs in)",
      tags: TAGS,
      auth: "public",
      request: { body: tokenBodySchema },
      responses: { 200: { description: "Verified and signed in", schema: sessionResponseSchema }, ...problems(400, 403) },
      handler: async ({ req, res, body }) => ({ body: { data: await auth.verifyEmail(req, res, body.token) } }),
    }),
    defineRoute({
      method: "post",
      path: "/auth/verify-email/resend",
      summary: "Resend the verification e-mail (always 202)",
      tags: TAGS,
      auth: "public",
      request: { body: resendVerificationBodySchema },
      responses: { 202: { description: "Accepted", schema: statusOnly("accepted") }, ...problems(400, 403, 429) },
      handler: async ({ req, res, body }) => {
        await auth.resendVerification(req, res, body.email);
        return { status: 202, body: { data: { status: "accepted" } } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/auth/forgot-password",
      summary: "Request a password reset link (always 202)",
      tags: TAGS,
      auth: "public",
      request: { body: forgotPasswordBodySchema },
      responses: { 202: { description: "Accepted", schema: statusOnly("accepted") }, ...problems(400, 403, 429) },
      handler: async ({ req, body }) => {
        await auth.forgotPassword(req, body.email);
        return { status: 202, body: { data: { status: "accepted" } } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/auth/reset-password",
      summary: "Set a new password with the emailed token (revokes all sessions, signs in)",
      tags: TAGS,
      auth: "public",
      request: { body: resetPasswordBodySchema },
      responses: { 200: { description: "Password changed", schema: sessionResponseSchema }, ...problems(400, 403) },
      handler: async ({ req, res, body }) => ({ body: { data: await auth.resetPassword(req, res, body.token, body.newPassword) } }),
    }),
  ];
}
