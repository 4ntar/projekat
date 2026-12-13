// Sessions, sign-out, timeouts and CSRF / Origin defences (docs/SECURITY.md §3.3, §4).
// Test ids from docs/TESTING.md §7.
import { sessionResponseSchema } from "@mojgrad/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createCity, createInstitution, createMembership, createUser } from "./helpers/fixtures.ts";
import {
  API,
  browser,
  cookieAttributes,
  cookiePair,
  expectProblem,
  isClearingCookie,
  nextIp,
  setCookieLine,
  signIn,
} from "./helpers/http.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const at = (offsetMs: number) => new Date(Date.parse(START) + offsetMs);

const t = createTestApp({ TRUST_PROXY: "1" });
const COOKIE = t.config.sessionCookieName;

beforeAll(() => truncateAllTables(process.env.MIGRATOR_DATABASE_URL!));
beforeEach(() => t.clock.set(START));
afterAll(() => t.close());

async function signedInUser(input: Parameters<typeof createUser>[1] = {}, options: { remember?: boolean } = {}) {
  const user = await createUser(t.db, input);
  const agent = browser(t.app);
  const session = await signIn(agent, user, options);
  return { user, agent, ...session };
}

const me = (cookie: string) => request(t.app).get(`${API}/users/me`).set("Cookie", cookie);

