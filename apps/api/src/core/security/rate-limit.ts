// Rate limits and brute-force protection (docs/SECURITY.md §3.5, §8). Durable counters live in
// PostgreSQL schema "ratelimit" (outside Prisma's schema); tests use the in-memory store.
import type { RequestHandler, Request } from "express";
import type pg from "pg";
import { RateLimiterMemory, RateLimiterPostgres, RateLimiterRes, type RateLimiterAbstract } from "rate-limiter-flexible";
import { tooManyRequests } from "../errors/app-error.ts";

const HOUR = 3600;
const DAY = 24 * HOUR;

// name → points per duration (seconds)
const LIMITS = {
  loginAttemptsIp: { points: 30, duration: 60 },
  loginFailuresIp: { points: 50, duration: HOUR },
  register: { points: 5, duration: HOUR },
  forgotEmail: { points: 3, duration: HOUR },
  forgotIp: { points: 10, duration: HOUR },
  resendVerification: { points: 3, duration: HOUR },
  reportCreate: { points: 10, duration: DAY },
  reportCreateIp: { points: 30, duration: DAY },
  upload: { points: 40, duration: HOUR },
  comment: { points: 30, duration: HOUR },
  vote: { points: 120, duration: HOUR },
  flag: { points: 20, duration: DAY },
  initiativeCreate: { points: 5, duration: DAY },
  initiativeUpdate: { points: 30, duration: DAY },
  feedback: { points: 10, duration: DAY },
  geocode: { points: 20, duration: 60 },
  csvExport: { points: 10, duration: HOUR },
  workerInvite: { points: 30, duration: DAY },
  invitationToken: { points: 30, duration: HOUR },
  pushSubscribe: { points: 30, duration: HOUR },
  pushTest: { points: 10, duration: HOUR },
} as const;
export type LimitName = keyof typeof LIMITS;

/**
 * Limits keyed by network address alone. Many people can share one address (school Wi-Fi, carrier NAT),
 * so RATE_LIMIT_IP_FACTOR raises these for an event such as a presentation (docs/OPERATIONS.md §5).
 * Limits per account or per e-mail address never change.
 */
const PER_NETWORK: ReadonlySet<LimitName> = new Set(["loginAttemptsIp", "loginFailuresIp", "register", "forgotIp", "reportCreateIp"]);

/** Points per window for a limit, with the per-network factor applied. */
export function limitPoints(name: LimitName, ipFactor = 1): number {
  return PER_NETWORK.has(name) ? LIMITS[name].points * ipFactor : LIMITS[name].points;
}

export interface RateLimits {
  /** Consumes one point; throws 429 with Retry-After when exhausted. */
  consume(name: LimitName, key: string): Promise<void>;
  middleware(name: LimitName, key: (req: Request) => string | undefined): RequestHandler;
  global: RequestHandler;
  login: {
    assertAllowed(ip: string, email: string): Promise<void>;
    recordFailure(ip: string, email: string): Promise<void>;
    recordSuccess(ip: string, email: string): Promise<void>;
  };
}

/** The one table every Postgres limiter shares (schema "ratelimit", outside Prisma's). */
const PG_TABLE = { schemaName: "ratelimit", tableName: "limits" } as const;

/**
 * Creates the shared table once, before any limiter uses it. Left to the limiters, each would run
 * CREATE TABLE IF NOT EXISTS at the same moment, which Postgres does not serialise: the losers fail
 * with 42710 (type already exists) or 42P07 (relation already exists). The library only expects
 * 23505, so the process crashed (seen on a restored database; in a probe of 20 cold starts with
 * 19 limiters each, 4 of the 380 table creations failed).
 * Call it at startup whenever the store is "postgres".
 */
export async function prepareRateLimitStore(pool: pg.Pool): Promise<void> {
  try {
    await new Promise<void>((resolve, reject) => {
      new RateLimiterPostgres(
        { storeClient: pool, storeType: "pool", ...PG_TABLE, keyPrefix: "setup", points: 1, duration: 1, clearExpiredByTimeout: false },
        (err?: Error) => (err ? reject(err) : resolve()),
      );
    });
  } catch (err) {
    // Another process created the table at the same moment.
    const code = (err as { code?: string }).code;
    if (code !== "42710" && code !== "42P07") throw err;
  }
}

