// Worker accounts made by the municipality (Phase 15.3, ARCHITECTURE ADR 030): making one (T-WACC-01), who may and
// for which address (T-WACC-02), nothing but the first-password step before it (T-WACC-03; the route × actor matrix
// checks every route with its `firstSignIn` archetype), choosing the own password (T-WACC-04), the temporary password's
// 7 days (T-WACC-05), a new temporary password (T-WACC-06), removal (T-WACC-07) and the table's CHECKs (T-WACC-08).
import { institutionWorkersSchema, sessionResponseSchema, workerAccountCredentialsSchema } from "@mojgrad/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAY_MS, HOUR_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, mailsTo, signIn } from "./helpers/http.ts";
import { createCityAt, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-12-13T09:00:00.000Z";
const t = createTestApp({ TRUST_PROXY: "1" });
const TEMPORARY = /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/;
const NEW_PASSWORD = "Zeleni-kamion-7";

const w = {} as {
  inst: { id: string; slug: string; name: string };
  other: { id: string; slug: string; name: string };
  superAdmin: TestUser;
  admin: TestUser;
  officer: TestUser;
  adminOther: TestUser;
  citizen: TestUser;
};

type Client = Awaited<ReturnType<typeof clientFor>>;
async function clientFor(credentials: { email: string; password: string }, options: { remember?: boolean } = {}) {
  const agent = browser(t.app);
  const s = await signIn(agent, credentials, options);
  const csrf = <R extends ReturnType<typeof agent.post>>(req: R) => req.set("X-CSRF-Token", s.csrfToken);
  return {
    login: s.res,
    get: (p: string) => agent.get(`${API}${p}`),
    post: (p: string, body?: object) => csrf(agent.post(`${API}${p}`)).send(body ?? {}),
    put: (p: string, body?: object) => csrf(agent.put(`${API}${p}`)).send(body ?? {}),
    del: (p: string) => csrf(agent.delete(`${API}${p}`)),
  };
}
const clients = new Map<string, Client>();
async function as(user: TestUser): Promise<Client> {
  let c = clients.get(user.id);
  if (!c) {
    c = await clientFor(user);
    clients.set(user.id, c);
  }
  return c;
}

let seq = 0;
const newEmail = () => `radnik.${++seq}@primjer.ba`;

/** The admin makes an account; returns the answer's sign-in details. */
async function makeAccount(over: { displayName?: string; email?: string } = {}) {
  const res = await (await as(w.admin)).post(`/institutions/${w.inst.slug}/worker-accounts`, { displayName: "Radnik Senad", email: newEmail(), ...over });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return workerAccountCredentialsSchema.parse(res.body.data);
}
const userByEmail = (email: string) => t.db.user.findUniqueOrThrow({ where: { email } });
const auditOf = (action: string, entityId: string) => t.db.auditLog.findMany({ where: { action, entityId } });
const workersAs = async (user: TestUser) => institutionWorkersSchema.parse((await (await as(user)).get(`/institutions/${w.inst.slug}/workers`)).body.data);

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  t.clock.set(START);
  const db = t.db;
  const sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.inst = await createInstitution(db, { cityId: sarajevo.id, name: "Općinske službe Centar" });
  w.other = await createInstitution(db, { cityId: sarajevo.id, name: "Komunalna služba Sarajevo" });
  w.superAdmin = await createUser(db, { role: "SUPER_ADMIN", displayName: "Super Admin" });
  w.admin = await createUser(db, { displayName: "Admin Centar" });
  w.officer = await createUser(db, { displayName: "Službenica Centar" });
  w.adminOther = await createUser(db, { displayName: "Admin Komunalne" });
  w.citizen = await createUser(db, { displayName: "Komšinica" });
  await createMembership(db, { userId: w.admin.id, institutionId: w.inst.id, grantedById: w.superAdmin.id, role: "INSTITUTION_ADMIN" });
  await createMembership(db, { userId: w.officer.id, institutionId: w.inst.id, grantedById: w.superAdmin.id, role: "OFFICER" });
  await createMembership(db, { userId: w.adminOther.id, institutionId: w.other.id, grantedById: w.superAdmin.id, role: "INSTITUTION_ADMIN" });
});
// Staff sessions last hours (SECURITY.md §3.4): each test signs in afresh at START.
beforeEach(() => {
  t.clock.set(START);
  clients.clear();
});
afterAll(async () => {
  await t.close();
});

