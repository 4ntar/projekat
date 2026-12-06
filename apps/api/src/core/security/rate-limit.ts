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
} as const;
export type LimitName = keyof typeof LIMITS;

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

export function createRateLimits(options: { store: "memory" | "postgres"; pool?: pg.Pool; globalPerMinute: number }): RateLimits {
  const make = (keyPrefix: string, points: number, duration: number): RateLimiterAbstract =>
    options.store === "postgres" && options.pool
      ? new RateLimiterPostgres({
          storeClient: options.pool,
          storeType: "pool",
          schemaName: "ratelimit",
          tableName: "limits",
          keyPrefix,
          points,
          duration,
        })
      : new RateLimiterMemory({ keyPrefix, points, duration });

  const limiters = Object.fromEntries(
    Object.entries(LIMITS).map(([name, l]) => [name, make(name, l.points, l.duration)]),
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
        if (ipFailures && ipFailures.consumedPoints >= LIMITS.loginFailuresIp.points) {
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
