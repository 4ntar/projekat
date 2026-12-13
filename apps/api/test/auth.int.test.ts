// Registration, e-mail verification, sign-in, brute-force protection and password reset
// (docs/API_DESIGN.md §5.2, docs/SECURITY.md §3). Test ids from docs/TESTING.md §7.
import { sessionResponseSchema, TERMS_VERSION } from "@mojgrad/shared";
import request, { type Agent } from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../src/core/auth/crypto.ts";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createCity, createUser, uniqueEmail } from "./helpers/fixtures.ts";
import {
  API,
  APP_ORIGIN,
  browser,
  cookieAttributes,
  cookiePair,
  expectProblem,
  isClearingCookie,
  mailsTo,
  nextIp,
  setCookieLine,
  signIn,
  tokenFromMail,
  withoutRequestId,
} from "./helpers/http.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const at = (offsetMs: number) => new Date(Date.parse(START) + offsetMs);

// Mail is "enabled" through the in-memory driver. TRUST_PROXY lets every client use its own IP.
const t = createTestApp({ TRUST_PROXY: "1" });
const COOKIE = t.config.sessionCookieName;

beforeAll(() => truncateAllTables(process.env.MIGRATOR_DATABASE_URL!));
beforeEach(() => t.clock.set(START));
afterAll(() => t.close());

const STRONG_PASSWORD = "Plavi-tramvaj-kod-Vijecnice";
const NEW_PASSWORD = "Novi-most-preko-Miljacke-9";
const WRONG_PASSWORD = "Pogresna-lozinka-42";

const registration = (overrides: Record<string, unknown> = {}) => ({
  email: uniqueEmail("novi"),
  password: STRONG_PASSWORD,
  displayName: "Amra Hodžić",
  acceptTerms: true,
  ...overrides,
});

const register = (body: Record<string, unknown>, app = t.app) => browser(app).post(`${API}/auth/register`).send(body);
const login = (agent: Agent, email: string, password: string) => agent.post(`${API}/auth/login`).send({ email, password });