describe("T-WACC-01 an institution admin makes a field worker's account", () => {
  it("answers the temporary password once and keeps only its hash; the account awaits its first sign-in", async () => {
    const email = newEmail();
    // An open invitation to the same address is not needed any more.
    expect((await (await as(w.admin)).post(`/institutions/${w.inst.slug}/worker-invitations`, { email })).status).toBe(201);
    const res = await (await as(w.admin)).post(`/institutions/${w.inst.slug}/worker-accounts`, { displayName: "  Radnik Senad ", email: email.toUpperCase() });
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    expect(res.headers["cache-control"]).toContain("no-store");
    const made = workerAccountCredentialsSchema.parse(res.body.data);
    expect(made).toMatchObject({ displayName: "Radnik Senad", email, expiresAt: new Date(Date.parse(START) + 7 * DAY_MS).toISOString() });
    expect(made.temporaryPassword).toMatch(TEMPORARY);

    const user = await userByEmail(email);
    expect(user).toMatchObject({
      mustChangePassword: true,
      temporaryPasswordExpiresAt: new Date(made.expiresAt),
      provisionedByInstitutionId: w.inst.id,
      termsVersion: null,
      termsAcceptedAt: null,
      emailVerifiedAt: null,
      role: "CITIZEN",
      status: "ACTIVE",
    });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.passwordHash).not.toContain(made.temporaryPassword);
    expect(await t.db.institutionMembership.findUniqueOrThrow({ where: { id: made.membershipId } })).toMatchObject({
      userId: user.id,
      institutionId: w.inst.id,
      role: "WORKER",
      grantedById: w.admin.id,
      revokedAt: null,
    });
    expect(await t.db.workerInvitation.count({ where: { email, revokedAt: null } })).toBe(0);
    const [audit] = await auditOf("worker.account_created", user.id);
    expect(audit?.metadata).toEqual({ membershipId: made.membershipId, withdrewOpenInvitation: true });
    expect(JSON.stringify(audit)).not.toContain(made.temporaryPassword);
    // Nothing is e-mailed: the admin gives the password in person.
    expect(mailsTo(t.mailer.outbox, email).filter((m) => m.text.includes(made.temporaryPassword))).toEqual([]);

    // The admin sees the sign-in address and the temporary password's state; officers see only the worker.
    const forAdmin = (await workersAs(w.admin)).workers.find((x) => x.membershipId === made.membershipId);
    expect(forAdmin?.madeAccount).toEqual({ email, awaitingFirstSignIn: true, temporaryPasswordExpiresAt: made.expiresAt, temporaryPasswordExpired: false });
    expect((await workersAs(w.officer)).workers.find((x) => x.membershipId === made.membershipId)?.madeAccount).toBeNull();
  });
});

