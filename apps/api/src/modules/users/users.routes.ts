import {
  changePasswordBodySchema,
  deleteAccountBodySchema,
  earnedRecognitions,
  meSchema,
  myRecognitionsSchema,
  publicProfileSchema,
  sessionInfoSchema,
  updateMeBodySchema,
} from "@mojgrad/shared";
import { z } from "zod";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { randomToken } from "../../core/auth/crypto.ts";
import { hashPassword, passwordPolicyError, verifyPassword } from "../../core/auth/password.ts";
import { clearSessionCookie, revokeAllSessions } from "../../core/auth/session.ts";
import { badRequest, notFound, unprocessable } from "../../core/errors/app-error.ts";
import { defineRoute } from "../../core/http/define-route.ts";
import { envelope, problems, statusOnly } from "../../core/http/responses.ts";
import { passwordChangedEmail } from "../../core/mail/templates.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import { recordAudit } from "../audit/audit.ts";
import { cancelMembershipWorkTasks } from "../work/work.cancel.ts";
import { displayNameError } from "../auth/auth.service.ts";
import { loadProfileFacts } from "./profile-facts.ts";

const TAGS = ["Users"];

/** "Chrome · Windows" from a User-Agent, for the sessions list (no fingerprinting beyond that). */
export function describeDevice(ua: string | null): string {
  if (!ua) return "Nepoznat uređaj";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Preglednik";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} · ${os}` : browser;
}

