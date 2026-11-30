import type { AuthTokenType, LoginBody, RegisterBody, SessionPayload } from "@mojgrad/shared";
import { normalizeForSearch, RESERVED_DISPLAY_NAME_TERMS, TERMS_VERSION } from "@mojgrad/shared";
import type { Request, Response } from "express";
import type { AppDeps } from "../../app.ts";
import { randomToken, sha256Hex } from "../../core/auth/crypto.ts";
import { hashPassword, needsRehash, passwordPolicyError, verifyAgainstDummy, verifyPassword } from "../../core/auth/password.ts";
import { clearSessionCookie, createSession, revokeAllSessions, setSessionCookie } from "../../core/auth/session.ts";
import type { DbClient } from "../../core/db/database.ts";
import { AppError, badRequest, conflict, forbidden, unauthenticated } from "../../core/errors/app-error.ts";
import { accountExistsEmail, passwordChangedEmail, passwordResetEmail, verificationEmail } from "../../core/mail/templates.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import { HOUR_MS, MINUTE_MS } from "../../core/time/clock.ts";
import { recordAudit } from "../audit/audit.ts";

const VERIFICATION_TTL_MS = 24 * HOUR_MS;
const RESET_TTL_MS = 30 * MINUTE_MS;

export function displayNameError(displayName: string): string | null {
  const normalized = normalizeForSearch(displayName);
  return RESERVED_DISPLAY_NAME_TERMS.some((term) => normalized.includes(term))
    ? "Ovo ime je rezervisano. Službeni identitet imaju samo institucije."
    : null;
}