describe("T-WACC-02 only the institution's admin, and only for an address without an account", () => {
  it("refuses officers, other institutions' admins and citizens", async () => {
    const body = { displayName: "Radnik Edin", email: newEmail() };
    expectProblem(await (await as(w.officer)).post(`/institutions/${w.inst.slug}/worker-accounts`, body), 403, "FORBIDDEN");
    expectProblem(await (await as(w.adminOther)).post(`/institutions/${w.inst.slug}/worker-accounts`, body), 403, "FORBIDDEN");
    expectProblem(await (await as(w.citizen)).post(`/institutions/${w.inst.slug}/worker-accounts`, body), 403, "FORBIDDEN");
    expect(await t.db.user.count({ where: { email: body.email } })).toBe(0);
  });

  it("refuses an address that has an account (send an invitation instead), a reserved name and unknown fields", async () => {
    const before = await t.db.user.count();
    const taken = await (await as(w.admin)).post(`/institutions/${w.inst.slug}/worker-accounts`, { displayName: "Radnik Haris", email: w.citizen.email });
    expectProblem(taken, 409, "EMAIL_TAKEN");
    expect(taken.body.detail).toContain("pozivnicu");
    expectProblem(await (await as(w.admin)).post(`/institutions/${w.inst.slug}/worker-accounts`, { displayName: "Općina Centar", email: newEmail() }), 400, "VALIDATION_FAILED");
    expectProblem(
      await (await as(w.admin)).post(`/institutions/${w.inst.slug}/worker-accounts`, { displayName: "Radnik Haris", email: newEmail(), password: "x" }),
      400,
      "VALIDATION_FAILED",
    );
    expect(await t.db.user.count()).toBe(before);
    expect(await t.db.institutionMembership.count({ where: { user: { email: w.citizen.email } } })).toBe(0);
  });

  it("makes one account when two requests race for one address", async () => {
    const body = { displayName: "Radnica Lejla", email: newEmail() };
    const admin = await as(w.admin);
    const [a, b] = await Promise.all([admin.post(`/institutions/${w.inst.slug}/worker-accounts`, body), admin.post(`/institutions/${w.inst.slug}/worker-accounts`, body)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await t.db.user.count({ where: { email: body.email } })).toBe(1);
    expect(await t.db.institutionMembership.count({ where: { user: { email: body.email } } })).toBe(1);
  });
});

describe("T-WACC-03 before its first password the account reaches only that step, the session and sign-out", () => {
  it("signs in with the temporary password into a session that says so, and every other route refuses it", async () => {
    const made = await makeAccount();
    const worker = await clientFor({ email: made.email, password: made.temporaryPassword });
    expect(sessionResponseSchema.parse(worker.login.body).data.user).toMatchObject({ mustChangePassword: true });
    expect(sessionResponseSchema.parse((await worker.get("/auth/session")).body).data).toMatchObject({
      user: { mustChangePassword: true },
      workerMemberships: [{ institutionSlug: w.inst.slug }],
    });
    expectProblem(await worker.get("/users/me/work-tasks"), 403, "PASSWORD_CHANGE_REQUIRED");
    expectProblem(await worker.get("/notifications"), 403, "PASSWORD_CHANGE_REQUIRED");
    expectProblem(await worker.put("/users/me/password", { currentPassword: made.temporaryPassword, newPassword: NEW_PASSWORD }), 403, "PASSWORD_CHANGE_REQUIRED");
    expect((await worker.post("/auth/logout")).status).toBe(204);
    expect(sessionResponseSchema.parse((await worker.get("/auth/session")).body).data.user).toBeNull();
  });

  it("gets no reset link: its password comes from its institution's admin", async () => {
    const made = await makeAccount();
    const res = await browser(t.app).post(`${API}/auth/forgot-password`).send({ email: made.email });
    expect(res.status).toBe(202);
    expect(mailsTo(t.mailer.outbox, made.email)).toEqual([]);
    expect(await t.db.authToken.count({ where: { user: { email: made.email } } })).toBe(0);
  });
});

describe("T-WACC-04 the worker chooses their own password and accepts the terms", () => {
  it("refuses a weak password, the temporary one and missing terms, then works like any account", async () => {
    const made = await makeAccount();
    const worker = await clientFor({ email: made.email, password: made.temporaryPassword });
    const elsewhere = await clientFor({ email: made.email, password: made.temporaryPassword });
    const weak = await worker.post("/auth/first-password", { newPassword: "Radnik Senad 2026", acceptTerms: true });
    expectProblem(weak, 400, "VALIDATION_FAILED");
    expect(weak.body.errors?.[0]).toMatchObject({ path: "newPassword", code: "weak_password" });
    const same = await worker.post("/auth/first-password", { newPassword: made.temporaryPassword, acceptTerms: true });
    expectProblem(same, 400, "VALIDATION_FAILED");
    expect(same.body.errors?.[0]).toMatchObject({ path: "newPassword", code: "same_as_temporary" });
    expectProblem(await worker.post("/auth/first-password", { newPassword: NEW_PASSWORD }), 400, "VALIDATION_FAILED");
    expect(await userByEmail(made.email)).toMatchObject({ mustChangePassword: true, termsAcceptedAt: null });

    const res = await worker.post("/auth/first-password", { newPassword: NEW_PASSWORD, acceptTerms: true });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.headers["cache-control"]).toContain("no-store");
    expect(sessionResponseSchema.parse(res.body).data.user).toMatchObject({ mustChangePassword: false });
    const user = await userByEmail(made.email);
    expect(user).toMatchObject({ mustChangePassword: false, temporaryPasswordExpiresAt: null, termsAcceptedAt: new Date(START) });
    expect(user.termsVersion).not.toBeNull();
    expect(await auditOf("user.first_password_set", user.id)).toHaveLength(1);

    // This session goes on; the one opened elsewhere with the temporary password ended.
    expect((await worker.get("/users/me/work-tasks")).status).toBe(200);
    expectProblem(await elsewhere.get("/users/me/work-tasks"), 401, "SESSION_EXPIRED");
    expectProblem(await browser(t.app).post(`${API}/auth/login`).send({ email: made.email, password: made.temporaryPassword }), 401, "INVALID_CREDENTIALS");
    expect((await clientFor({ email: made.email, password: NEW_PASSWORD })).login.status).toBe(200);
    // Once is enough.
    expectProblem(await worker.post("/auth/first-password", { newPassword: "Plavi-bicikl-42", acceptTerms: true }), 409, "CONFLICT");
    // The admin's list follows.
    expect((await workersAs(w.admin)).workers.find((x) => x.membershipId === made.membershipId)?.madeAccount).toMatchObject({
      awaitingFirstSignIn: false,
      temporaryPasswordExpiresAt: null,
      temporaryPasswordExpired: false,
    });
  });
});