export function usersRoutes(deps: AppDeps) {
  const { db, config, clock, mailer } = deps;

  async function loadMe(userId: string) {
    const u = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        displayName: true,
        avatarKey: true,
        locale: true,
        isProfilePublic: true,
        emailVerifiedAt: true,
        createdAt: true,
        primaryCity: { select: { slug: true } },
      },
    });
    return {
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      avatarUrl: u.avatarKey ? mediaUrl(config, u.avatarKey, "256.webp") : null,
      primaryCitySlug: u.primaryCity?.slug ?? null,
      locale: u.locale,
      isProfilePublic: u.isProfilePublic,
      emailVerified: !!u.emailVerifiedAt,
      createdAt: u.createdAt.toISOString(),
    };
  }

  const me = (actor: Actor | null) => actor!; // routes below require auth: "user"

  return [
    defineRoute({
      method: "get",
      path: "/users/me",
      summary: "Own private profile",
      tags: TAGS,
      auth: "user",
      responses: { 200: { description: "Profile", schema: envelope(meSchema) }, ...problems(401) },
      handler: async ({ actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        return { body: { data: await loadMe(me(actor).userId) } };
      },
    }),
    defineRoute({
      method: "patch",
      path: "/users/me",
      summary: "Update own profile (display name, primary city, visibility)",
      tags: TAGS,
      auth: "user",
      request: { body: updateMeBodySchema },
      responses: { 200: { description: "Updated profile", schema: envelope(meSchema) }, ...problems(400, 401, 403, 422) },
      handler: async ({ actor, body }) => {
        const userId = me(actor).userId;
        if (body.displayName) {
          const err = displayNameError(body.displayName);
          if (err) throw badRequest("VALIDATION_FAILED", err, [{ path: "displayName", code: "reserved", message: err }]);
        }
        let primaryCityId: string | null | undefined;
        if (body.primaryCitySlug === null) primaryCityId = null;
        else if (body.primaryCitySlug) {
          const city = await db.city.findFirst({ where: { slug: body.primaryCitySlug, isActive: true }, select: { id: true } });
          if (!city) throw unprocessable("VALIDATION_FAILED", "Grad nije pronađen.", [{ path: "primaryCitySlug", code: "unknown_city", message: "Grad nije pronađen." }]);
          primaryCityId = city.id;
        }
        await db.user.update({
          where: { id: userId },
          data: {
            ...(body.displayName !== undefined ? { displayName: body.displayName } : {}),
            ...(primaryCityId !== undefined ? { primaryCityId } : {}),
            ...(body.isProfilePublic !== undefined ? { isProfilePublic: body.isProfilePublic } : {}),
          },
        });
        return { body: { data: await loadMe(userId) } };
      },
    }),
    defineRoute({
      method: "put",
      path: "/users/me/password",
      summary: "Change password (other sessions are revoked)",
      tags: TAGS,
      auth: "user",
      request: { body: changePasswordBodySchema },
      responses: { 204: { description: "Changed" }, ...problems(400, 401, 403) },
      handler: async ({ actor, body, req, res }) => {
        const a = me(actor);
        const user = await db.user.findUniqueOrThrow({ where: { id: a.userId }, select: { passwordHash: true, email: true, displayName: true } });
        if (!user.passwordHash) {
          const message = "Ovaj nalog se prijavljuje preko Google-a. Lozinku možeš postaviti preko „Zaboravljena lozinka\".";
          throw badRequest("VALIDATION_FAILED", message, [{ path: "currentPassword", code: "no_password", message }]);
        }
        if (!(await verifyPassword(user.passwordHash, body.currentPassword))) {
          throw badRequest("VALIDATION_FAILED", "Trenutna lozinka nije tačna.", [{ path: "currentPassword", code: "wrong_password", message: "Trenutna lozinka nije tačna." }]);
        }
        const policy = passwordPolicyError(body.newPassword, { email: user.email, displayName: user.displayName });
        if (policy) throw badRequest("VALIDATION_FAILED", policy, [{ path: "newPassword", code: "weak_password", message: policy }]);
        const passwordHash = await hashPassword(body.newPassword);
        await db.$transaction(async (tx) => {
          await tx.user.update({ where: { id: a.userId }, data: { passwordHash } });
          await revokeAllSessions(tx, a.userId, "password_changed", clock.now(), a.sessionId);
          await recordAudit(tx, { action: "user.password_changed", entityType: "user", entityId: a.userId, actor: a, requestId: res.locals.requestId, ip: req.ip });
        });
        mailer.sendLater(
          passwordChangedEmail({
            to: user.email,
            name: user.displayName,
            changedAt: clock.now(),
            resetUrl: `${config.APP_ORIGIN}/zaboravljena-lozinka`,
            appOrigin: config.APP_ORIGIN,
          }),
        );
      },
    }),
    defineRoute({
      method: "get",
      path: "/users/me/sessions",
      summary: "Active sessions of the current user",
      tags: TAGS,
      auth: "user",
      responses: { 200: { description: "Sessions", schema: envelope(z.array(sessionInfoSchema)) }, ...problems(401) },
      handler: async ({ actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        const a = me(actor);
        const now = clock.now();
        const sessions = await db.session.findMany({
          where: { userId: a.userId, revokedAt: null, idleExpiresAt: { gt: now }, absoluteExpiresAt: { gt: now } },
          orderBy: { lastSeenAt: "desc" },
          select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true },
        });
        return {
          body: {
            data: sessions.map((s) => ({
              id: s.id,
              device: describeDevice(s.userAgent),
              createdAt: s.createdAt.toISOString(),
              lastSeenAt: s.lastSeenAt.toISOString(),
              current: s.id === a.sessionId,
            })),
          },
        };
      },
    }),
    defineRoute({
      method: "delete",
      path: "/users/me/sessions/{sessionId}",
      summary: "Revoke one of your sessions",
      tags: TAGS,
      auth: "user",
      request: { params: z.object({ sessionId: z.uuid() }) },
      responses: { 204: { description: "Revoked" }, ...problems(401, 403, 404) },
      handler: async ({ actor, params }) => {
        const { count } = await db.session.updateMany({
          where: { id: params.sessionId, userId: me(actor).userId, revokedAt: null },
          data: { revokedAt: clock.now(), revokedReason: "user" },
        });
        if (count === 0) throw notFound("Sesija nije pronađena.");
      },
    }),
    defineRoute({
      method: "delete",
      path: "/users/me/sessions",
      summary: "Revoke all sessions except the current one",
      tags: TAGS,
      auth: "user",
      responses: { 204: { description: "Revoked" }, ...problems(401, 403) },
      handler: async ({ actor, req, res }) => {
        const a = me(actor);
        await db.$transaction(async (tx) => {
          await revokeAllSessions(tx, a.userId, "user_revoked_all", clock.now(), a.sessionId);
          await recordAudit(tx, { action: "session.revoked_all", entityType: "user", entityId: a.userId, actor: a, requestId: res.locals.requestId, ip: req.ip });
        });
      },
    }),
    defineRoute({
      method: "delete",
      path: "/users/me",
      summary: "Delete own account (anonymised in place, docs/DATABASE_DESIGN.md §9)",
      tags: TAGS,
      auth: "user",
      request: { body: deleteAccountBodySchema },
      responses: { 202: { description: "Account deleted", schema: statusOnly("deleted") }, ...problems(400, 401, 403) },
      handler: async ({ actor, body, req, res }) => {
        const a = me(actor);
        const user = await db.user.findUniqueOrThrow({ where: { id: a.userId }, select: { passwordHash: true } });
        // Accounts with a password confirm with it; Google-only accounts confirm with the typed word alone.
        if (user.passwordHash && !(body.password && (await verifyPassword(user.passwordHash, body.password)))) {
          throw badRequest("VALIDATION_FAILED", "Lozinka nije tačna.", [{ path: "password", code: "wrong_password", message: "Lozinka nije tačna." }]);
        }
        const now = clock.now();
        const unusable = await hashPassword(randomToken());
        await db.$transaction(async (tx) => {
          await tx.userIdentity.deleteMany({ where: { userId: a.userId } });
          await tx.user.update({
            where: { id: a.userId },
            data: {
              email: `deleted+${a.userId}@deleted.invalid`,
              displayName: "Bivši korisnik",
              passwordHash: unusable,
              avatarKey: null,
              primaryCityId: null,
              isProfilePublic: false,
              status: "DELETED",
              deletedAt: now,
            },
          });
          await tx.session.deleteMany({ where: { userId: a.userId } });
          await tx.authToken.deleteMany({ where: { userId: a.userId } });
          await tx.notification.deleteMany({ where: { userId: a.userId } });
          await tx.notificationPreference.deleteMany({ where: { userId: a.userId } });
          await tx.savedReport.deleteMany({ where: { userId: a.userId } });
          await tx.reportFollower.deleteMany({ where: { userId: a.userId } });
          // A field worker's open tasks go back to the officers who gave them (ADR 026).
          const workerMemberships = await tx.institutionMembership.findMany({ where: { userId: a.userId, role: "WORKER", revokedAt: null }, select: { id: true } });
          await cancelMembershipWorkTasks(tx, { membershipIds: workerMemberships.map((m) => m.id), reason: "WORKER_REVOKED", actor: a, now, meta: { requestId: res.locals.requestId, ip: req.ip } });
          await tx.institutionMembership.updateMany({ where: { userId: a.userId, revokedAt: null }, data: { revokedAt: now } });
          await recordAudit(tx, { action: "user.deleted", entityType: "user", entityId: a.userId, actor: a, requestId: res.locals.requestId, ip: req.ip });
        });
        clearSessionCookie(res, config);
        return { status: 202, body: { data: { status: "deleted" } } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/users/me/recognitions",
      summary: "Own recognitions (the list the public profile shows, also while the profile is private)",
      tags: TAGS,
      auth: "user",
      responses: { 200: { description: "Recognitions", schema: envelope(myRecognitionsSchema) }, ...problems(401) },
      handler: async ({ actor, res }) => {
        res.setHeader("Cache-Control", "private, no-store");
        const { recognition } = await loadProfileFacts(db, me(actor).userId);
        return { body: { data: { recognitions: earnedRecognitions(recognition) } } };
      },
    }),
    defineRoute({
      method: "get",
      path: "/users/{userId}",
      summary: "Public profile with recognitions (404 when private or deleted)",
      tags: TAGS,
      auth: "public",
      request: { params: z.object({ userId: z.uuid() }) },
      responses: { 200: { description: "Public profile", schema: envelope(publicProfileSchema) }, ...problems(404) },
      handler: async ({ params, res }) => {
        // Revalidated on every view: a profile made private must disappear at once, so no cache keeps it.
        res.setHeader("Cache-Control", "private, no-cache");
        const u = await db.user.findUnique({
          where: { id: params.userId },
          select: {
            id: true,
            displayName: true,
            avatarKey: true,
            status: true,
            isProfilePublic: true,
            createdAt: true,
            primaryCity: { select: { slug: true, name: true } },
          },
        });
        if (!u || u.status === "DELETED" || !u.isProfilePublic) throw notFound("Profil nije dostupan.");
        // Anonymous reports never count towards (or appear on) a public profile (AC-PROF-02).
        const { stats, recognition } = await loadProfileFacts(db, u.id);
        return {
          body: {
            data: {
              id: u.id,
              displayName: u.displayName,
              avatarUrl: u.avatarKey ? mediaUrl(config, u.avatarKey, "256.webp") : null,
              primaryCity: u.primaryCity,
              joinedAt: u.createdAt.toISOString(),
              stats,
              recognitions: earnedRecognitions(recognition),
            },
          },
        };
      },
    }),
  ];
}