/** With the "postgres" store, await prepareRateLimitStore first: the limiters assume the table exists. */
export function createRateLimits(options: { store: "memory" | "postgres"; pool?: pg.Pool; globalPerMinute: number; ipFactor?: number }): RateLimits {
  const ipFactor = options.ipFactor ?? 1;
  const make = (keyPrefix: string, points: number, duration: number): RateLimiterAbstract =>
    options.store === "postgres" && options.pool
      ? new RateLimiterPostgres({
          storeClient: options.pool,
          storeType: "pool",
          ...PG_TABLE,
          tableCreated: true,
          keyPrefix,
          points,
          duration,
        })
      : new RateLimiterMemory({ keyPrefix, points, duration });

  const limiters = Object.fromEntries(
    Object.entries(LIMITS).map(([name, l]) => [name, make(name, limitPoints(name as LimitName, ipFactor), l.duration)]),
  ) as Record<LimitName, RateLimiterAbstract>;
  // Global per-IP limit stays in memory: it protects this process, not a business rule.
  const globalLimiter = new RateLimiterMemory({ keyPrefix: "global", points: options.globalPerMinute, duration: 60 });
  // Consecutive login failures per (ip, e-mail) with escalating blocks. No hard account lockout.
  const loginFailCounter = make("loginFail", 10_000, DAY);
  const loginBlocker = make("loginBlock", 1, 1);

  const consumeOrThrow = async (limiter: RateLimiterAbstract, key: string, code: "RATE_LIMITED" | "LOGIN_THROTTLED" = "RATE_LIMITED") => {
    try {
      await limiter.consume(key);
    } catch (err) {
      if (err instanceof RateLimiterRes) throw tooManyRequests(code, err.msBeforeNext / 1000);
      throw err;
    }
  };

  const ipEmail = (ip: string, email: string) => `${ip}|${email.toLowerCase()}`;

  return {
    consume: (name, key) => consumeOrThrow(limiters[name], key),
    middleware: (name, keyFn) => async (req, _res, next) => {
      const key = keyFn(req);
      if (key) await consumeOrThrow(limiters[name], key);
      next();
    },
    global: async (req, _res, next) => {
      await consumeOrThrow(globalLimiter, req.ip ?? "unknown");
      next();
    },
    login: {
      async assertAllowed(ip, email) {
        await consumeOrThrow(limiters.loginAttemptsIp, ip, "LOGIN_THROTTLED");
        const [blocked, ipFailures] = await Promise.all([loginBlocker.get(ipEmail(ip, email)), limiters.loginFailuresIp.get(ip)]);
        if (blocked && blocked.consumedPoints > 1) throw tooManyRequests("LOGIN_THROTTLED", blocked.msBeforeNext / 1000, "Previše neuspješnih pokušaja. Pokušaj ponovo kasnije.");
        if (ipFailures && ipFailures.consumedPoints >= limitPoints("loginFailuresIp", ipFactor)) {
          throw tooManyRequests("LOGIN_THROTTLED", ipFailures.msBeforeNext / 1000, "Previše neuspješnih pokušaja. Pokušaj ponovo kasnije.");
        }
      },
      async recordFailure(ip, email) {
        const key = ipEmail(ip, email);
        const res = await loginFailCounter.consume(key).catch((r: unknown) => (r instanceof RateLimiterRes ? r : null));
        await limiters.loginFailuresIp.penalty(ip, 1);
        const n = res?.consumedPoints ?? 0;
        const blockSeconds = n >= 20 ? HOUR : n >= 10 ? 15 * 60 : n >= 5 ? 60 : 0;
        if (blockSeconds) await loginBlocker.block(key, blockSeconds);
      },
      async recordSuccess(ip, email) {
        const key = ipEmail(ip, email);
        await Promise.all([loginFailCounter.delete(key), loginBlocker.delete(key)]);
      },
    },
  };
}