describe("T-AUTH-01 registration", () => {
  it("rejects invalid input with Bosnian field errors (400 Problem Details)", async () => {
    const res = await register({ email: "nije-adresa", password: "kratka", displayName: "A", acceptTerms: false });
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.title).toBe("Neispravan zahtjev");
    expect(res.body.detail).toBe("Neki podaci nisu ispravni.");
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        { path: "email", code: "invalid_format", message: "Unesi ispravnu e-mail adresu." },
        { path: "password", code: "too_small", message: "Unesi najmanje 10 znakova." },
        { path: "displayName", code: "too_small", message: "Unesi najmanje 2 znaka." },
        { path: "acceptTerms", code: "invalid_value", message: "Potrebno je prihvatiti uslove korištenja i politiku privatnosti." },
      ]),
    );
    expect(res.body.errors).toHaveLength(4);
  });

  it("requires accepting the terms", async () => {
    const { acceptTerms: _omitted, ...body } = registration();
    const res = await register(body);
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.errors).toEqual([
      { path: "acceptTerms", code: "invalid_value", message: "Potrebno je prihvatiti uslove korištenja i politiku privatnosti." },
    ]);
  });

  it("T-MASS: rejects fields the client may not set", async () => {
    const res = await register(registration({ role: "SUPER_ADMIN", emailVerifiedAt: "2026-01-01T00:00:00Z" }));
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.errors).toEqual([{ path: "", code: "unrecognized_keys", message: "Zahtjev sadrži nepoznata polja." }]);
  });

  it("rejects common passwords and passwords built from the e-mail or the name (SECURITY §3.1)", async () => {
    const agent = browser(t.app);
    const cases: [Record<string, unknown>, string][] = [
      [{ password: "Password123" }, "Ova lozinka je previše česta. Odaberi drugu."],
      [{ password: "zzzzzzzzzzzzzz" }, "Lozinka ne smije biti jedan isti znak."],
      [{ email: "selma.dizdar@example.com", password: "selma.dizdar-2026" }, "Lozinka ne smije sadržavati tvoju e-mail adresu."],
      [{ displayName: "Mirsad Kovač", password: "mirsad-kovac-voli-grad" }, "Lozinka ne smije sadržavati tvoje ime."],
    ];
    for (const [overrides, message] of cases) {
      const res = await agent.post(`${API}/auth/register`).send(registration(overrides));
      expectProblem(res, 400, "VALIDATION_FAILED");
      expect(res.body.detail).toBe(message);
      expect(res.body.errors).toEqual([{ path: "password", code: "weak_password", message }]);
    }
    expect(await t.db.user.count({ where: { email: "selma.dizdar@example.com" } })).toBe(0);
  });

  it("T-MASS-04: rejects display names reserved for institutions (case, diacritics and script insensitive)", async () => {
    const agent = browser(t.app);
    for (const displayName of ["Admin Sarajevo", "Općina Centar", "Полиција Тузла"]) {
      const res = await agent.post(`${API}/auth/register`).send(registration({ displayName }));
      expectProblem(res, 400, "VALIDATION_FAILED");
      expect(res.body.errors).toEqual([
        { path: "displayName", code: "reserved", message: "Ovo ime je rezervisano. Službeni identitet imaju samo institucije." },
      ]);
    }
  });

  it("mail on: answers 202 without a session and e-mails a verification link", async () => {
    const email = uniqueEmail("nova");
    const agent = browser(t.app);
    const res = await agent.post(`${API}/auth/register`).send(registration({ email: `  ${email.toUpperCase()} ` }));
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ data: { status: "verification_sent" } });
    expect(setCookieLine(res, COOKIE)).toBeUndefined();

    // The address is stored normalised; nothing is verified yet.
    const user = await t.db.user.findUniqueOrThrow({
      where: { email },
      select: { id: true, role: true, status: true, emailVerifiedAt: true, termsVersion: true, termsAcceptedAt: true },
    });
    expect(user).toMatchObject({ role: "CITIZEN", status: "ACTIVE", emailVerifiedAt: null, termsVersion: TERMS_VERSION, termsAcceptedAt: at(0) });
    expect(await t.db.auditLog.count({ where: { action: "user.registered", entityId: user.id } })).toBe(1);

    const mails = mailsTo(t.mailer.outbox, email);
    expect(mails.map((m) => m.subject)).toEqual(["Potvrdi e-mail adresu za MojGrad.ba"]);
    const token = tokenFromMail(t.mailer.outbox, email, "/potvrda-emaila");
    // Only the hash of the e-mailed token is stored; it lives 24 hours.
    const stored = await t.db.authToken.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored).toMatchObject({ type: "EMAIL_VERIFICATION", tokenHash: sha256Hex(token), usedAt: null, expiresAt: at(DAY_MS) });

    expect((await agent.get(`${API}/auth/session`)).body.data.user).toBeNull();
  });

  it("mail on: an existing address gets the identical 202 and an 'account exists' e-mail (no enumeration, SECURITY §3.6)", async () => {
    const existing = await createUser(t.db, { displayName: "Postojeći Korisnik" });
    const fresh = await register(registration());
    const duplicate = await register(registration({ email: existing.email, displayName: "Neko Drugi" }));

    expect(duplicate.status).toBe(202);
    expect(duplicate.status).toBe(fresh.status);
    expect(duplicate.body).toEqual(fresh.body);
    expect(setCookieLine(duplicate, COOKIE)).toBeUndefined();

    // The existing account is untouched and gets a different e-mail than a new one would.
    const row = await t.db.user.findUniqueOrThrow({ where: { email: existing.email }, select: { displayName: true } });
    expect(row.displayName).toBe("Postojeći Korisnik");
    expect(await t.db.authToken.count({ where: { userId: existing.id } })).toBe(0);
    const mails = mailsTo(t.mailer.outbox, existing.email);
    expect(mails.map((m) => m.subject)).toEqual(["Već imaš nalog na MojGrad.ba"]);
    expect(mails[0]!.text).toContain(`${APP_ORIGIN}/prijavi-se`);
    expect(mails[0]!.text).toContain(`${APP_ORIGIN}/zaboravljena-lozinka`);
    expect((await login(browser(t.app), existing.email, existing.password)).status).toBe(200);
  });

  it("allows 5 attempts per hour per IP, invalid ones included (SECURITY §8)", async () => {
    const agent = browser(t.app);
    for (let i = 0; i < 5; i++) expect((await agent.post(`${API}/auth/register`).send({})).status).toBe(400);
    const res = await agent.post(`${API}/auth/register`).send(registration());
    expectProblem(res, 429, "RATE_LIMITED");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    expect(res.body.meta).toEqual({ retryAfterSeconds: Number(res.headers["retry-after"]) });
  });

  describe("without a mail driver", () => {
    const noMail = createTestApp({ TRUST_PROXY: "1", MAIL_DRIVER: "none" });
    beforeEach(() => noMail.clock.set(START));
    afterAll(() => noMail.close());

    it("answers 201 and signs the new user in", async () => {
      const city = await createCity(noMail.db, { name: "Tuzla" });
      const agent = browser(noMail.app);
      const res = await agent.post(`${API}/auth/register`).send(registration({ primaryCitySlug: city.slug }));
      expect(res.status).toBe(201);
      const { data } = sessionResponseSchema.parse(res.body);
      expect(data.user).toMatchObject({ displayName: "Amra Hodžić", role: "CITIZEN", emailVerified: true, primaryCitySlug: city.slug, avatarUrl: null });
      expect(data.memberships).toEqual([]);
      expect(data.csrfToken).toMatch(/^[\w-]{43}$/);

      const attributes = cookieAttributes(setCookieLine(res, COOKIE)!);
      expect(attributes.has("httponly")).toBe(true);
      expect(attributes.get("samesite")).toBe("Lax");
      expect(attributes.has("max-age")).toBe(false);

      const session = await agent.get(`${API}/auth/session`);
      expect(session.body.data).toMatchObject({ user: { id: data.user!.id }, csrfToken: data.csrfToken });
    });

    it("rejects an address that is already registered with 409 EMAIL_TAKEN (case-insensitive)", async () => {
      const existing = await createUser(noMail.db);
      const res = await register(registration({ email: existing.email.toUpperCase() }), noMail.app);
      expectProblem(res, 409, "EMAIL_TAKEN");
      expect(res.body.detail).toBe("Nalog s ovom e-mail adresom već postoji.");
      expect(setCookieLine(res, COOKIE)).toBeUndefined();
      expect(await noMail.db.user.count({ where: { email: existing.email } })).toBe(1);
    });
  });
});

