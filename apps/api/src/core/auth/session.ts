// Server-side sessions (ADR-003, docs/SECURITY.md §3.3): a random 256-bit cookie token,
// stored as SHA-256; idle + absolute timeouts; stricter timeouts for privileged users.
import { parseCookie } from "cookie";
import type { RequestHandler, Response } from "express";
import type { AppConfig } from "../../config/env.ts";
import type { DbClient } from "../db/database.ts";
import type { Logger } from "../logging/logger.ts";
import { DAY_MS, HOUR_MS, MINUTE_MS, type Clock } from "../time/clock.ts";
import type { Actor } from "./actor.ts";
import { randomToken, sha256Hex } from "./crypto.ts";

export const SESSION_POLICY = {
  remember: { idleMs: 14 * DAY_MS, absoluteMs: 30 * DAY_MS },
  standard: { idleMs: 12 * HOUR_MS, absoluteMs: 7 * DAY_MS },
  privileged: { idleMs: 4 * HOUR_MS, absoluteMs: 12 * HOUR_MS },
} as const;
const TOUCH_INTERVAL_MS = 5 * MINUTE_MS;
const MAX_ACTIVE_SESSIONS = 10;

export interface CreatedSession {
  id: string;
  token: string;
  csrfToken: string;
  absoluteExpiresAt: Date;
  persistent: boolean;
}

export async function createSession(
  db: DbClient,
  input: { userId: string; privileged: boolean; remember: boolean; ip: string | undefined; userAgent: string | undefined; now: Date },
): Promise<CreatedSession> {
  const policy = input.privileged ? SESSION_POLICY.privileged : input.remember ? SESSION_POLICY.remember : SESSION_POLICY.standard;
  const token = randomToken();
  const csrfToken = randomToken();
  const absoluteExpiresAt = new Date(input.now.getTime() + policy.absoluteMs);

  // Keep at most MAX_ACTIVE_SESSIONS: revoke the oldest beyond the limit.
  const active = await db.session.findMany({
    where: { userId: input.userId, revokedAt: null, absoluteExpiresAt: { gt: input.now } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  const excess = active.slice(MAX_ACTIVE_SESSIONS - 1).map((s) => s.id);
  if (excess.length) {
    await db.session.updateMany({ where: { id: { in: excess } }, data: { revokedAt: input.now, revokedReason: "limit" } });
  }

  const session = await db.session.create({
    data: {
      tokenHash: sha256Hex(token),
      csrfToken,
      userId: input.userId,
      isPrivileged: input.privileged,
      // Same clock as the timeouts: sessionMiddleware infers the policy from absoluteExpiresAt − createdAt.
      createdAt: input.now,
      lastSeenAt: input.now,
      idleExpiresAt: new Date(Math.min(input.now.getTime() + policy.idleMs, absoluteExpiresAt.getTime())),
      absoluteExpiresAt,
      ipAddress: input.ip ?? null,
      userAgent: input.userAgent?.slice(0, 255) ?? null,
    },
    select: { id: true },
  });
  return { id: session.id, token, csrfToken, absoluteExpiresAt, persistent: input.remember && !input.privileged };
}

export function setSessionCookie(res: Response, config: AppConfig, session: CreatedSession, now: Date): void {
  res.cookie(config.sessionCookieName, session.token, {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    ...(session.persistent ? { maxAge: session.absoluteExpiresAt.getTime() - now.getTime() } : {}),
  });
}

export function clearSessionCookie(res: Response, config: AppConfig): void {
  res.clearCookie(config.sessionCookieName, { httpOnly: true, secure: config.COOKIE_SECURE, sameSite: "lax", path: "/" });
}

export function readSessionToken(cookieHeader: string | undefined, config: AppConfig): string | undefined {
  if (!cookieHeader) return undefined;
  const value = parseCookie(cookieHeader)[config.sessionCookieName];
  return value && value.length >= 20 && value.length <= 128 ? value : undefined;
}

/**
 * Revocations that mean "these devices are no longer mine": the person's own "sign out everywhere else"
 * and password changes or resets. They also stop Web Push on those devices (ADR 028). Revocations for
 * a role change, a new membership or the session limit only make the person sign in again.
 */
const FORGET_PUSH_ON = new Set(["user_revoked_all", "password_changed", "password_reset"]);

export async function revokeAllSessions(db: DbClient, userId: string, reason: string, now: Date, exceptSessionId?: string) {
  if (FORGET_PUSH_ON.has(reason)) {
    await db.pushSubscription.deleteMany({
      where: { userId, ...(exceptSessionId ? { OR: [{ sessionId: null }, { sessionId: { not: exceptSessionId } }] } : {}) },
    });
  }
  return db.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: now, revokedReason: reason },
  });
}

