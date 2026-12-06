import { describe, expect, it } from "vitest";
import { createRateLimits, limitPoints } from "./rate-limit.ts";

const IP = "203.0.113.7";

describe("per-network rate limits (RATE_LIMIT_IP_FACTOR, docs/SECURITY.md §8)", () => {
  it("T-ABUSE-05: the factor raises only the limits keyed by network address", async () => {
    expect(limitPoints("register", 4)).toBe(20);
    expect(limitPoints("reportCreateIp", 4)).toBe(120);
    expect(limitPoints("loginAttemptsIp", 4)).toBe(120);
    // Per account and per e-mail address: unchanged.
    expect(limitPoints("reportCreate", 4)).toBe(10);
    expect(limitPoints("forgotEmail", 4)).toBe(3);
    expect(limitPoints("vote", 4)).toBe(120);

    const limits = createRateLimits({ store: "memory", globalPerMinute: 1000, ipFactor: 4 });
    for (let i = 0; i < 20; i++) await limits.consume("register", IP);
    await expect(limits.consume("register", IP)).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
    for (let i = 0; i < 10; i++) await limits.consume("reportCreate", "user-1");
    await expect(limits.consume("reportCreate", "user-1")).rejects.toMatchObject({ status: 429 });
  });

  it("T-ABUSE-05: the sign-in failure ceiling per address follows the factor", async () => {
    const limits = createRateLimits({ store: "memory", globalPerMinute: 1000, ipFactor: 2 });
    // Failures for different accounts from one address (a shared network), never the same account twice.
    for (let i = 0; i < 99; i++) await limits.login.recordFailure(IP, `person${i}@example.org`);
    await expect(limits.login.assertAllowed(IP, "someone@example.org")).resolves.toBeUndefined();
    await limits.login.recordFailure(IP, "person99@example.org");
    await expect(limits.login.assertAllowed(IP, "someone@example.org")).rejects.toMatchObject({ status: 429, code: "LOGIN_THROTTLED" });
  });

  it("T-ABUSE-05: without the factor the documented limits apply", async () => {
    const limits = createRateLimits({ store: "memory", globalPerMinute: 1000 });
    for (let i = 0; i < 5; i++) await limits.consume("register", IP);
    await expect(limits.consume("register", IP)).rejects.toMatchObject({ status: 429 });
  });
});