describe("T-AUTH-02 e-mail verification", () => {
  const verify = (token: string, agent = browser(t.app)) => agent.post(`${API}/auth/verify-email`).send({ token });
  const resend = (body: Record<string, unknown>, agent = browser(t.app)) => agent.post(`${API}/auth/verify-email/resend`).send(body);

  async function registerUnverified(): Promise<{ email: string; token: string }> {
    const email = uniqueEmail("potvrda");
    expect((await register(registration({ email }))).status).toBe(202);
    return { email, token: tokenFromMail(t.mailer.outbox, email, "/potvrda-emaila") };
  }

  it("the e-mailed link verifies the address, signs the user in and works only once", async () => {
    const { email, token } = await registerUnverified();
    const agent = browser(t.app);
    const res = await verify(token, agent);
    expect(res.status).toBe(200);
    const { data } = sessionResponseSchema.parse(res.body);
    expect(data.user?.emailVerified).toBe(true);
    expect(data.csrfToken).toEqual(expect.any(String));
    expect(setCookieLine(res, COOKIE)).toBeDefined();

    const me = await agent.get(`${API}/users/me`);
    expect(me.status).toBe(200);
    expect(me.body.data).toMatchObject({ email, emailVerified: true });
    const user = await t.db.user.findUniqueOrThrow({ where: { email }, select: { id: true, emailVerifiedAt: true } });
    expect(user.emailVerifiedAt).toEqual(at(0));
    expect(await t.db.auditLog.count({ where: { action: "user.email_verified", entityId: user.id } })).toBe(1);

    const again = await verify(token);
    expectProblem(again, 400, "VALIDATION_FAILED");
    expect(again.body.detail).toBe("Link za potvrdu nije ispravan ili je istekao.");
    expect(again.body.errors).toEqual([{ path: "token", code: "invalid_token", message: "Link je istekao." }]);
    expect(setCookieLine(again, COOKIE)).toBeUndefined();
  });

  it("rejects a link older than 24 hours", async () => {
    const { email, token } = await registerUnverified();
    t.clock.advance(DAY_MS + 1000);
    expectProblem(await verify(token), 400, "VALIDATION_FAILED");
    expect((await t.db.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt).toBeNull();
  });

  it("rejects malformed tokens and tokens issued for a password reset", async () => {
    const short = await verify("abc");
    expectProblem(short, 400, "VALIDATION_FAILED");
    expect(short.body.errors).toEqual([{ path: "token", code: "too_small", message: "Unesi najmanje 20 znakova." }]);

    const user = await createUser(t.db, { emailVerified: false });
    expect((await browser(t.app).post(`${API}/auth/forgot-password`).send({ email: user.email })).status).toBe(202);
    const resetToken = tokenFromMail(t.mailer.outbox, user.email, "/nova-lozinka");
    expectProblem(await verify(resetToken), 400, "VALIDATION_FAILED");
    expect((await t.db.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt).toBeNull();
    // The reset link itself is not used up by the failed attempt.
    expect((await browser(t.app).post(`${API}/auth/reset-password`).send({ token: resetToken, newPassword: NEW_PASSWORD })).status).toBe(200);
  });

  it("resend answers 202 for unknown, unverified and verified addresses alike and only mails the unverified one", async () => {
    const unknown = uniqueEmail("niko");
    const verified = await createUser(t.db);
    const { email: unverified, token: firstToken } = await registerUnverified();

    for (const email of [unknown, verified.email, unverified]) {
      const res = await resend({ email });
      expect(res.status, email).toBe(202);
      expect(res.body).toEqual({ data: { status: "accepted" } });
    }
    expect(mailsTo(t.mailer.outbox, unknown)).toHaveLength(0);
    expect(mailsTo(t.mailer.outbox, verified.email)).toHaveLength(0);
    expect(mailsTo(t.mailer.outbox, unverified)).toHaveLength(2);

    // The newest link wins; the earlier one stops working.
    const secondToken = tokenFromMail(t.mailer.outbox, unverified, "/potvrda-emaila");
    expect(secondToken).not.toBe(firstToken);
    expectProblem(await verify(firstToken), 400, "VALIDATION_FAILED");
    expect((await verify(secondToken)).status).toBe(200);
  });

  it("resend without an address uses the signed-in account; verifying keeps that session", async () => {
    const user = await createUser(t.db, { emailVerified: false });
    const agent = browser(t.app);
    const { csrfToken, res: signedIn } = await signIn(agent, user);
    expect(signedIn.body.data.user.emailVerified).toBe(false);

    expect((await agent.post(`${API}/auth/verify-email/resend`).set("X-CSRF-Token", csrfToken).send({})).status).toBe(202);
    const token = tokenFromMail(t.mailer.outbox, user.email, "/potvrda-emaila");
    const res = await agent.post(`${API}/auth/verify-email`).set("X-CSRF-Token", csrfToken).send({ token });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ user: { id: user.id, emailVerified: true }, csrfToken });
    expect(setCookieLine(res, COOKIE)).toBeUndefined();
  });

  it("resend is rate limited the same way for registered and unknown addresses (no enumeration)", async () => {
    const { email: registered } = await registerUnverified();
    const unknown = uniqueEmail("niko");
    for (const email of [registered, unknown]) {
      const statuses: number[] = [];
      // Every attempt from another IP, as a distributed prober would send them.
      for (let i = 0; i < 4; i++) statuses.push((await resend({ email })).status);
      expect(statuses, email).toEqual([202, 202, 202, 429]);
    }
  });
});