describe("GET /auth/session", () => {
  it("answers guests with an empty session and no CSRF token", async () => {
    const res = await request(t.app).get(`${API}/auth/session`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: { user: null, memberships: [], workerMemberships: [], leadershipMemberships: [] } });
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(setCookieLine(res, COOKIE)).toBeUndefined();
  });

  it("returns the signed-in user with the session's CSRF token", async () => {
    const { user, agent, csrfToken } = await signedInUser();
    const res = await agent.get(`${API}/auth/session`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(sessionResponseSchema.parse(res.body).data).toEqual({
      user: { id: user.id, displayName: user.displayName, avatarUrl: null, role: "CITIZEN", emailVerified: true, hasPassword: true, primaryCitySlug: null, mustChangePassword: false },
      memberships: [],
      workerMemberships: [],
      leadershipMemberships: [],
      csrfToken,
    });
  });

  it("lists staff memberships; staff get the privileged policy without remember-me (T-SESSION-03)", async () => {
    const city = await createCity(t.db);
    const institution = await createInstitution(t.db, { cityId: city.id, name: "KJKP Rad" });
    const admin = await createUser(t.db, { role: "SUPER_ADMIN" });
    const officer = await createUser(t.db);
    await createMembership(t.db, { userId: officer.id, institutionId: institution.id, grantedById: admin.id });

    const agent = browser(t.app);
    const { res } = await signIn(agent, officer, { remember: true });
    expect(res.body.data.memberships).toEqual([
      { institutionSlug: institution.slug, institutionName: "KJKP Rad", citySlug: city.slug, role: "OFFICER" },
    ]);
    expect(cookieAttributes(setCookieLine(res, COOKIE)!).has("max-age")).toBe(false);
    const session = await t.db.session.findFirstOrThrow({ where: { userId: officer.id } });
    expect(session).toMatchObject({ isPrivileged: true, idleExpiresAt: at(4 * HOUR_MS), absoluteExpiresAt: at(12 * HOUR_MS) });

    t.clock.advance(4 * HOUR_MS + 1000);
    expectProblem(await agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
  });

  it("platform roles are privileged too: even an active session ends 12 hours after sign-in (T-SESSION-03)", async () => {
    const { agent } = await signedInUser({ role: "MODERATOR" });
    for (let hours = 3; hours < 12; hours += 3) {
      t.clock.advance(3 * HOUR_MS);
      expect((await agent.get(`${API}/users/me`)).status, `after ${hours} h`).toBe(200);
    }
    t.clock.advance(3 * HOUR_MS);
    expectProblem(await agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
  });
});

describe("T-AUTH-05 sign-out", () => {
  it("revokes the session and clears the cookie; the old cookie stops working", async () => {
    const { user, agent, csrfToken, cookie } = await signedInUser();
    const res = await agent.post(`${API}/auth/logout`).set("X-CSRF-Token", csrfToken);
    expect(res.status).toBe(204);
    expect(isClearingCookie(setCookieLine(res, COOKIE))).toBe(true);

    const session = await t.db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(session).toMatchObject({ revokedAt: at(0), revokedReason: "logout" });

    expect((await agent.get(`${API}/auth/session`)).body.data.user).toBeNull();
    const replayed = await me(cookie);
    expectProblem(replayed, 401, "SESSION_EXPIRED");
    expect(isClearingCookie(setCookieLine(replayed, COOKIE))).toBe(true);
    expect((await request(t.app).get(`${API}/auth/session`).set("Cookie", cookie)).body.data.user).toBeNull();
  });

  it("is a harmless no-op without a session", async () => {
    const res = await browser(t.app).post(`${API}/auth/logout`);
    expect(res.status).toBe(204);
  });
});

describe("session rotation and limits", () => {
  it("T-SESSION-06: signing in again replaces the presented session and needs its CSRF token", async () => {
    const { user, agent, csrfToken, cookie } = await signedInUser();

    const withoutToken = await agent.post(`${API}/auth/login`).send({ email: user.email, password: user.password });
    expectProblem(withoutToken, 403, "CSRF_INVALID");

    const second = await agent
      .post(`${API}/auth/login`)
      .set("X-CSRF-Token", csrfToken)
      .send({ email: user.email, password: user.password });
    expect(second.status).toBe(200);
    expect(second.body.data.csrfToken).not.toBe(csrfToken);
    expect(cookiePair(second, COOKIE)).not.toBe(cookie);

    expectProblem(await me(cookie), 401, "SESSION_EXPIRED");
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
    expect(await t.db.session.count({ where: { userId: user.id, revokedReason: "rotated" } })).toBe(1);
    expect(await t.db.session.count({ where: { userId: user.id, revokedAt: null } })).toBe(1);
  });

  it("keeps at most 10 active sessions per user and revokes the oldest", async () => {
    const user = await createUser(t.db);
    const cookies: string[] = [];
    for (let i = 0; i < 11; i++) {
      t.clock.advance(MINUTE_MS);
      cookies.push((await signIn(browser(t.app), user)).cookie);
    }
    expectProblem(await me(cookies[0]!), 401, "SESSION_EXPIRED");
    for (const cookie of cookies.slice(1)) expect((await me(cookie)).status).toBe(200);
    expect(await t.db.session.count({ where: { userId: user.id, revokedReason: "limit" } })).toBe(1);
  });
});

describe("session timeouts (T-SESSION-01/02)", () => {
  it("a standard session expires after 12 hours without activity", async () => {
    const { cookie } = await signedInUser();
    t.clock.advance(12 * HOUR_MS + 1000);

    const guest = await request(t.app).get(`${API}/auth/session`).set("Cookie", cookie);
    expect(guest.body).toEqual({ data: { user: null, memberships: [], workerMemberships: [], leadershipMemberships: [] } });
    expect(isClearingCookie(setCookieLine(guest, COOKIE))).toBe(true);

    const res = await me(cookie);
    expectProblem(res, 401, "SESSION_EXPIRED");
    expect(res.body.detail).toBe("Sesija je istekla. Prijavi se ponovo.");
  });

  it("activity slides the idle timeout, writing at most every 5 minutes", async () => {
    const { user, agent } = await signedInUser();
    const lastSeen = async () => (await t.db.session.findFirstOrThrow({ where: { userId: user.id } })).lastSeenAt;

    t.clock.advance(4 * MINUTE_MS);
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
    expect(await lastSeen()).toEqual(at(0));

    t.clock.advance(11 * HOUR_MS);
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
    const session = await t.db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(session).toMatchObject({ lastSeenAt: at(11 * HOUR_MS + 4 * MINUTE_MS), idleExpiresAt: at(23 * HOUR_MS + 4 * MINUTE_MS) });

    t.clock.advance(11 * HOUR_MS); // 22 h after sign-in: past the first idle deadline
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
  });

  it("a standard session ends 7 days after sign-in, however active", async () => {
    const { agent } = await signedInUser();
    let elapsed = 0;
    while (elapsed + 10 * HOUR_MS < 7 * DAY_MS) {
      t.clock.advance(10 * HOUR_MS);
      elapsed += 10 * HOUR_MS;
      expect((await agent.get(`${API}/users/me`)).status, `after ${elapsed / HOUR_MS} h`).toBe(200);
    }
    t.clock.advance(10 * HOUR_MS);
    expectProblem(await agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
  });

  it("remember me: active sessions last 30 days, idle ones 14", async () => {
    const active = await signedInUser({}, { remember: true });
    const idle = await signedInUser({}, { remember: true });

    t.clock.set(at(13 * DAY_MS));
    expect((await active.agent.get(`${API}/users/me`)).status).toBe(200);
    t.clock.set(at(14 * DAY_MS + 1000)); // the other session has been idle for 14 days + 1 s
    expectProblem(await idle.agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");

    t.clock.set(at(26 * DAY_MS));
    expect((await active.agent.get(`${API}/users/me`)).status).toBe(200);
    t.clock.set(at(30 * DAY_MS + 1000)); // active, but past the 30-day absolute limit
    expectProblem(await active.agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
  });

  // Regression: the policy applied when the idle timeout slides must come from the injected
  // clock alone, not from how far that clock is from the database's wall-clock time.
  it("keeps the remember-me policy when the clock is far behind real time", async () => {
    t.clock.set("2024-03-01T08:00:00.000Z");
    const { agent } = await signedInUser({}, { remember: true });
    t.clock.advance(13 * DAY_MS);
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
    t.clock.advance(13 * DAY_MS);
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
  });

  it("keeps the standard policy when the clock is far ahead of real time", async () => {
    t.clock.set("2031-03-01T08:00:00.000Z");
    const { agent } = await signedInUser();
    t.clock.advance(11 * HOUR_MS);
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
    t.clock.advance(13 * HOUR_MS); // 13 h idle after the last activity
    expectProblem(await agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
  });
});

describe("CSRF and Origin checks (SECURITY §4)", () => {
  it("T-CSRF-01: rejects an authenticated unsafe request without X-CSRF-Token and changes nothing", async () => {
    const { user, agent } = await signedInUser();
    const patch = await agent.patch(`${API}/users/me`).send({ displayName: "Novo Ime" });
    expectProblem(patch, 403, "CSRF_INVALID");
    expect(patch.body.detail).toBe("Sigurnosni token nije ispravan. Osvježi stranicu i pokušaj ponovo.");
    expectProblem(await agent.post(`${API}/auth/logout`), 403, "CSRF_INVALID");

    expect((await t.db.user.findUniqueOrThrow({ where: { id: user.id } })).displayName).toBe(user.displayName);
    expect((await agent.get(`${API}/auth/session`)).body.data.user.id).toBe(user.id);
  });

  it("T-CSRF-02/05: rejects a wrong token and another session's token", async () => {
    const a = await signedInUser();
    const b = await signedInUser();
    for (const token of ["x".repeat(43), b.csrfToken, a.csrfToken.slice(0, -1)]) {
      const res = await a.agent.patch(`${API}/users/me`).set("X-CSRF-Token", token).send({ isProfilePublic: false });
      expectProblem(res, 403, "CSRF_INVALID");
    }
    expect((await a.agent.patch(`${API}/users/me`).set("X-CSRF-Token", a.csrfToken).send({ isProfilePublic: false })).status).toBe(200);
  });

  it("T-CSRF-03: rejects a foreign Origin even with a valid token, and blocks login CSRF", async () => {
    const { user, agent, csrfToken } = await signedInUser();
    const res = await agent
      .patch(`${API}/users/me`)
      .set("Origin", "https://evil.example")
      .set("X-CSRF-Token", csrfToken)
      .send({ isProfilePublic: false });
    expectProblem(res, 403, "ORIGIN_NOT_ALLOWED");
    expect(res.body.detail).toBe(`Zahtjev nije poslan sa adrese aplikacije (${t.config.APP_ORIGIN}). Otvori MojGrad.ba preko te adrese i pokušaj ponovo.`);
    expect((await t.db.user.findUniqueOrThrow({ where: { id: user.id } })).isProfilePublic).toBe(true);

    const loginCsrf = await request(t.app)
      .post(`${API}/auth/login`)
      .set({ Origin: "https://evil.example", "X-Forwarded-For": nextIp() })
      .send({ email: user.email, password: user.password });
    expectProblem(loginCsrf, 403, "ORIGIN_NOT_ALLOWED");
    expect(setCookieLine(loginCsrf, COOKIE)).toBeUndefined();
  });

  it("T-CSRF-06: in development this computer and the local network also count as the app (127.0.0.1, a phone on the Wi-Fi); a public site never does, and outside development only APP_ORIGIN", async () => {
    const dev = createTestApp({ TRUST_PROXY: "1", NODE_ENV: "development", LOG_LEVEL: "silent" });
    const login = (app: typeof t.app, origin: string, email: string, password: string) =>
      request(app).post(`${API}/auth/login`).set({ Origin: origin, "X-Forwarded-For": nextIp() }).send({ email, password });
    try {
      // Any e-mail provider signs in: the owner read the old refusal as a Gmail/Yahoo restriction (2026-12-06).
      const cases = [
        ["http://127.0.0.1:5173", "gmail.com"],
        ["http://192.168.1.20:5173", "yahoo.com"],
        ["http://10.0.0.7:5173", "opcina-centar.ba"],
      ] as const;
      for (const [origin, domain] of cases) {
        const user = await createUser(t.db, { email: `amra.${Date.now()}.${domain.length}@${domain}` });
        expect((await login(dev.app, origin, user.email, user.password)).status).toBe(200);
      }
      const user = await createUser(t.db);
      expectProblem(await login(dev.app, "https://evil.example", user.email, user.password), 403, "ORIGIN_NOT_ALLOWED");
      expectProblem(await login(t.app, "http://192.168.1.20:5173", user.email, user.password), 403, "ORIGIN_NOT_ALLOWED");
    } finally {
      await dev.close();
    }
  });

  it("T-CSRF-04: without Origin only Sec-Fetch-Site: same-origin is accepted", async () => {
    const user = await createUser(t.db);
    const post = (headers: Record<string, string>) =>
      request(t.app)
        .post(`${API}/auth/login`)
        .set({ "X-Forwarded-For": nextIp(), ...headers })
        .send({ email: user.email, password: user.password });
    expectProblem(await post({}), 403, "ORIGIN_NOT_ALLOWED");
    expectProblem(await post({ "Sec-Fetch-Site": "cross-site" }), 403, "ORIGIN_NOT_ALLOWED");
    expectProblem(await post({ Origin: "null" }), 403, "ORIGIN_NOT_ALLOWED");
    expect((await post({ "Sec-Fetch-Site": "same-origin" })).status).toBe(200);
  });

  it("safe methods need neither an Origin nor a CSRF token", async () => {
    const { cookie } = await signedInUser();
    for (const path of ["/auth/session", "/users/me", "/users/me/sessions"]) {
      expect((await request(t.app).get(`${API}${path}`).set("Cookie", cookie)).status, path).toBe(200);
    }
  });
});
