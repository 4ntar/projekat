// The Postgres rate-limit store (docs/SECURITY.md §8) against the real test database.
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { createRateLimits, prepareRateLimitStore } from "../src/core/security/rate-limit.ts";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
afterAll(() => pool.end());

describe("Postgres rate-limit store", () => {
  it("T-ABUSE-06: the shared table is created once at startup, also when several processes start together", async () => {
    // A fresh database, as on a first deploy or after a restore.
    await pool.query("DROP TABLE IF EXISTS ratelimit.limits");
    await Promise.all(Array.from({ length: 6 }, () => prepareRateLimitStore(pool)));

    const limits = createRateLimits({ store: "postgres", pool, globalPerMinute: 1000 });
    const ip = "198.51.100.23";
    for (let i = 0; i < 5; i++) await limits.consume("register", ip);
    await expect(limits.consume("register", ip)).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
    const { rows } = await pool.query<{ points: number }>("SELECT points FROM ratelimit.limits WHERE key = $1", [`register:${ip}`]);
    expect(rows).toEqual([{ points: 6 }]);
  });
});