describe("T-AUTH-03 sign-in", () => {
  it("returns the session payload with a CSRF token and sets an HttpOnly, SameSite=Lax session cookie (T-AUTH-04)", async () => {
    const user = await createUser(t.db);
    const ip = nextIp();
    const res = await login(browser(t.app, { ip, userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0" }), user.email, user.password);
    expect(res.status).toBe(200);
    const { data } = sessionResponseSchema.parse(res.body);
    expect(data.user).toEqual({ id: user.id, displayName: user.displayName, avatarUrl: null, role: "CITIZEN", emailVerified: true, primaryCitySlug: null, hasPassword: true, mustChangePassword: false });
    expect(data.memberships).toEqual([]);
    expect(data.csrfToken).toMatch(/^[\w-]{43}$/);

    // Browser-session cookie (no Max-Age/Expires), not Secure over plain http in tests.
    const attributes = cookieAttributes(setCookieLine(res, COOKIE)!);
    expect([...attributes.keys()].sort()).toEqual(["httponly", "path", "samesite"]);
    expect(attributes.get("samesite")).toBe("Lax");
    expect(attributes.get("path")).toBe("/");

    // Only the SHA-256 of the cookie token is stored (ADR-003); standard timeouts 12 h idle / 7 days absolute.
    const token = cookiePair(res, COOKIE).slice(COOKIE.length + 1);
    const session = await t.db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(session).toMatchObject({
      tokenHash: sha256Hex(token),
      csrfToken: data.csrfToken,
      isPrivileged: false,
      ipAddress: ip,
      revokedAt: null,
      idleExpiresAt: at(12 * HOUR_MS),
      absoluteExpiresAt: at(7 * DAY_MS),
    });
    expect(session.userAgent).toContain("Firefox/133.0");
    expect((await t.db.user.findUniqueOrThrow({ where: { id: user.id } })).lastLoginAt).toEqual(at(0));
  });

  it("remember me makes the cookie persistent for 30 days (SECURITY §3.3)", async () => {
    const user = await createUser(t.db);
    const res = await browser(t.app).post(`${API}/auth/login`).send({ email: user.email, password: user.password, remember: true });
    expect(res.status).toBe(200);
    const attributes = cookieAttributes(setCookieLine(res, COOKIE)!);
    expect(attributes.get("max-age")).toBe(String(30 * 24 * 3600));
    expect(attributes.has("expires")).toBe(true);
    const session = await t.db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(session).toMatchObject({ idleExpiresAt: at(14 * DAY_MS), absoluteExpiresAt: at(30 * DAY_MS) });
  });

  it("T-AUTH-04: uses the __Host- prefix and the Secure attribute when COOKIE_SECURE is on", async () => {
    const secure = createTestApp({ TRUST_PROXY: "1", COOKIE_SECURE: "true" });
    try {
      expect(secure.config.sessionCookieName).toBe("__Host-mg_session");
      const user = await createUser(secure.db);
      const res = await login(browser(secure.app), user.email, user.password);
      expect(res.status).toBe(200);
      const attributes = cookieAttributes(setCookieLine(res, "__Host-mg_session")!);
      expect(attributes.has("secure")).toBe(true);
      expect(attributes.has("httponly")).toBe(true);
      expect(attributes.has("domain")).toBe(false);
      expect(attributes.get("path")).toBe("/");
    } finally {
      await secure.close();
    }
  });

  it("T-AUTH-06/07: a wrong password and an unknown e-mail get the same generic 401", async () => {
    const user = await createUser(t.db);
    const wrong = await login(browser(t.app), user.email, WRONG_PASSWORD);
    const unknown = await login(browser(t.app), uniqueEmail("niko"), WRONG_PASSWORD);
    for (const res of [wrong, unknown]) {
      expectProblem(res, 401, "INVALID_CREDENTIALS");
      expect(res.body.detail).toBe("Neispravna e-mail adresa ili lozinka.");
      expect(setCookieLine(res, COOKIE)).toBeUndefined();
    }
    expect(withoutRequestId(wrong.body)).toEqual(withoutRequestId(unknown.body));
    expect(await t.db.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it("validates the request body", async () => {
    const res = await browser(t.app).post(`${API}/auth/login`).send({ email: "ana@example.com", password: "" });
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.errors).toEqual([{ path: "password", code: "too_small", message: "Unesi lozinku." }]);
  });

  it("blocks suspended accounts with 403 ACCOUNT_SUSPENDED, but only after a correct password", async () => {
    const suspended = await createUser(t.db, { status: "SUSPENDED", suspendedUntil: at(DAY_MS) });
    const indefinitely = await createUser(t.db, { status: "SUSPENDED", suspendedUntil: null });
    for (const user of [suspended, indefinitely]) {
      const res = await login(browser(t.app), user.email, user.password);
      expectProblem(res, 403, "ACCOUNT_SUSPENDED");
      expect(res.body.detail).toBe("Tvoj nalog je privremeno suspendovan.");
      expect(setCookieLine(res, COOKIE)).toBeUndefined();
    }
    expect(await t.db.session.count({ where: { userId: { in: [suspended.id, indefinitely.id] } } })).toBe(0);
    // A wrong password does not reveal the suspension.
    expectProblem(await login(browser(t.app), suspended.email, WRONG_PASSWORD), 401, "INVALID_CREDENTIALS");
  });

  it("lifts an expired suspension on the next sign-in", async () => {
    const user = await createUser(t.db, { status: "SUSPENDED", suspendedUntil: at(-MINUTE_MS) });
    expect((await login(browser(t.app), user.email, user.password)).status).toBe(200);
    const row = await t.db.user.findUniqueOrThrow({ where: { id: user.id }, select: { status: true, suspendedUntil: true } });
    expect(row).toEqual({ status: "ACTIVE", suspendedUntil: null });
  });

  it("locks a user suspended mid-session out of account routes, but still lets them sign out", async () => {
    const user = await createUser(t.db);
    const agent = browser(t.app);
    const { csrfToken, cookie } = await signIn(agent, user);
    await t.db.user.update({ where: { id: user.id }, data: { status: "SUSPENDED", suspendedUntil: at(DAY_MS) } });

    expectProblem(await agent.get(`${API}/users/me`), 403, "ACCOUNT_SUSPENDED");
    const out = await agent.post(`${API}/auth/logout`).set("X-CSRF-Token", csrfToken);
    expect(out.status).toBe(204);
    expect(isClearingCookie(setCookieLine(out, COOKIE))).toBe(true);
    expect((await t.db.session.findFirstOrThrow({ where: { userId: user.id } })).revokedReason).toBe("logout");
    // The cookie is dead even if the browser kept it.
    expect((await request(t.app).get(`${API}/auth/session`).set("Cookie", cookie)).body.data.user).toBeNull();
  });
});

describe("T-AUTH-08 brute-force protection (SECURITY §3.5)", () => {
  it("blocks (IP, e-mail) for a minute after 5 consecutive failures, with Retry-After; no hard lockout", async () => {
    const user = await createUser(t.db);
    const ip = nextIp();
    const agent = browser(t.app, { ip });
    for (let i = 1; i <= 5; i++) expectProblem(await login(agent, user.email, `${WRONG_PASSWORD}-${i}`), 401, "INVALID_CREDENTIALS");

    const blocked = await login(agent, user.email, user.password);
    expectProblem(blocked, 429, "LOGIN_THROTTLED");
    expect(blocked.body.detail).toBe("Previše neuspješnih pokušaja. Pokušaj ponovo kasnije.");
    const retryAfter = Number(blocked.headers["retry-after"]);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect(blocked.body.meta).toEqual({ retryAfterSeconds: retryAfter });
    expect(setCookieLine(blocked, COOKIE)).toBeUndefined();

    // The owner can still sign in from another IP, and this IP can still sign in to other accounts.
    expect((await login(browser(t.app), user.email, user.password)).status).toBe(200);
    const other = await createUser(t.db);
    expect((await login(browser(t.app, { ip }), other.email, other.password)).status).toBe(200);
  });

  it("escalates the block to 15 minutes after 10 failures and to 1 hour after 20", async () => {
    const user = await createUser(t.db);
    const ip = nextIp();
    for (let i = 1; i <= 5; i++) await login(browser(t.app, { ip }), user.email, `${WRONG_PASSWORD}-${i}`);
    // Later failures would arrive after each block ends; the limiter runs on real time, so record them directly.
    const fail = async (times: number) => {
      for (let i = 0; i < times; i++) await t.rateLimits.login.recordFailure(ip, user.email);
    };

    await fail(5);
    const after10 = await login(browser(t.app, { ip }), user.email, user.password);
    expectProblem(after10, 429, "LOGIN_THROTTLED");
    expect(Number(after10.headers["retry-after"])).toBeGreaterThan(60);
    expect(Number(after10.headers["retry-after"])).toBeLessThanOrEqual(15 * 60);

    await fail(10);
    const after20 = await login(browser(t.app, { ip }), user.email, user.password);
    expectProblem(after20, 429, "LOGIN_THROTTLED");
    expect(Number(after20.headers["retry-after"])).toBeGreaterThan(15 * 60);
    expect(Number(after20.headers["retry-after"])).toBeLessThanOrEqual(60 * 60);
  });

  it("resets the consecutive-failure count after a successful sign-in", async () => {
    const user = await createUser(t.db);
    const ip = nextIp();
    const attempt = (password: string) => login(browser(t.app, { ip }), user.email, password);
    for (let round = 0; round < 2; round++) {
      for (let i = 1; i <= 4; i++) expectProblem(await attempt(`${WRONG_PASSWORD}-${i}`), 401, "INVALID_CREDENTIALS");
      expect((await attempt(user.password)).status).toBe(200);
    }
  });

  it("allows at most 30 sign-in attempts per minute from one IP", async () => {
    const ip = nextIp();
    for (let i = 0; i < 30; i++) {
      expectProblem(await login(browser(t.app, { ip }), uniqueEmail("proba"), WRONG_PASSWORD), 401, "INVALID_CREDENTIALS");
    }
    const res = await login(browser(t.app, { ip }), uniqueEmail("proba"), WRONG_PASSWORD);
    expectProblem(res, 429, "LOGIN_THROTTLED");
    expect(Number(res.headers["retry-after"])).toBeLessThanOrEqual(60);
  });

  it("blocks an IP after 50 failed sign-ins within an hour, whatever the accounts", async () => {
    const ip = nextIp();
    for (let i = 0; i < 50; i++) await t.rateLimits.login.recordFailure(ip, `sonda${i}@example.com`);
    const user = await createUser(t.db);
    const res = await login(browser(t.app, { ip }), user.email, user.password);
    expectProblem(res, 429, "LOGIN_THROTTLED");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(60);
    expect(Number(res.headers["retry-after"])).toBeLessThanOrEqual(60 * 60);
  });
});

describe("password reset (SECURITY §3.4)", () => {
  const forgot = (email: string) => browser(t.app).post(`${API}/auth/forgot-password`).send({ email });
  const reset = (token: string, newPassword = NEW_PASSWORD, agent = browser(t.app)) =>
    agent.post(`${API}/auth/reset-password`).send({ token, newPassword });

  async function resetLink(email: string): Promise<string> {
    expect((await forgot(email)).status).toBe(202);
    return tokenFromMail(t.mailer.outbox, email, "/nova-lozinka");
  }

  it("forgot-password always answers 202 and only e-mails existing accounts (no enumeration)", async () => {
    const user = await createUser(t.db);
    const unknown = uniqueEmail("niko");
    const known = await forgot(user.email);
    const missing = await forgot(unknown);
    for (const res of [known, missing]) {
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ data: { status: "accepted" } });
    }
    expect(mailsTo(t.mailer.outbox, unknown)).toHaveLength(0);
    expect(mailsTo(t.mailer.outbox, user.email).map((m) => m.subject)).toEqual(["Postavi novu lozinku za MojGrad.ba"]);
    const token = tokenFromMail(t.mailer.outbox, user.email, "/nova-lozinka");
    const stored = await t.db.authToken.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored).toMatchObject({ type: "PASSWORD_RESET", tokenHash: sha256Hex(token), usedAt: null, expiresAt: at(30 * MINUTE_MS) });
  });

  it("a valid link sets the new password, revokes every session, signs in and works only once", async () => {
    const user = await createUser(t.db);
    const laptop = browser(t.app);
    const phone = browser(t.app);
    await signIn(laptop, user);
    await signIn(phone, user);
    const token = await resetLink(user.email);

    const agent = browser(t.app);
    const res = await reset(token, NEW_PASSWORD, agent);
    expect(res.status).toBe(200);
    const { data } = sessionResponseSchema.parse(res.body);
    expect(data.user?.id).toBe(user.id);
    expect(data.csrfToken).toEqual(expect.any(String));
    expect((await agent.get(`${API}/users/me`)).status).toBe(200);

    for (const other of [laptop, phone]) expectProblem(await other.get(`${API}/users/me`), 401, "SESSION_EXPIRED");
    const revoked = await t.db.session.findMany({ where: { userId: user.id, revokedAt: { not: null } }, select: { revokedReason: true } });
    expect(revoked.map((s) => s.revokedReason)).toEqual(["password_reset", "password_reset"]);

    expectProblem(await login(browser(t.app), user.email, user.password), 401, "INVALID_CREDENTIALS");
    expect((await login(browser(t.app), user.email, NEW_PASSWORD)).status).toBe(200);

    const again = await reset(token, "Jos-jedna-nova-lozinka-1");
    expectProblem(again, 400, "VALIDATION_FAILED");
    expect(again.body.detail).toBe("Link za novu lozinku nije ispravan ili je istekao.");
    expect(again.body.errors).toEqual([{ path: "token", code: "invalid_token", message: "Link je istekao." }]);

    expect(mailsTo(t.mailer.outbox, user.email).map((m) => m.subject)).toEqual(["Postavi novu lozinku za MojGrad.ba", "Lozinka je promijenjena"]);
    expect(await t.db.auditLog.count({ where: { action: "user.password_reset", entityId: user.id } })).toBe(1);
  });

  it("rejects a link older than 30 minutes and keeps the old password", async () => {
    const user = await createUser(t.db);
    const token = await resetLink(user.email);
    t.clock.advance(30 * MINUTE_MS + 1000);
    const res = await reset(token);
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.errors).toEqual([{ path: "token", code: "invalid_token", message: "Link je istekao." }]);
    expect((await login(browser(t.app), user.email, user.password)).status).toBe(200);
  });

  it("rejects a weak new password without using up the link", async () => {
    const user = await createUser(t.db);
    const token = await resetLink(user.email);
    const weak = await reset(token, "lozinka12345");
    expectProblem(weak, 400, "VALIDATION_FAILED");
    expect(weak.body.errors).toEqual([{ path: "newPassword", code: "weak_password", message: "Ova lozinka je previše česta. Odaberi drugu." }]);
    expect((await reset(token)).status).toBe(200);
  });

  it("a newer request invalidates the older link", async () => {
    const user = await createUser(t.db);
    const first = await resetLink(user.email);
    const second = await resetLink(user.email);
    expect(second).not.toBe(first);
    expectProblem(await reset(first), 400, "VALIDATION_FAILED");
    expect((await reset(second)).status).toBe(200);
  });

  it("rejects unknown tokens", async () => {
    const res = await reset("x".repeat(43));
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.errors).toEqual([{ path: "token", code: "invalid_token", message: "Link je istekao." }]);
  });

  it("is rate limited per address (3 per hour), unknown addresses included", async () => {
    const user = await createUser(t.db);
    for (const email of [user.email, uniqueEmail("niko")]) {
      const statuses: number[] = [];
      for (let i = 0; i < 4; i++) statuses.push((await forgot(email)).status);
      expect(statuses, email).toEqual([202, 202, 202, 429]);
    }
  });
});
