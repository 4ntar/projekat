// Own account: profile, password, sessions, deletion, and public profiles
// (docs/API_DESIGN.md §5.3, docs/SECURITY.md §3.3, docs/DATABASE_DESIGN.md §9).
import { meSchema, publicProfileSchema, sessionInfoSchema } from "@mojgrad/shared";
import request from "supertest";
import { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MINUTE_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createCategory, createCity, createReport, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, isClearingCookie, mailsTo, setCookieLine, signIn } from "./helpers/http.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const NEW_PASSWORD = "Novi-most-preko-Miljacke-9";
const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FIREFOX_ANDROID = "Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0";

const t = createTestApp({ TRUST_PROXY: "1" });
const COOKIE = t.config.sessionCookieName;

let city: Awaited<ReturnType<typeof createCity>>;
let inactiveCity: Awaited<ReturnType<typeof createCity>>;

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  city = await createCity(t.db, { name: "Zenica", grammar: { nom: "Zenica", gen: "Zenice", acc: "Zenicu", loc: "Zenici", gender: "f" } });
  inactiveCity = await createCity(t.db, { isActive: false });
});
beforeEach(() => t.clock.set(START));
afterAll(() => t.close());

async function signedInUser(input: Parameters<typeof createUser>[1] = {}) {
  const user = await createUser(t.db, input);
  const agent = browser(t.app);
  const session = await signIn(agent, user);
  return { user, agent, ...session };
}

const login = (user: Pick<TestUser, "email">, password: string) =>
  browser(t.app).post(`${API}/auth/login`).send({ email: user.email, password });

