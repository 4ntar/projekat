// Google sign-in (docs/SECURITY.md §3.7, TESTING.md T-OAUTH-01..07 and 11). Google's token endpoint is a local
// fake (no third-party network); the test plays the browser at Google with `fake.authorize()`.
import request, { type Agent } from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { startFakeGoogle, type FakeGoogleIdentity } from "./helpers/fake-google.ts";
import { createCity, createUser, DEFAULT_PASSWORD, uniqueEmail } from "./helpers/fixtures.ts";
import { API, APP_ORIGIN, browser, cookieAttributes, cookiePair, expectProblem, setCookieLine, tokenFromMail } from "./helpers/http.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const CLIENT_ID = "test-client.apps.googleusercontent.com";
const fake = await startFakeGoogle({ clientId: CLIENT_ID, now: () => Date.parse(START) });
const t = createTestApp({ TRUST_PROXY: "1", GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: "test-secret", GOOGLE_TOKEN_URL: fake.tokenUrl });
const off = createTestApp({ TRUST_PROXY: "1", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" });

let seq = 0;
const identity = (over: Partial<FakeGoogleIdentity> = {}): FakeGoogleIdentity => ({
  sub: `google-sub-${++seq}-${Date.now()}`,
  email: uniqueEmail("google"),
  name: "Amra Kurtović",
  given_name: "Amra",
  family_name: "Kurtović",
  ...over,
});

/** start → (the user picks an account at Google) → callback; returns the callback response. */
async function viaGoogle(agent: Agent, who: FakeGoogleIdentity, next?: string) {
  const start = await agent.get(`${API}/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  expect(start.status).toBe(302);
  const { code, state } = fake.authorize(start.headers.location as string, who);
  // Google adds parameters of its own; the callback must accept them.
  return agent.get(`${API}/auth/google/callback?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}&scope=openid%20email%20profile&authuser=0`);
}

const sessionUser = async (agent: Agent) => (await agent.get(`${API}/auth/session`)).body.data.user as { id: string; hasPassword: boolean; emailVerified: boolean; displayName: string } | null;

beforeAll(() => truncateAllTables(process.env.MIGRATOR_DATABASE_URL!));
afterAll(async () => {
  await Promise.all([t.close(), off.close(), fake.close()]);
});

describe("Google sign-in", () => {
  it("T-OAUTH-01 start redirects to Google with PKCE, state and nonce, and keeps the handshake in a scoped httpOnly cookie", async () => {
    const res = await browser(t.app).get(`${API}/auth/google/start?next=${encodeURIComponent("/sarajevo/mapa")}`);
    expect(res.status).toBe(302);
    const url = new URL(res.headers.location as string);
    expect(`${url.origin}${url.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: `${APP_ORIGIN}/api/v1/auth/google/callback`,
      response_type: "code",
      scope: "openid email profile",
      code_challenge_method: "S256",
    });
    for (const p of ["state", "nonce", "code_challenge"]) expect(url.searchParams.get(p)?.length).toBeGreaterThan(15);
    const attrs = cookieAttributes(setCookieLine(res, "mg_oauth")!);
    expect(attrs.get("path")).toBe("/api/v1/auth/google");
    expect(attrs.has("httponly")).toBe(true);
    expect(attrs.get("samesite")).toBe("Lax");

    // Not configured: no button in /meta, and the route is a 404.
    expect((await browser(off.app).get(`${API}/meta`)).body.data.googleSignIn).toBe(false);
    expect((await browser(t.app).get(`${API}/meta`)).body.data.googleSignIn).toBe(true);
    expectProblem(await browser(off.app).get(`${API}/auth/google/start`), 404, "NOT_FOUND");
  });

  it("T-OAUTH-02 a callback without the matching handshake is refused and signs nobody in", async () => {
    const agent = browser(t.app);
    const start = await agent.get(`${API}/auth/google/start`);
    const { code } = fake.authorize(start.headers.location as string, identity());
    const forged = await agent.get(`${API}/auth/google/callback?code=${code}&state=not-the-state`);
    expect(forged.status).toBe(302);
    expect(forged.headers.location).toBe(`${APP_ORIGIN}/prijavi-se?greska=google`);
    expect(await sessionUser(agent)).toBeNull();
    // A fresh browser (no handshake cookie at all) and a cancelled consent end the same way.
    const stranger = await browser(t.app).get(`${API}/auth/google/callback?code=${code}&state=x`);
    expect(stranger.headers.location).toBe(`${APP_ORIGIN}/prijavi-se?greska=google`);
    expect((await agent.get(`${API}/auth/google/callback?error=access_denied`)).headers.location).toBe(`${APP_ORIGIN}/prijavi-se?greska=google-otkazano`);
  });

  it("T-OAUTH-03 a new person chooses the suggested nickname, then gets a passwordless, verified account", async () => {
    const city = await createCity(t.db, {});
    const agent = browser(t.app);
    const who = identity();
    const cb = await viaGoogle(agent, who, "/sarajevo/prijave");
    expect(cb.headers.location).toBe(`${APP_ORIGIN}/dovrsi-prijavu?next=${encodeURIComponent("/sarajevo/prijave")}`);
    expect(await sessionUser(agent)).toBeNull();
    const pending = cookiePair(cb, "mg_google_signup");

    const info = await agent.get(`${API}/auth/google/signup`);
    expect(info.body.data).toEqual({ email: who.email, suggestedName: "Amra K." });

    expectProblem(await agent.post(`${API}/auth/google/signup`).send({ displayName: "Gradska uprava", acceptTerms: true }), 400, "VALIDATION_FAILED");
    const done = await agent.post(`${API}/auth/google/signup`).send({ displayName: "Amra iz Grbavice", primaryCitySlug: city.slug, acceptTerms: true });
    expect(done.status).toBe(201);
    expect(done.body.data.user).toMatchObject({ displayName: "Amra iz Grbavice", hasPassword: false, emailVerified: true, primaryCitySlug: city.slug });

    const row = await t.db.user.findUniqueOrThrow({ where: { email: who.email }, select: { id: true, passwordHash: true, emailVerifiedAt: true, identities: { select: { provider: true, subject: true } } } });
    expect(row.passwordHash).toBeNull();
    expect(row.emailVerifiedAt).not.toBeNull();
    expect(row.identities).toEqual([{ provider: "google", subject: who.sub }]);
    const audit = await t.db.auditLog.findFirstOrThrow({ where: { action: "user.registered", entityId: row.id } });
    expect(audit.metadata).toEqual({ provider: "google" });
    // The pending sign-up is single use: replaying its cookie from another browser finds nothing.
    const replay = await request(t.app).post(`${API}/auth/google/signup`).set("Origin", APP_ORIGIN).set("Cookie", pending).send({ displayName: "Opet ja", acceptTerms: true });
    expectProblem(replay, 404, "NOT_FOUND");
  });

  it("T-OAUTH-04 the same e-mail as a password account links to it (one account per e-mail); the password keeps working", async () => {
    const user = await createUser(t.db, { emailVerified: false });
    const agent = browser(t.app);
    const cb = await viaGoogle(agent, identity({ email: user.email }));
    expect(cb.headers.location).toBe(`${APP_ORIGIN}/gradovi`);
    expect(await sessionUser(agent)).toMatchObject({ id: user.id, hasPassword: true, emailVerified: true });
    expect(await t.db.userIdentity.count({ where: { userId: user.id, provider: "google" } })).toBe(1);
    expect(await t.db.auditLog.count({ where: { action: "user.identity_linked", entityId: user.id } })).toBe(1);
    const password = await browser(t.app).post(`${API}/auth/login`).send({ email: user.email, password: DEFAULT_PASSWORD });
    expect(password.status).toBe(200);
  });

  it("T-OAUTH-05 a returning Google user goes straight in, to the requested page; foreign next targets are ignored", async () => {
    const who = identity();
    const first = browser(t.app);
    await viaGoogle(first, who);
    await first.post(`${API}/auth/google/signup`).send({ displayName: "Vraćam se", acceptTerms: true });

    const again = await viaGoogle(browser(t.app), who, "/prijave/7");
    expect(again.headers.location).toBe(`${APP_ORIGIN}/prijave/7`);
    const evil = await viaGoogle(browser(t.app), who, "//evil.example/x");
    expect(evil.headers.location).toBe(`${APP_ORIGIN}/gradovi`);
  });

  it("T-OAUTH-06 an unverified Google e-mail and a suspended account are refused with their own reasons", async () => {
    const unverified = await viaGoogle(browser(t.app), identity({ email_verified: false }));
    expect(unverified.headers.location).toBe(`${APP_ORIGIN}/prijavi-se?greska=google-email`);

    const suspended = await createUser(t.db, { status: "SUSPENDED", suspendedUntil: new Date(Date.parse(START) + 86_400_000) });
    const agent = browser(t.app);
    const res = await viaGoogle(agent, identity({ email: suspended.email }));
    expect(res.headers.location).toBe(`${APP_ORIGIN}/prijavi-se?greska=suspendovan`);
    expect(await sessionUser(agent)).toBeNull();
  });

  it("T-OAUTH-07 a passwordless account: password sign-in fails generically, no password change, deletion by typed word removes the link", async () => {
    const who = identity();
    const agent = browser(t.app);
    await viaGoogle(agent, who);
    const done = await agent.post(`${API}/auth/google/signup`).send({ displayName: "Bez lozinke", acceptTerms: true });
    const csrf = done.body.data.csrfToken as string;

    expectProblem(await browser(t.app).post(`${API}/auth/login`).send({ email: who.email, password: "Bilo-koja-lozinka-1" }), 401, "INVALID_CREDENTIALS");
    expectProblem(await agent.put(`${API}/users/me/password`).set("X-CSRF-Token", csrf).send({ currentPassword: "x", newPassword: "Nova-sigurna-lozinka-9" }), 400, "VALIDATION_FAILED");

    const userId = done.body.data.user.id as string;
    const del = await agent.delete(`${API}/users/me`).set("X-CSRF-Token", csrf).send({ confirm: "OBRIŠI" });
    expect(del.status).toBe(202);
    expect(await t.db.userIdentity.count({ where: { userId } })).toBe(0);
  });

  it("T-OAUTH-11 a passwordless account sets a password through the reset e-mail (what Settings promises), and Google keeps working", async () => {
    const who = identity();
    const agent = browser(t.app);
    await viaGoogle(agent, who);
    expect((await agent.post(`${API}/auth/google/signup`).send({ displayName: "Bez lozinke", acceptTerms: true })).status).toBe(201);

    expect((await browser(t.app).post(`${API}/auth/forgot-password`).send({ email: who.email })).status).toBe(202);
    const token = tokenFromMail(t.mailer.outbox, who.email, "/nova-lozinka");
    const newPassword = "Nova-sigurna-lozinka-9";
    expect((await browser(t.app).post(`${API}/auth/reset-password`).send({ token, newPassword })).status).toBe(200);

    const login = await browser(t.app).post(`${API}/auth/login`).send({ email: who.email, password: newPassword });
    expect(login.status).toBe(200);
    expect(login.body.data.user.hasPassword).toBe(true);
    const again = browser(t.app);
    expect((await viaGoogle(again, who)).headers.location).toBe(`${APP_ORIGIN}/gradovi`);
    expect((await sessionUser(again))?.hasPassword).toBe(true);
  });
});
