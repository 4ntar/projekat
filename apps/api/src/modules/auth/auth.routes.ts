import {
  completeGoogleSignupBodySchema,
  firstPasswordBodySchema,
  forgotPasswordBodySchema,
  googleSignupInfoSchema,
  loginBodySchema,
  registerBodySchema,
  resendVerificationBodySchema,
  resetPasswordBodySchema,
  sessionResponseSchema,
  tokenBodySchema,
} from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import { notFound } from "../../core/errors/app-error.ts";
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
        const data = actor ? await auth.sessionPayload(actor.userId, res.locals.csrfToken) : { user: null, memberships: [], workerMemberships: [], leadershipMemberships: [] };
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
    // ── Google sign-in (docs/SECURITY.md §3.7). The two GETs are browser navigations that end in redirects.
    defineRoute({
      method: "get",
      path: "/auth/google/start",
      summary: "Start Google sign-in: sets the handshake cookie and redirects to Google (404 when not configured)",
      tags: TAGS,
      auth: "public",
      request: { query: z.strictObject({ next: z.string().max(300).optional() }) },
      responses: { 302: { description: "Redirect to Google" }, ...problems(404) },
      handler: async ({ res, query }) => {
        if (!deps.config.googleEnabled) throw notFound("Prijava preko Google-a nije uključena.");
        res.setHeader("Cache-Control", "no-store");
        res.redirect(302, auth.googleStart(res, query.next));
      },
    }),
    defineRoute({
      method: "get",
      path: "/auth/google/callback",
      summary: "Google's redirect back: signs in, links by verified e-mail, or opens the nickname step",
      tags: TAGS,
      auth: "public",
      // Not strict: Google adds parameters of its own (scope, authuser, prompt…); only these three are read.
      request: { query: z.object({ code: z.string().max(2048).optional(), state: z.string().max(200).optional(), error: z.string().max(200).optional() }) },
      responses: { 302: { description: "Redirect into the app (home, the nickname step, or the sign-in page with a reason)" } },
      handler: async ({ req, res, query }) => {
        res.setHeader("Cache-Control", "no-store");
        const path = deps.config.googleEnabled ? await auth.googleCallback(req, res, query) : "/prijavi-se?greska=google";
        res.redirect(302, `${deps.config.APP_ORIGIN}${path}`);
      },
    }),
    defineRoute({
      method: "get",
      path: "/auth/google/signup",
      summary: "The pending Google sign-up for the nickname step (e-mail and a suggested nickname)",
      tags: TAGS,
      auth: "public",
      responses: { 200: { description: "Pending sign-up", schema: googleSignupInfoSchema }, ...problems(404) },
      handler: async ({ req, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        const info = await auth.googleSignupInfo(req);
        if (!info) throw notFound("Prijava preko Google-a je istekla. Pokušaj ponovo.");
        return { body: { data: info } };
      },
    }),
    defineRoute({
      method: "post",
      path: "/auth/google/signup",
      summary: "Finish a Google sign-up with the chosen nickname, city and accepted terms; signs in",
      tags: TAGS,
      auth: "public",
      middlewares: [registerLimit],
      request: { body: completeGoogleSignupBodySchema },
      responses: { 201: { description: "Account created and signed in", schema: sessionResponseSchema }, ...problems(400, 404, 429) },
      handler: async ({ req, res, body }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { status: 201, body: { data: await auth.googleCompleteSignup(req, res, body) } };
      },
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
    defineRoute({
      method: "post",
      path: "/auth/first-password",
      summary: "First sign-in of an account an institution made: choose own password and accept the terms (ADR 030)",
      description:
        "The only route besides the session and sign-out that answers an account with `mustChangePassword`. Other sessions of the account end. 409 once the account has its own password; 403 `TEMPORARY_PASSWORD_EXPIRED` after the temporary password's 7 days.",
      tags: TAGS,
      auth: "user",
      beforeFirstPassword: true,
      request: { body: firstPasswordBodySchema },
      responses: { 200: { description: "Own password set; the account works normally", schema: sessionResponseSchema }, ...problems(400, 401, 403, 409) },
      handler: async ({ req, res, actor, body }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await auth.firstPassword(req, res, actor!, body) } };
      },
    }),
  ];
}