describe("T-WACC-05 the temporary password works for 7 days", () => {
  it("refuses signing in and the first-password step afterwards, and the admin's list says so", async () => {
    const made = await makeAccount();
    // „Zapamti me": the session outlives the temporary password.
    const worker = await clientFor({ email: made.email, password: made.temporaryPassword }, { remember: true });
    t.clock.advance(7 * DAY_MS + 1000);
    clients.clear();
    expectProblem(await browser(t.app).post(`${API}/auth/login`).send({ email: made.email, password: made.temporaryPassword }), 403, "TEMPORARY_PASSWORD_EXPIRED");
    // Only someone who knows the password learns that it expired.
    expectProblem(await browser(t.app).post(`${API}/auth/login`).send({ email: made.email, password: "pogresna-lozinka" }), 401, "INVALID_CREDENTIALS");
    expectProblem(await worker.post("/auth/first-password", { newPassword: NEW_PASSWORD, acceptTerms: true }), 403, "TEMPORARY_PASSWORD_EXPIRED");
    expect(await userByEmail(made.email)).toMatchObject({ mustChangePassword: true });
    expect((await workersAs(w.admin)).workers.find((x) => x.membershipId === made.membershipId)?.madeAccount).toMatchObject({
      awaitingFirstSignIn: true,
      temporaryPasswordExpired: true,
    });
  });
});