describe("GET /users/me", () => {
  it("requires a session", async () => {
    const res = await request(t.app).get(`${API}/users/me`);
    expectProblem(res, 401, "UNAUTHENTICATED");
    expect(res.body.detail).toBe("Potrebna je prijava.");
  });

  it("returns the private profile, never cached", async () => {
    const { user, agent } = await signedInUser({ primaryCityId: city.id });
    const res = await agent.get(`${API}/users/me`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(meSchema.parse(res.body.data)).toEqual({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: null,
      primaryCitySlug: city.slug,
      locale: "bs",
      isProfilePublic: true,
      emailVerified: true,
      createdAt: expect.any(String),
    });
  });
});

describe("PATCH /users/me", () => {
  it("updates the display name, the primary city and the profile visibility", async () => {
    const { agent, csrfToken } = await signedInUser();
    const res = await agent
      .patch(`${API}/users/me`)
      .set("X-CSRF-Token", csrfToken)
      .send({ displayName: "  Lejla Begić  ", primaryCitySlug: city.slug, isProfilePublic: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ displayName: "Lejla Begić", primaryCitySlug: city.slug, isProfilePublic: false });
    expect((await agent.get(`${API}/auth/session`)).body.data.user).toMatchObject({ displayName: "Lejla Begić", primaryCitySlug: city.slug });

    const cleared = await agent.patch(`${API}/users/me`).set("X-CSRF-Token", csrfToken).send({ primaryCitySlug: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data).toMatchObject({ displayName: "Lejla Begić", primaryCitySlug: null, isProfilePublic: false });
  });

  it("answers 422 for an unknown or inactive city and changes nothing", async () => {
    const { user, agent, csrfToken } = await signedInUser({ primaryCityId: city.id });
    for (const primaryCitySlug of ["atlantida", inactiveCity.slug]) {
      const res = await agent.patch(`${API}/users/me`).set("X-CSRF-Token", csrfToken).send({ primaryCitySlug, displayName: "Drugo Ime" });
      expectProblem(res, 422, "VALIDATION_FAILED");
      expect(res.body.errors).toEqual([{ path: "primaryCitySlug", code: "unknown_city", message: "Grad nije pronađen." }]);
    }
    const row = await t.db.user.findUniqueOrThrow({ where: { id: user.id }, select: { displayName: true, primaryCityId: true } });
    expect(row).toEqual({ displayName: user.displayName, primaryCityId: city.id });
  });

  it("rejects reserved or malformed display names, and fields that may not be changed (T-MASS)", async () => {
    const { user, agent, csrfToken } = await signedInUser();
    const patch = (body: Record<string, unknown>) => agent.patch(`${API}/users/me`).set("X-CSRF-Token", csrfToken).send(body);

    const reserved = await patch({ displayName: "Gradska uprava Zenica" });
    expectProblem(reserved, 400, "VALIDATION_FAILED");
    expect(reserved.body.errors).toEqual([
      { path: "displayName", code: "reserved", message: "Ovo ime je rezervisano. Službeni identitet imaju samo institucije." },
    ]);

    const malformed = await patch({ displayName: "<script>" });
    expectProblem(malformed, 400, "VALIDATION_FAILED");
    expect(malformed.body.errors).toEqual([
      { path: "displayName", code: "invalid_format", message: "Ime smije sadržavati slova, brojeve, razmak i znakove . ' - _" },
    ]);

    const privileged = await patch({ role: "SUPER_ADMIN", emailVerified: true });
    expectProblem(privileged, 400, "VALIDATION_FAILED");
    expect(privileged.body.errors).toEqual([{ path: "", code: "unrecognized_keys", message: "Zahtjev sadrži nepoznata polja." }]);

    const row = await t.db.user.findUniqueOrThrow({ where: { id: user.id }, select: { displayName: true, role: true } });
    expect(row).toEqual({ displayName: user.displayName, role: "CITIZEN" });
  });
});

describe("PUT /users/me/password", () => {
  it("rejects a wrong current password and a weak new one", async () => {
    const { user, agent, csrfToken } = await signedInUser();
    const put = (body: Record<string, unknown>) => agent.put(`${API}/users/me/password`).set("X-CSRF-Token", csrfToken).send(body);

    const wrong = await put({ currentPassword: "Nije-moja-lozinka-1", newPassword: NEW_PASSWORD });
    expectProblem(wrong, 400, "VALIDATION_FAILED");
    expect(wrong.body.errors).toEqual([{ path: "currentPassword", code: "wrong_password", message: "Trenutna lozinka nije tačna." }]);

    const weak = await put({ currentPassword: user.password, newPassword: "qwertyuiop" });
    expectProblem(weak, 400, "VALIDATION_FAILED");
    expect(weak.body.errors).toEqual([{ path: "newPassword", code: "weak_password", message: "Ova lozinka je previše česta. Odaberi drugu." }]);

    expect((await login(user, user.password)).status).toBe(200);
  });

  it("changes the password and signs out every other session (T-SESSION-04)", async () => {
    const user = await createUser(t.db);
    const laptop = browser(t.app);
    const phone = browser(t.app);
    const { csrfToken } = await signIn(laptop, user);
    await signIn(phone, user);

    const res = await laptop.put(`${API}/users/me/password`).set("X-CSRF-Token", csrfToken).send({ currentPassword: user.password, newPassword: NEW_PASSWORD });
    expect(res.status).toBe(204);
    expect((await laptop.get(`${API}/users/me`)).status).toBe(200);
    expectProblem(await phone.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
    expect(await t.db.session.count({ where: { userId: user.id, revokedReason: "password_changed" } })).toBe(1);

    expectProblem(await login(user, user.password), 401, "INVALID_CREDENTIALS");
    expect((await login(user, NEW_PASSWORD)).status).toBe(200);
    expect(mailsTo(t.mailer.outbox, user.email).map((m) => m.subject)).toEqual(["Lozinka je promijenjena"]);
    expect(await t.db.auditLog.count({ where: { action: "user.password_changed", entityId: user.id } })).toBe(1);
  });
});

describe("own sessions", () => {
  it("lists active sessions with a device summary and marks the current one", async () => {
    const user = await createUser(t.db);
    const laptop = browser(t.app, { userAgent: CHROME_WINDOWS });
    await signIn(laptop, user);
    t.clock.advance(MINUTE_MS);
    await signIn(browser(t.app, { userAgent: FIREFOX_ANDROID }), user);
    const signedOut = browser(t.app);
    const { csrfToken: signedOutToken } = await signIn(signedOut, user);
    expect((await signedOut.post(`${API}/auth/logout`).set("X-CSRF-Token", signedOutToken)).status).toBe(204);

    const res = await laptop.get(`${API}/users/me/sessions`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    const sessions = z.array(sessionInfoSchema).parse(res.body.data);
    // Most recently active first; revoked sessions are not listed; no IPs or raw user agents.
    expect(sessions.map(({ device, current, createdAt }) => ({ device, current, createdAt }))).toEqual([
      { device: "Firefox · Android", current: false, createdAt: new Date(Date.parse(START) + MINUTE_MS).toISOString() },
      { device: "Chrome · Windows", current: true, createdAt: START },
    ]);
  });

  it("revokes one of your own sessions, but never someone else's", async () => {
    const user = await createUser(t.db);
    const laptop = browser(t.app);
    const phone = browser(t.app);
    const { csrfToken } = await signIn(laptop, user);
    await signIn(phone, user);
    const revoke = (id: string) => laptop.delete(`${API}/users/me/sessions/${id}`).set("X-CSRF-Token", csrfToken);

    const listed = z.array(sessionInfoSchema).parse((await laptop.get(`${API}/users/me/sessions`)).body.data);
    const phoneSession = listed.find((s) => !s.current)!;
    expect((await revoke(phoneSession.id)).status).toBe(204);
    expectProblem(await phone.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
    expect((await laptop.get(`${API}/users/me/sessions`)).body.data).toHaveLength(1);
    expectProblem(await revoke(phoneSession.id), 404, "NOT_FOUND"); // already revoked

    const stranger = await signedInUser();
    const strangerSession = await t.db.session.findFirstOrThrow({ where: { userId: stranger.user.id } });
    expectProblem(await revoke(strangerSession.id), 404, "NOT_FOUND");
    expect((await stranger.agent.get(`${API}/users/me`)).status).toBe(200);

    const malformed = await revoke("nije-uuid");
    expectProblem(malformed, 400, "VALIDATION_FAILED");
    expect(malformed.body.errors).toEqual([{ path: "params.sessionId", code: "invalid_format", message: "Neispravan identifikator." }]);
  });

  it("revokes all other sessions at once", async () => {
    const user = await createUser(t.db);
    const laptop = browser(t.app);
    const others = [browser(t.app), browser(t.app)];
    const { csrfToken } = await signIn(laptop, user);
    for (const agent of others) await signIn(agent, user);

    expect((await laptop.delete(`${API}/users/me/sessions`).set("X-CSRF-Token", csrfToken)).status).toBe(204);
    for (const agent of others) expectProblem(await agent.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
    expect((await laptop.get(`${API}/users/me`)).status).toBe(200);
    expect(await t.db.session.count({ where: { userId: user.id, revokedReason: "user_revoked_all" } })).toBe(2);
    expect(await t.db.auditLog.count({ where: { action: "session.revoked_all", entityId: user.id } })).toBe(1);
  });
});

describe("DELETE /users/me", () => {
  it("requires the password and the confirmation word OBRIŠI", async () => {
    const { user, agent, csrfToken } = await signedInUser();
    const remove = (body: Record<string, unknown>) => agent.delete(`${API}/users/me`).set("X-CSRF-Token", csrfToken).send(body);

    const unconfirmed = await remove({ password: user.password });
    expectProblem(unconfirmed, 400, "VALIDATION_FAILED");
    expect(unconfirmed.body.errors).toEqual([{ path: "confirm", code: "invalid_value", message: "Upiši OBRIŠI za potvrdu." }]);
    expectProblem(await remove({ password: user.password, confirm: "obriši" }), 400, "VALIDATION_FAILED");

    const wrongPassword = await remove({ password: "Nije-moja-lozinka-1", confirm: "OBRIŠI" });
    expectProblem(wrongPassword, 400, "VALIDATION_FAILED");
    expect(wrongPassword.body.errors).toEqual([{ path: "password", code: "wrong_password", message: "Lozinka nije tačna." }]);

    expect((await t.db.user.findUniqueOrThrow({ where: { id: user.id } })).status).toBe("ACTIVE");
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);
  });

  it("anonymises the account in place and signs out everywhere", async () => {
    const user = await createUser(t.db, { primaryCityId: city.id });
    const laptop = browser(t.app);
    const phone = browser(t.app);
    const { csrfToken, cookie } = await signIn(laptop, user);
    await signIn(phone, user);
    expect((await browser(t.app).post(`${API}/auth/forgot-password`).send({ email: user.email })).status).toBe(202);
    const { passwordHash: oldHash } = await t.db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });

    const res = await laptop.delete(`${API}/users/me`).set("X-CSRF-Token", csrfToken).send({ password: user.password, confirm: "OBRIŠI" });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ data: { status: "deleted" } });
    expect(isClearingCookie(setCookieLine(res, COOKIE))).toBe(true);

    const row = await t.db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row).toMatchObject({
      email: `deleted+${user.id}@deleted.invalid`,
      displayName: "Bivši korisnik",
      status: "DELETED",
      deletedAt: new Date(START),
      isProfilePublic: false,
      primaryCityId: null,
      avatarKey: null,
    });
    expect(row.passwordHash).not.toBe(oldHash);
    expect(await t.db.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await t.db.authToken.count({ where: { userId: user.id } })).toBe(0);
    expect(await t.db.auditLog.count({ where: { action: "user.deleted", entityId: user.id } })).toBe(1);

    expectProblem(await request(t.app).get(`${API}/users/me`).set("Cookie", cookie), 401, "SESSION_EXPIRED");
    expectProblem(await phone.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
    expectProblem(await request(t.app).get(`${API}/users/${user.id}`), 404, "NOT_FOUND");
    expectProblem(await login(user, user.password), 401, "INVALID_CREDENTIALS");

    // The address is released: registering it again starts a normal verification.
    const again = await browser(t.app)
      .post(`${API}/auth/register`)
      .send({ email: user.email, password: "Plavi-tramvaj-kod-Vijecnice", displayName: "Nova Osoba", acceptTerms: true });
    expect(again.status).toBe(202);
    expect(mailsTo(t.mailer.outbox, user.email).at(-1)?.subject).toBe("Potvrdi e-mail adresu za MojGrad.ba");
  });
});

describe("GET /users/{userId}", () => {
  it("shows a public profile without private data; anonymous and hidden reports do not count (AC-PROF-02)", async () => {
    const user = await createUser(t.db, { primaryCityId: city.id, displayName: "Dino Mehić" });
    const category = await createCategory(t.db);
    const base = { cityId: city.id, categoryId: category.id, authorId: user.id };
    await createReport(t.db, base);
    await createReport(t.db, { ...base, status: "RESOLVED" });
    await createReport(t.db, { ...base, isAnonymousPublic: true });
    await createReport(t.db, { ...base, contentState: "HIDDEN" });

    const res = await request(t.app).get(`${API}/users/${user.id}`);
    expect(res.status).toBe(200);
    expect(publicProfileSchema.parse(res.body.data)).toEqual({
      id: user.id,
      displayName: "Dino Mehić",
      avatarUrl: null,
      primaryCity: { slug: city.slug, name: "Zenica" },
      joinedAt: expect.any(String),
      stats: { reportsCount: 2, resolvedReportsCount: 1, supportedInitiativesCount: 0 },
      // The resolved report is accepted and resolved; the anonymous and hidden ones earn nothing (T-REC-02).
      recognitions: [
        { key: "FIRST_STEP", level: null },
        { key: "RESOLVED_WITH_YOU", level: 1 },
      ],
    });
    expect(JSON.stringify(res.body)).not.toContain(user.email);
  });

  it("answers 404 for private, deleted and unknown profiles, and 400 for malformed ids", async () => {
    const hidden = await createUser(t.db, { isProfilePublic: false });
    const deleted = await createUser(t.db, { status: "DELETED" });
    for (const id of [hidden.id, deleted.id, "0193b6c2-6f0e-7d2a-9c1e-2b9b0e7f4a11"]) {
      const res = await request(t.app).get(`${API}/users/${id}`);
      expectProblem(res, 404, "NOT_FOUND");
      expect(res.body.detail).toBe("Profil nije dostupan.");
    }
    const malformed = await request(t.app).get(`${API}/users/nije-uuid`);
    expectProblem(malformed, 400, "VALIDATION_FAILED");
    expect(malformed.body.errors).toEqual([{ path: "params.userId", code: "invalid_format", message: "Neispravan identifikator." }]);
  });
});
