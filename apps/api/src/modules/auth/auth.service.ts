import type { AuthTokenType, CompleteGoogleSignupBody, FirstPasswordBody, GoogleSignupInfo, LoginBody, RegisterBody, SessionPayload } from "@mojgrad/shared";
import { isStaffMembershipRole, normalizeForSearch, RESERVED_DISPLAY_NAME_TERMS, STAFF_MEMBERSHIP_ROLES, TERMS_VERSION } from "@mojgrad/shared";
import { parseCookie } from "cookie";
import type { Request, Response } from "express";
import type { AppDeps } from "../../app.ts";
import type { Actor } from "../../core/auth/actor.ts";
import { randomToken, safeEqual, sha256Hex } from "../../core/auth/crypto.ts";
import { hashPassword, needsRehash, passwordPolicyError, verifyAgainstDummy, verifyPassword } from "../../core/auth/password.ts";
import { clearSessionCookie, createSession, revokeAllSessions, revokeSession, setSessionCookie } from "../../core/auth/session.ts";
import type { DbClient } from "../../core/db/database.ts";
import { AppError, badRequest, conflict, forbidden, notFound, unauthenticated } from "../../core/errors/app-error.ts";
import { accountExistsEmail, passwordChangedEmail, passwordResetEmail, verificationEmail } from "../../core/mail/templates.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import { HOUR_MS, MINUTE_MS } from "../../core/time/clock.ts";
import { recordAudit } from "../audit/audit.ts";
import {
  authorizationUrl,
  decodeTransaction,
  encodeTransaction,
  exchangeCode,
  GoogleSignInError,
  newTransaction,
  profileFromIdToken,
  safeNext,
  suggestNickname,
  type GoogleProfile,
} from "./google-oidc.ts";

const VERIFICATION_TTL_MS = 24 * HOUR_MS;
const RESET_TTL_MS = 30 * MINUTE_MS;
const GOOGLE_HANDSHAKE_TTL_MS = 10 * MINUTE_MS;
const GOOGLE_SIGNUP_TTL_MS = 15 * MINUTE_MS;
/** ADR 030: the worker's own institution gives a new temporary password; nobody else can. */
export const TEMPORARY_PASSWORD_EXPIRED_TEXT = "Privremena lozinka je istekla. Novu ti može dati administrator institucije koja ti je napravila račun.";
/** Google cookies only travel to the Google routes. */
const GOOGLE_COOKIE_PATH = "/api/v1/auth/google";

export function displayNameError(displayName: string): string | null {
  const normalized = normalizeForSearch(displayName);
  return RESERVED_DISPLAY_NAME_TERMS.some((term) => normalized.includes(term))
    ? "Ovo ime je rezervisano. Službeni identitet imaju samo institucije."
    : null;
}