export function createAuthService(deps: AppDeps) {
  const { db, config, clock, mailer, rateLimits } = deps;
  const link = (path: string) => `${config.APP_ORIGIN}${path}`;

  async function issueToken(tx: DbClient, userId: string, type: AuthTokenType, ttlMs: number): Promise<string> {
    const now = clock.now();
    await tx.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: now } });
    const token = randomToken();
    await tx.authToken.create({ data: { userId, type, tokenHash: sha256Hex(token), expiresAt: new Date(now.getTime() + ttlMs) } });
    return token;
  }

  /** Marks a token used exactly once; returns its user id or null when invalid/expired/used. */
  async function consumeToken(tx: DbClient, token: string, type: AuthTokenType): Promise<string | null> {
    const now = clock.now();
    const row = await tx.authToken.findUnique({ where: { tokenHash: sha256Hex(token) }, select: { id: true, userId: true, type: true, usedAt: true, expiresAt: true } });
    if (!row || row.type !== type || row.usedAt || row.expiresAt <= now) return null;
    const { count } = await tx.authToken.updateMany({ where: { id: row.id, usedAt: null }, data: { usedAt: now } });
    return count === 1 ? row.userId : null;
  }

  async function sessionPayload(userId: string, csrfToken?: string): Promise<SessionPayload> {
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        displayName: true,
        avatarKey: true,
        role: true,
        emailVerifiedAt: true,
        primaryCity: { select: { slug: true } },
        memberships: {
          where: { revokedAt: null, institution: { isActive: true } },
          select: { role: true, institution: { select: { slug: true, name: true, city: { select: { slug: true } } } } },
        },
      },
    });
    if (!user) return { user: null, memberships: [] };
    return {
      user: {
        id: user.id,
        displayName: user.displayName,
        avatarUrl: user.avatarKey ? mediaUrl(config, user.avatarKey, "256.webp") : null,
        role: user.role,
        emailVerified: !!user.emailVerifiedAt,
        primaryCitySlug: user.primaryCity?.slug ?? null,
      },
      memberships: user.memberships.map((m) => ({
        institutionSlug: m.institution.slug,
        institutionName: m.institution.name,
        citySlug: m.institution.city.slug,
        role: m.role,
      })),
      ...(csrfToken ? { csrfToken } : {}),
    };
  }

  async function startSession(req: Request, res: Response, userId: string, remember: boolean): Promise<SessionPayload> {
    const now = clock.now();
    // Session fixation defence: a presented session is replaced, never upgraded.
    if (res.locals.actor) {
      await db.session.update({ where: { id: res.locals.actor.sessionId }, data: { revokedAt: now, revokedReason: "rotated" } });
    }
    const user = await db.user.findUniqueOrThrow({
      where: { id: userId },
      select: { role: true, _count: { select: { memberships: { where: { revokedAt: null } } } } },
    });
    const privileged = user.role !== "CITIZEN" || user._count.memberships > 0;
    const session = await createSession(db, { userId, privileged, remember, ip: req.ip, userAgent: req.get("user-agent"), now });
    setSessionCookie(res, config, session, now);
    return sessionPayload(userId, session.csrfToken);
  }

  return {
    sessionPayload,

    async register(req: Request, res: Response, body: RegisterBody): Promise<{ status: 201 | 202; payload?: SessionPayload }> {
      const policy = passwordPolicyError(body.password, { email: body.email, displayName: body.displayName });
      if (policy) throw badRequest("VALIDATION_FAILED", policy, [{ path: "password", code: "weak_password", message: policy }]);
      const nameError = displayNameError(body.displayName);
      if (nameError) throw badRequest("VALIDATION_FAILED", nameError, [{ path: "displayName", code: "reserved", message: nameError }]);

      const city = body.primaryCitySlug
        ? await db.city.findFirst({ where: { slug: body.primaryCitySlug, isActive: true }, select: { id: true } })
        : null;
      const existing = await db.user.findUnique({ where: { email: body.email }, select: { id: true } });

      if (config.mailEnabled) {
        // Identical answer whether or not the address is registered (no enumeration, SECURITY.md §3.6).
        if (existing) {
          mailer.sendLater(accountExistsEmail(body.email, link("/prijavi-se"), link("/zaboravljena-lozinka")));
          return { status: 202 };
        }
      } else if (existing) {
        throw conflict("EMAIL_TAKEN", "Nalog s ovom e-mail adresom već postoji.");
      }

      const passwordHash = await hashPassword(body.password);
      const now = clock.now();
      const user = await db.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: body.email,
            passwordHash,
            displayName: body.displayName,
            primaryCityId: city?.id ?? null,
            termsVersion: TERMS_VERSION,
            termsAcceptedAt: now,
            emailVerifiedAt: config.mailEnabled ? null : now,
          },
          select: { id: true, displayName: true },
        });
        await recordAudit(tx, { action: "user.registered", entityType: "user", entityId: created.id, actorId: created.id, requestId: res.locals.requestId, ip: req.ip });
        return created;
      });

      if (config.mailEnabled) {
        const token = await issueToken(db, user.id, "EMAIL_VERIFICATION", VERIFICATION_TTL_MS);
        mailer.sendLater(verificationEmail(body.email, user.displayName, link(`/potvrda-emaila?token=${token}`)));
        return { status: 202 };
      }
      return { status: 201, payload: await startSession(req, res, user.id, false) };
    },

    async login(req: Request, res: Response, body: LoginBody): Promise<SessionPayload> {
      const ip = req.ip ?? "unknown";
      await rateLimits.login.assertAllowed(ip, body.email);
      const user = await db.user.findUnique({
        where: { email: body.email },
        select: { id: true, passwordHash: true, status: true, suspendedUntil: true },
      });
      const ok = user && user.status !== "DELETED" ? await verifyPassword(user.passwordHash, body.password) : await verifyAgainstDummy(body.password);
      if (!user || !ok) {
        await rateLimits.login.recordFailure(ip, body.email);
        throw unauthenticated("Neispravna e-mail adresa ili lozinka.", "INVALID_CREDENTIALS");
      }
      const now = clock.now();
      if (user.status === "SUSPENDED" && (!user.suspendedUntil || user.suspendedUntil > now)) {
        throw forbidden("Tvoj nalog je privremeno suspendovan.", "ACCOUNT_SUSPENDED");
      }
      await rateLimits.login.recordSuccess(ip, body.email);
      await db.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: now,
          ...(user.status === "SUSPENDED" ? { status: "ACTIVE", suspendedUntil: null, suspensionReason: null } : {}),
          ...(needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(body.password) } : {}),
        },
      });
      return startSession(req, res, user.id, body.remember ?? false);
    },

    async logout(res: Response): Promise<void> {
      const actor = res.locals.actor;
      if (actor) {
        await db.session.update({ where: { id: actor.sessionId }, data: { revokedAt: clock.now(), revokedReason: "logout" } });
      }
      clearSessionCookie(res, config);
    },

    async verifyEmail(req: Request, res: Response, token: string): Promise<SessionPayload> {
      const userId = await db.$transaction(async (tx) => {
        const id = await consumeToken(tx, token, "EMAIL_VERIFICATION");
        if (!id) return null;
        await tx.user.update({ where: { id }, data: { emailVerifiedAt: clock.now() } });
        await recordAudit(tx, { action: "user.email_verified", entityType: "user", entityId: id, actorId: id, requestId: res.locals.requestId, ip: req.ip });
        return id;
      });
      if (!userId) throw badRequest("VALIDATION_FAILED", "Link za potvrdu nije ispravan ili je istekao.", [{ path: "token", code: "invalid_token", message: "Link je istekao." }]);
      // The link proves control of the address: sign in (or keep the current session if it is the same user).
      if (res.locals.actor?.userId === userId) return sessionPayload(userId, res.locals.csrfToken);
      return startSession(req, res, userId, false);
    },

    async resendVerification(req: Request, res: Response, email?: string): Promise<void> {
      const actor = res.locals.actor;
      const user = actor
        ? await db.user.findUnique({ where: { id: actor.userId }, select: { id: true, email: true, displayName: true, emailVerifiedAt: true } })
        : email
          ? await db.user.findUnique({ where: { email }, select: { id: true, email: true, displayName: true, emailVerifiedAt: true } })
          : null;
      // Keyed by address whether or not it is registered, so the limit cannot reveal accounts (SECURITY.md §3.6).
      await rateLimits.consume("resendVerification", user?.email ?? email ?? req.ip ?? "unknown");
      if (!config.mailEnabled || !user || user.emailVerifiedAt) return;
      const token = await issueToken(db, user.id, "EMAIL_VERIFICATION", VERIFICATION_TTL_MS);
      mailer.sendLater(verificationEmail(user.email, user.displayName, link(`/potvrda-emaila?token=${token}`)));
    },

    async forgotPassword(req: Request, email: string): Promise<void> {
      await rateLimits.consume("forgotIp", req.ip ?? "unknown");
      await rateLimits.consume("forgotEmail", email);
      const user = await db.user.findUnique({ where: { email }, select: { id: true, displayName: true, status: true } });
      if (!config.mailEnabled || !user || user.status === "DELETED") return;
      const token = await issueToken(db, user.id, "PASSWORD_RESET", RESET_TTL_MS);
      mailer.sendLater(passwordResetEmail(email, user.displayName, link(`/nova-lozinka?token=${token}`)));
    },

    async resetPassword(req: Request, res: Response, token: string, newPassword: string): Promise<SessionPayload> {
      const tokenRow = await db.authToken.findUnique({ where: { tokenHash: sha256Hex(token) }, select: { user: { select: { email: true, displayName: true } } } });
      const policy = tokenRow ? passwordPolicyError(newPassword, { email: tokenRow.user.email, displayName: tokenRow.user.displayName }) : null;
      if (policy) throw badRequest("VALIDATION_FAILED", policy, [{ path: "newPassword", code: "weak_password", message: policy }]);
      const passwordHash = await hashPassword(newPassword);
      const now = clock.now();
      const userId = await db.$transaction(async (tx) => {
        const id = await consumeToken(tx, token, "PASSWORD_RESET");
        if (!id) return null;
        await tx.user.update({ where: { id }, data: { passwordHash } });
        await revokeAllSessions(tx, id, "password_reset", now);
        await recordAudit(tx, { action: "user.password_reset", entityType: "user", entityId: id, actorId: id, requestId: res.locals.requestId, ip: req.ip });
        return id;
      });
      if (!userId || !tokenRow) {
        throw new AppError(400, "VALIDATION_FAILED", "Link za novu lozinku nije ispravan ili je istekao.", {
          fieldErrors: [{ path: "token", code: "invalid_token", message: "Link je istekao." }],
        });
      }
      mailer.sendLater(passwordChangedEmail(tokenRow.user.email, tokenRow.user.displayName));
      res.locals.actor = null; // the presented session (if any) was just revoked
      return startSession(req, res, userId, false);
    },
  };
}