describe("T-WACC-06 a new temporary password", () => {
  it("replaces the old one and ends the account's sessions; only the admin of the institution that made it", async () => {
    const made = await makeAccount();
    const worker = await clientFor({ email: made.email, password: made.temporaryPassword });
    const path = `/institutions/${w.inst.slug}/workers/${made.membershipId}/temporary-password`;
    expectProblem(await (await as(w.officer)).post(path), 403, "FORBIDDEN");
    expectProblem(await (await as(w.adminOther)).post(path), 403, "FORBIDDEN");
    expectProblem(await (await as(w.adminOther)).post(`/institutions/${w.other.slug}/workers/${made.membershipId}/temporary-password`), 404, "NOT_FOUND");

    t.clock.advance(HOUR_MS);
    const res = await (await as(w.admin)).post(path);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.headers["cache-control"]).toContain("no-store");
    const renewed = workerAccountCredentialsSchema.parse(res.body.data);
    expect(renewed.temporaryPassword).toMatch(TEMPORARY);
    expect(renewed.temporaryPassword).not.toBe(made.temporaryPassword);
    expect(renewed.expiresAt).toBe(new Date(Date.parse(START) + HOUR_MS + 7 * DAY_MS).toISOString());
    const user = await userByEmail(made.email);
    expect(await auditOf("worker.temporary_password_reset", user.id)).toHaveLength(1);

    expectProblem(await worker.get("/users/me/work-tasks"), 401, "SESSION_EXPIRED");
    expectProblem(await browser(t.app).post(`${API}/auth/login`).send({ email: made.email, password: made.temporaryPassword }), 401, "INVALID_CREDENTIALS");
    const again = await clientFor({ email: made.email, password: renewed.temporaryPassword });
    expect((await again.post("/auth/first-password", { newPassword: NEW_PASSWORD, acceptTerms: true })).status).toBe(200);
    // After that the password is the worker's own: „Zaboravljena lozinka" covers it.
    expectProblem(await (await as(w.admin)).post(path), 409, "CONFLICT");
  });

  it("is not given for an account the worker made themselves (an invitation)", async () => {
    const invited = await createUser(t.db, { displayName: "Radnik Pozvani" });
    const m = await createMembership(t.db, { userId: invited.id, institutionId: w.inst.id, grantedById: w.admin.id, role: "WORKER" });
    expectProblem(await (await as(w.admin)).post(`/institutions/${w.inst.slug}/workers/${m.id}/temporary-password`), 404, "NOT_FOUND");
    expect((await workersAs(w.admin)).workers.find((x) => x.membershipId === m.id)?.madeAccount).toBeNull();
  });
});

describe("T-WACC-07 removing a worker", () => {
  it("deletes a made account nobody has used, so the address is free again", async () => {
    const made = await makeAccount();
    const worker = await clientFor({ email: made.email, password: made.temporaryPassword });
    const user = await userByEmail(made.email);
    expect((await (await as(w.admin)).del(`/institutions/${w.inst.slug}/workers/${made.membershipId}`)).status).toBe(204);
    expect(await t.db.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
      status: "DELETED",
      email: `deleted+${user.id}@deleted.invalid`,
      displayName: "Bivši korisnik",
    });
    expect(await t.db.session.count({ where: { userId: user.id } })).toBe(0);
    expectProblem(await worker.get("/users/me/work-tasks"), 401, "SESSION_EXPIRED");
    const [audit] = await auditOf("worker.revoked", made.membershipId);
    expect(audit?.metadata).toMatchObject({ unusedAccountDeleted: true });
    // The same person can get a new account.
    expect((await makeAccount({ email: made.email })).email).toBe(made.email);
  });

  it("keeps an account the worker has started using: only the membership ends", async () => {
    const made = await makeAccount();
    const worker = await clientFor({ email: made.email, password: made.temporaryPassword });
    expect((await worker.post("/auth/first-password", { newPassword: NEW_PASSWORD, acceptTerms: true })).status).toBe(200);
    expect((await (await as(w.admin)).del(`/institutions/${w.inst.slug}/workers/${made.membershipId}`)).status).toBe(204);
    expect(await userByEmail(made.email)).toMatchObject({ status: "ACTIVE", mustChangePassword: false });
    expectProblem(await worker.get("/users/me/work-tasks"), 403, "FORBIDDEN");
    const [audit] = await auditOf("worker.revoked", made.membershipId);
    expect(audit?.metadata).toMatchObject({ unusedAccountDeleted: false });
  });
});

describe("T-WACC-08 the users table keeps a made account consistent", () => {
  it("refuses a temporary password without its expiry, missing terms outside the first sign-in and half-recorded terms", async () => {
    const u = await createUser(t.db, { displayName: "Provjera" });
    await expect(t.db.user.update({ where: { id: u.id }, data: { mustChangePassword: true } })).rejects.toThrow(/users_temporary_password_ck/);
    await expect(t.db.user.update({ where: { id: u.id }, data: { temporaryPasswordExpiresAt: new Date(START) } })).rejects.toThrow(/users_temporary_password_ck/);
    await expect(t.db.user.update({ where: { id: u.id }, data: { termsVersion: null, termsAcceptedAt: null } })).rejects.toThrow(/users_terms_ck/);
    await expect(t.db.user.update({ where: { id: u.id }, data: { termsVersion: null } })).rejects.toThrow(/users_terms_ck/);
  });
});