export function createAuthService(deps: AppDeps) {
  const { db, config, clock, mailer, rateLimits, logger } = deps;
  const link = (path: string) => `${config.APP_ORIGIN}${path}`;
  // __Secure- (not __Host-): these cookies are scoped to the Google routes, and __Host- requires path=/.
  const handshakeCookie = config.COOKIE_SECURE ? "__Secure-mg_oauth" : "mg_oauth";
  const signupCookie = config.COOKIE_SECURE ? "__Secure-mg_google_signup" : "mg_google_signup";
  const googleCookie = (maxAge?: number) => ({ httpOnly: true, secure: config.COOKIE_SECURE, sameSite: "lax" as const, path: GOOGLE_COOKIE_PATH, ...(maxAge ? { maxAge } : {}) });
  const readCookie = (req: Request, name: string) => parseCookie(req.headers.cookie ?? "")[name];

  async function issueToken(tx: DbClient, userId: string, type: AuthTokenType, ttlMs: number): Promise<{ token: string; expiresAt: Date }> {
    const now = clock.now();
    await tx.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: now } });
    const token = randomToken();
    const expiresAt = new Date(now.getTime() + ttlMs);
    await tx.authToken.create({ data: { userId, type, tokenHash: sha256Hex(token), expiresAt } });
    return { token, expiresAt };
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
        passwordHash: true,
        mustChangePassword: true,
        primaryCity: { select: { slug: true } },
        memberships: {
          where: { revokedAt: null, institution: { isActive: true } },
          select: { role: true, institution: { select: { slug: true, name: true, city: { select: { slug: true } } } } },
        },
      },
    });
    if (!user) return { user: null, memberships: [], workerMemberships: [], leadershipMemberships: [] };
    return {
      user: {
        id: user.id,
        displayName: user.displayName,
        avatarUrl: user.avatarKey ? mediaUrl(config, user.avatarKey, "256.webp") : null,
        role: user.role,
        emailVerified: !!user.emailVerifiedAt,
        primaryCitySlug: user.primaryCity?.slug ?? null,
        hasPassword: user.passwordHash !== null,
        mustChangePassword: user.mustChangePassword,
      },
      memberships: user.memberships.flatMap((m) =>
        isStaffMembershipRole(m.role) ? [{ institutionSlug: m.institution.slug, institutionName: m.institution.name, citySlug: m.institution.city.slug, role: m.role }] : [],
      ),
      workerMemberships: user.memberships.flatMap((m) =>
        m.role === "WORKER" ? [{ institutionSlug: m.institution.slug, institutionName: m.institution.name, citySlug: m.institution.city.slug }] : [],
      ),
      leadershipMemberships: user.memberships.flatMap((m) =>
        m.role === "LEADERSHIP" ? [{ institutionSlug: m.institution.slug, institutionName: m.institution.name, citySlug: m.institution.city.slug }] : [],
      ),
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
      // Field workers and leadership hold no staff authority, so their sessions follow the standard policy (ADR 026, ADR 027).
      select: { role: true, _count: { select: { memberships: { where: { revokedAt: null, role: { in: [...STAFF_MEMBERSHIP_ROLES] } } } } } },
    });
    const privileged = user.role !== "CITIZEN" || user._count.memberships > 0;
    const session = await createSession(db, { userId, privileged, remember, ip: req.ip, userAgent: req.get("user-agent"), now });
    setSessionCookie(res, config, session, now);
    return sessionPayload(userId, session.csrfToken);
  }

  /** Signs a verified Google profile in (linking it by e-mail) or parks it for the nickname step. Returns where to go. */
  async function signInWithGoogle(req: Request, res: Response, profile: GoogleProfile, next: string | null): Promise<string> {
    const now = clock.now();
    const identity = await db.userIdentity.findUnique({ where: { provider_subject: { provider: "google", subject: profile.subject } }, select: { id: true, userId: true } });
    let userId = identity?.userId;
    if (identity) {
      await db.userIdentity.update({ where: { id: identity.id }, data: { lastUsedAt: now } });
    } else {
      const existing = await db.user.findUnique({ where: { email: profile.email }, select: { id: true, status: true } });
      if (!existing || existing.status === "DELETED") {
        // A new person chooses the nickname first (owner's choice); the verified profile waits server-side.
        await db.oAuthSignup.deleteMany({ where: { expiresAt: { lt: now } } });
        const token = randomToken();
        await db.oAuthSignup.create({
          data: {
            tokenHash: sha256Hex(token),
            provider: "google",
            subject: profile.subject,
            email: profile.email,
            nameHint: suggestNickname(profile),
            expiresAt: new Date(now.getTime() + GOOGLE_SIGNUP_TTL_MS),
          },
        });
        res.cookie(signupCookie, token, googleCookie(GOOGLE_SIGNUP_TTL_MS));
        return `/dovrsi-prijavu${next ? `?next=${encodeURIComponent(next)}` : ""}`;
      }
      // Google confirmed this address, so it is the same person: one account per e-mail (owner's choice).
      await db.$transaction(async (tx) => {
        await tx.userIdentity.create({ data: { userId: existing.id, provider: "google", subject: profile.subject, email: profile.email, lastUsedAt: now } });
        await tx.user.updateMany({ where: { id: existing.id, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
        await recordAudit(tx, { action: "user.identity_linked", entityType: "user", entityId: existing.id, actorId: existing.id, metadata: { provider: "google" }, requestId: res.locals.requestId, ip: req.ip });
      });
      userId = existing.id;
    }
    if (!userId) throw new GoogleSignInError("token");
    const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { status: true, suspendedUntil: true, primaryCity: { select: { slug: true } } } });
    if (user.status === "DELETED") throw new GoogleSignInError("token");
    if (user.status === "SUSPENDED" && (!user.suspendedUntil || user.suspendedUntil > now)) {
      throw forbidden("Tvoj nalog je privremeno suspendovan.", "ACCOUNT_SUSPENDED");
    }
    await db.user.update({
      where: { id: userId },
      data: { lastLoginAt: now, ...(user.status === "SUSPENDED" ? { status: "ACTIVE", suspendedUntil: null, suspensionReason: null } : {}) },
    });
    await startSession(req, res, userId, true);
    return next ?? (user.primaryCity ? `/${user.primaryCity.slug}` : "/gradovi");
  }

  async function pendingGoogleSignup(req: Request) {
    const token = readCookie(req, signupCookie);
    if (!token) return null;
    const row = await db.oAuthSignup.findUnique({ where: { tokenHash: sha256Hex(token) } });
    return row && row.expiresAt > clock.now() ? row : null;
  }

  return {
    sessionPayload,

    /** Starts Google sign-in: remembers the handshake in a 10-minute cookie and returns Google's URL. */
    googleStart(res: Response, next: unknown): string {
      const handshake = newTransaction(safeNext(next));
      res.cookie(handshakeCookie, encodeTransaction(handshake), googleCookie(GOOGLE_HANDSHAKE_TTL_MS));
      return authorizationUrl(config, handshake);
    },

    /** Google's redirect back. Never throws: every failure becomes a message on the sign-in page. */
    async googleCallback(req: Request, res: Response, query: { code?: string | undefined; state?: string | undefined; error?: string | undefined }): Promise<string> {
      const handshake = decodeTransaction(readCookie(req, handshakeCookie));
      res.clearCookie(handshakeCookie, googleCookie());
      if (query.error) return "/prijavi-se?greska=google-otkazano";
      try {
        if (!handshake || !query.code || !query.state || !safeEqual(query.state, handshake.state)) throw new GoogleSignInError("state");
        await rateLimits.consume("loginAttemptsIp", req.ip ?? "unknown");
        const idToken = await exchangeCode(config, query.code, handshake.verifier);
        const profile = profileFromIdToken(config, idToken, handshake.nonce, clock.now());
        return await signInWithGoogle(req, res, profile, handshake.next);
      } catch (err) {
        if (err instanceof AppError && err.code === "ACCOUNT_SUSPENDED") return "/prijavi-se?greska=suspendovan";
        if (err instanceof GoogleSignInError && err.reason === "email_unverified") return "/prijavi-se?greska=google-email";
        logger.warn(
          { integration: "google", reason: err instanceof GoogleSignInError ? err.reason : err instanceof AppError ? err.code : "unexpected", detail: err instanceof GoogleSignInError ? err.detail : undefined },
          "Google sign-in failed",
        );
        return "/prijavi-se?greska=google";
      }
    },

    async googleSignupInfo(req: Request): Promise<GoogleSignupInfo | null> {
      const row = await pendingGoogleSignup(req);
      return row ? { email: row.email, suggestedName: row.nameHint ?? "Komšija" } : null;
    },

    /** The nickname step: creates the account (no password, e-mail verified by Google) and signs it in. */
    async googleCompleteSignup(req: Request, res: Response, body: CompleteGoogleSignupBody): Promise<SessionPayload> {
      const nameError = displayNameError(body.displayName);
      if (nameError) throw badRequest("VALIDATION_FAILED", nameError, [{ path: "displayName", code: "reserved", message: nameError }]);
      const expired = () => notFound("Prijava preko Google-a je istekla. Pokušaj ponovo.");
      const row = await pendingGoogleSignup(req);
      if (!row) throw expired();
      const city = body.primaryCitySlug ? await db.city.findFirst({ where: { slug: body.primaryCitySlug, isActive: true }, select: { id: true } }) : null;
      const now = clock.now();
      const userId = await db.$transaction(async (tx) => {
        // Single use, even with two tabs racing.
        if ((await tx.oAuthSignup.deleteMany({ where: { tokenHash: row.tokenHash } })).count !== 1) throw expired();
        const linked = await tx.userIdentity.findUnique({ where: { provider_subject: { provider: "google", subject: row.subject } }, select: { userId: true } });
        if (linked) return linked.userId;
        const existing = await tx.user.findUnique({ where: { email: row.email }, select: { id: true, status: true } });
        if (existing && existing.status !== "DELETED") {
          // Registered with a password meanwhile: link to that account instead.
          await tx.userIdentity.create({ data: { userId: existing.id, provider: "google", subject: row.subject, email: row.email, lastUsedAt: now } });
          await tx.user.updateMany({ where: { id: existing.id, emailVerifiedAt: null }, data: { emailVerifiedAt: now } });
          await recordAudit(tx, { action: "user.identity_linked", entityType: "user", entityId: existing.id, actorId: existing.id, metadata: { provider: "google" }, requestId: res.locals.requestId, ip: req.ip });
          return existing.id;
        }
        const created = await tx.user.create({
          data: {
            email: row.email,
            passwordHash: null,
            displayName: body.displayName,
            primaryCityId: city?.id ?? null,
            termsVersion: TERMS_VERSION,
            termsAcceptedAt: now,
            emailVerifiedAt: now,
            lastLoginAt: now,
          },
          select: { id: true },
        });
        await tx.userIdentity.create({ data: { userId: created.id, provider: "google", subject: row.subject, email: row.email, lastUsedAt: now } });
        await recordAudit(tx, { action: "user.registered", entityType: "user", entityId: created.id, actorId: created.id, metadata: { provider: "google" }, requestId: res.locals.requestId, ip: req.ip });
        return created.id;
      });
      res.clearCookie(signupCookie, googleCookie());
      return startSession(req, res, userId, true);
    },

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
          mailer.sendLater(accountExistsEmail({ to: body.email, loginUrl: link("/prijavi-se"), resetUrl: link("/zaboravljena-lozinka"), appOrigin: config.APP_ORIGIN }));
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
        const { token, expiresAt } = await issueToken(db, user.id, "EMAIL_VERIFICATION", VERIFICATION_TTL_MS);
        mailer.sendLater(
          verificationEmail({ to: body.email, name: user.displayName, url: link(`/potvrda-emaila?token=${token}`), expiresAt, appOrigin: config.APP_ORIGIN }),
        );
        return { status: 202 };
      }
      return { status: 201, payload: await startSession(req, res, user.id, false) };
    },

    async login(req: Request, res: Response, body: LoginBody): Promise<SessionPayload> {
      const ip = req.ip ?? "unknown";
      await rateLimits.login.assertAllowed(ip, body.email);
      const user = await db.user.findUnique({
        where: { email: body.email },
        select: { id: true, passwordHash: true, status: true, suspendedUntil: true, mustChangePassword: true, temporaryPasswordExpiresAt: true },
      });
      // Google-only accounts have no password: same timing as a wrong one, same generic error.
      const ok = user && user.status !== "DELETED" && user.passwordHash ? await verifyPassword(user.passwordHash, body.password) : await verifyAgainstDummy(body.password);
      if (!user || !ok) {
        await rateLimits.login.recordFailure(ip, body.email);
        throw unauthenticated("Neispravna e-mail adresa ili lozinka.", "INVALID_CREDENTIALS");
      }
      const now = clock.now();
      if (user.status === "SUSPENDED" && (!user.suspendedUntil || user.suspendedUntil > now)) {
        throw forbidden("Tvoj nalog je privremeno suspendovan.", "ACCOUNT_SUSPENDED");
      }
      // A made account's temporary password (ADR 030) works for TEMPORARY_PASSWORD_TTL_DAYS. Told only to whoever knows it.
      if (user.mustChangePassword && user.temporaryPasswordExpiresAt && user.temporaryPasswordExpiresAt <= now) {
        throw forbidden(TEMPORARY_PASSWORD_EXPIRED_TEXT, "TEMPORARY_PASSWORD_EXPIRED");
      }
      await rateLimits.login.recordSuccess(ip, body.email);
      await db.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: now,
          ...(user.status === "SUSPENDED" ? { status: "ACTIVE", suspendedUntil: null, suspensionReason: null } : {}),
          ...(user.passwordHash && needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(body.password) } : {}),
        },
      });
      return startSession(req, res, user.id, body.remember ?? false);
    },

    async logout(res: Response): Promise<void> {
      const actor = res.locals.actor;
      if (actor) {
        await db.$transaction((tx) => revokeSession(tx, { id: actor.sessionId, userId: actor.userId }, "logout", clock.now()));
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
      const { token, expiresAt } = await issueToken(db, user.id, "EMAIL_VERIFICATION", VERIFICATION_TTL_MS);
      mailer.sendLater(
        verificationEmail({ to: user.email, name: user.displayName, url: link(`/potvrda-emaila?token=${token}`), expiresAt, appOrigin: config.APP_ORIGIN }),
      );
    },

    async forgotPassword(req: Request, email: string): Promise<void> {
      await rateLimits.consume("forgotIp", req.ip ?? "unknown");
      await rateLimits.consume("forgotEmail", email);
      const user = await db.user.findUnique({ where: { email }, select: { id: true, displayName: true, status: true, mustChangePassword: true } });
      // An account that still awaits its first sign-in gets its password from its institution's admin (ADR 030).
      if (!config.mailEnabled || !user || user.status === "DELETED" || user.mustChangePassword) return;
      const { token, expiresAt } = await issueToken(db, user.id, "PASSWORD_RESET", RESET_TTL_MS);
      mailer.sendLater(passwordResetEmail({ to: email, name: user.displayName, url: link(`/nova-lozinka?token=${token}`), expiresAt, appOrigin: config.APP_ORIGIN }));
    },

    /**
     * ADR 030: an account its institution made chooses its own password and accepts the terms. The session was opened
     * with the temporary password, so it is not asked again; it may not be reused as the new one.
     */
    async firstPassword(req: Request, res: Response, actor: Actor, body: FirstPasswordBody): Promise<SessionPayload> {
      const user = await db.user.findUniqueOrThrow({
        where: { id: actor.userId },
        select: { email: true, displayName: true, passwordHash: true, mustChangePassword: true, temporaryPasswordExpiresAt: true },
      });
      const done = () => conflict("CONFLICT", "Svoju lozinku si već izabrao/la. Promijeniti je možeš u postavkama.");
      if (!user.mustChangePassword) throw done();
      const now = clock.now();
      if (!user.temporaryPasswordExpiresAt || user.temporaryPasswordExpiresAt <= now) throw forbidden(TEMPORARY_PASSWORD_EXPIRED_TEXT, "TEMPORARY_PASSWORD_EXPIRED");
      const policy = passwordPolicyError(body.newPassword, { email: user.email, displayName: user.displayName });
      if (policy) throw badRequest("VALIDATION_FAILED", policy, [{ path: "newPassword", code: "weak_password", message: policy }]);
      if (user.passwordHash && (await verifyPassword(user.passwordHash, body.newPassword))) {
        const message = "Izaberi svoju lozinku, ne privremenu.";
        throw badRequest("VALIDATION_FAILED", message, [{ path: "newPassword", code: "same_as_temporary", message }]);
      }
      const passwordHash = await hashPassword(body.newPassword);
      await db.$transaction(async (tx) => {
        // Only while it still must change: of two racing requests, one sets it.
        const { count } = await tx.user.updateMany({
          where: { id: actor.userId, mustChangePassword: true },
          data: { passwordHash, mustChangePassword: false, temporaryPasswordExpiresAt: null, termsVersion: TERMS_VERSION, termsAcceptedAt: now },
        });
        if (!count) throw done();
        await revokeAllSessions(tx, actor.userId, "password_changed", now, actor.sessionId);
        await recordAudit(tx, { action: "user.first_password_set", entityType: "user", entityId: actor.userId, actor, requestId: res.locals.requestId, ip: req.ip });
      });
      return sessionPayload(actor.userId, res.locals.csrfToken);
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
      mailer.sendLater(
        passwordChangedEmail({
          to: tokenRow.user.email,
          name: tokenRow.user.displayName,
          changedAt: clock.now(),
          resetUrl: link("/zaboravljena-lozinka"),
          appOrigin: config.APP_ORIGIN,
        }),
      );
      res.locals.actor = null; // the presented session (if any) was just revoked
      return startSession(req, res, userId, false);
    },
  };
}