/** Signing out of one session (the person's own sign-out, or "Odjavi uređaj"): that device's pushes stop too. */
export async function revokeSession(db: DbClient, where: { id: string; userId: string }, reason: "logout" | "user", now: Date): Promise<number> {
  const { count } = await db.session.updateMany({ where: { ...where, revokedAt: null }, data: { revokedAt: now, revokedReason: reason } });
  await db.pushSubscription.deleteMany({ where: { sessionId: where.id, userId: where.userId } });
  return count;
}

/** Loads the actor for the request from the session cookie and slides the idle timeout. */
export function sessionMiddleware(deps: { db: DbClient; config: AppConfig; clock: Clock; logger: Logger }): RequestHandler {
  const { db, config, clock } = deps;
  return async (req, res, next) => {
    const token = readSessionToken(req.headers.cookie, config);
    if (!token) return next();
    const now = clock.now();
    const session = await db.session.findUnique({
      where: { tokenHash: sha256Hex(token) },
      select: {
        id: true,
        csrfToken: true,
        isPrivileged: true,
        createdAt: true,
        lastSeenAt: true,
        idleExpiresAt: true,
        absoluteExpiresAt: true,
        revokedAt: true,
        user: {
          select: {
            id: true,
            role: true,
            status: true,
            suspendedUntil: true,
            emailVerifiedAt: true,
            displayName: true,
            mustChangePassword: true,
            memberships: {
              where: { revokedAt: null, institution: { isActive: true } },
              select: {
                id: true,
                role: true,
                departmentId: true,
                institution: { select: { id: true, slug: true, name: true, type: true, cityId: true } },
              },
            },
          },
        },
      },
    });

    const valid =
      session &&
      !session.revokedAt &&
      session.idleExpiresAt > now &&
      session.absoluteExpiresAt > now &&
      session.user.status !== "DELETED";
    if (!valid) {
      clearSessionCookie(res, config);
      res.locals.sessionExpired = true;
      return next();
    }

    if (now.getTime() - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      const lifetime = session.absoluteExpiresAt.getTime() - session.createdAt.getTime();
      const policy = session.isPrivileged
        ? SESSION_POLICY.privileged
        : lifetime > SESSION_POLICY.standard.absoluteMs
          ? SESSION_POLICY.remember
          : SESSION_POLICY.standard;
      await db.session.update({
        where: { id: session.id },
        data: {
          lastSeenAt: now,
          idleExpiresAt: new Date(Math.min(now.getTime() + policy.idleMs, session.absoluteExpiresAt.getTime())),
        },
      });
    }

    const user = session.user;
    const suspended = user.status === "SUSPENDED" && (!user.suspendedUntil || user.suspendedUntil > now);
    const memberships: Actor["memberships"] = [];
    const workerMemberships: Actor["workerMemberships"] = [];
    const leadershipMemberships: Actor["leadershipMemberships"] = [];
    for (const m of user.memberships) {
      const base = { membershipId: m.id, institutionId: m.institution.id, institutionSlug: m.institution.slug, institutionName: m.institution.name, cityId: m.institution.cityId };
      // Only OFFICER and INSTITUTION_ADMIN carry staff authority. Field workers (ADR 026) and leadership (ADR 027)
      // never enter `memberships`, which every staff check reads.
      if (m.role === "WORKER") workerMemberships.push(base);
      else if (m.role === "LEADERSHIP") leadershipMemberships.push({ ...base, institutionType: m.institution.type });
      else memberships.push({ ...base, role: m.role, departmentId: m.departmentId });
    }
    const actor: Actor = {
      userId: user.id,
      sessionId: session.id,
      role: user.role,
      status: suspended ? "SUSPENDED" : "ACTIVE",
      emailVerified: !!user.emailVerifiedAt,
      displayName: user.displayName,
      mustChangePassword: user.mustChangePassword,
      memberships,
      workerMemberships,
      leadershipMemberships,
      staffCityIds: [...new Set(memberships.map((m) => m.cityId))],
    };
    res.locals.actor = actor;
    res.locals.csrfToken = session.csrfToken;
    res.locals.sessionToken = token;
    next();
  };
}
