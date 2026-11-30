// Phase 8: content flags and moderation (T-MOD-*), Super Admin area (T-AUTHZ-ADMIN-*), role
// escalation and last-admin guards, membership grants, verification step-up, audit viewer.
import { flagQueueItemSchema, reportDetailSchema } from "@mojgrad/shared";
import { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, insertReport, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp({ TRUST_PROXY: "1" });
const w = {} as {
  city: { id: string; slug: string };
  category: { id: string };
  inst: { id: string; slug: string; name: string };
  admin: TestUser;
  moderator: TestUser;
  author: TestUser;
  citizen: TestUser;
  other: TestUser;
};

async function client(user: TestUser) {
  const agent = browser(t.app);
  const s: SignedIn = await signIn(agent, user);
  const h = <T extends { set: (k: string, v: string) => T }>(req: T) => req.set("X-CSRF-Token", s.csrfToken);
  return {
    agent,
    get: (p: string) => agent.get(`${API}${p}`),
    post: (p: string, body?: object) => h(agent.post(`${API}${p}`)).send(body ?? {}),
    patch: (p: string, body: object) => h(agent.patch(`${API}${p}`)).send(body),
    del: (p: string) => h(agent.delete(`${API}${p}`)),
  };
}

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  w.city = await createCityAt(t.db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.category = await createCategoryIn(t.db, { name: "Divlje deponije", group: "WASTE" });
  w.inst = await createInstitution(t.db, { cityId: w.city.id, name: "Komunalna služba" });
  w.admin = await createUser(t.db, { role: "SUPER_ADMIN", displayName: "Admin" });
  w.moderator = await createUser(t.db, { role: "MODERATOR", displayName: "Moderator" });
  w.author = await createUser(t.db, { displayName: "Autor" });
  w.citizen = await createUser(t.db, { displayName: "Građanka" });
  w.other = await createUser(t.db, { displayName: "Treći" });
});
beforeEach(() => t.clock.set("2026-11-29T12:00:00.000Z"));
afterAll(async () => {
  await t.close();
});

describe("flags and moderation", () => {
  it("T-MOD-01 one open flag per target per user; no flagging own content", async () => {
    const r = await insertReport(t.db, { cityId: w.city.id, categoryId: w.category.id, authorId: w.author.id });
    const c = await client(w.citizen);
    expect((await c.post("/moderation/flags", { targetType: "report", targetId: r.id, reason: "SPAM" })).status).toBe(201);
    expectProblem(await c.post("/moderation/flags", { targetType: "report", targetId: r.id, reason: "ABUSIVE" }), 409, "ALREADY_FLAGGED");
    expectProblem(await (await client(w.author)).post("/moderation/flags", { targetType: "report", targetId: r.id, reason: "SPAM" }), 403, "FORBIDDEN");
  });

  it("T-MOD-02 queue is moderators-only, privacy first, with target previews", async () => {
    const r1 = await insertReport(t.db, { cityId: w.city.id, categoryId: w.category.id, authorId: w.author.id, title: "Smeće iza zgrade broj pet" });
    const r2 = await insertReport(t.db, { cityId: w.city.id, categoryId: w.category.id, authorId: w.author.id, title: "Na slici se vidi lice komšije" });
    await (await client(w.other)).post("/moderation/flags", { targetType: "report", targetId: r1.id, reason: "OFF_TOPIC" });
    await (await client(w.other)).post("/moderation/flags", { targetType: "report", targetId: r2.id, reason: "PRIVACY", details: "Lice je jasno vidljivo." });
    expectProblem(await (await client(w.citizen)).get("/moderation/flags"), 403, "FORBIDDEN");
    const res = await (await client(w.moderator)).get("/moderation/flags");
    const items = z.array(flagQueueItemSchema).parse(res.body.data);
    expect(items[0]?.reason).toBe("PRIVACY");
    expect(items.find((i) => i.target.id === r1.id)?.target.text).toBe("Smeće iza zgrade broj pet");
  });

  it("T-MOD-03 hiding a report closes its flags, notifies the author, hides it from the public and is audited", async () => {
    const r = await insertReport(t.db, { cityId: w.city.id, categoryId: w.category.id, authorId: w.author.id });
    await (await client(w.citizen)).post("/moderation/flags", { targetType: "report", targetId: r.id, reason: "MISLEADING" });
    const mod = await client(w.moderator);
    expect((await mod.post("/moderation/actions", { targetType: "report", targetId: r.id, action: "HIDE", reason: "Netačan sadržaj" })).status).toBe(204);
    expect(await t.db.contentFlag.count({ where: { reportId: r.id, status: "OPEN" } })).toBe(0);
    expect(await t.db.notification.count({ where: { userId: w.author.id, type: "CONTENT_MODERATED" } })).toBe(1);
    expect(await t.db.auditLog.count({ where: { action: "moderation.content_hidden", entityId: r.id } })).toBe(1);
    expect((await (await client(w.citizen)).get(`/reports/ref/${r.number}`)).status).toBe(404);
    const own = reportDetailSchema.parse((await (await client(w.author)).get(`/reports/ref/${r.number}`)).body.data);
    expect(own.contentState).toBe("HIDDEN");
    expect(own.hiddenReason).toBe("Netačan sadržaj");
    expect((await mod.post("/moderation/actions", { targetType: "report", targetId: r.id, action: "RESTORE", reason: "Ispravljeno" })).status).toBe(204);
    expect((await (await client(w.citizen)).get(`/reports/ref/${r.number}`)).status).toBe(200);
  });
});

describe("super admin", () => {
  it("T-AUTHZ-ADMIN-01 admin routes are Super Admin only", async () => {
    for (const u of [w.citizen, w.moderator]) {
      const c = await client(u);
      expectProblem(await c.get("/admin/users"), 403, "FORBIDDEN");
      expectProblem(await c.get("/admin/audit-logs"), 403, "FORBIDDEN");
    }
    expect((await (await client(w.admin)).get("/admin/stats")).status).toBe(200);
  });

  it("T-AUTHZ-ADMIN-02 no self role change or self suspension; other admins can be demoted", async () => {
    // The last-Super-Admin guard (409 LAST_SUPER_ADMIN) is defence in depth: an acting admin is itself
    // an active Super Admin, so through the API there is always one left. Self-changes are refused.
    const a = await client(w.admin);
    expectProblem(await a.patch(`/admin/users/${w.admin.id}/role`, { role: "CITIZEN" }), 403, "FORBIDDEN");
    expectProblem(await a.post(`/admin/users/${w.admin.id}/suspend`, { reason: "Test" }), 403, "FORBIDDEN");
    const second = await createUser(t.db, { role: "SUPER_ADMIN" });
    expect((await a.patch(`/admin/users/${second.id}/role`, { role: "CITIZEN" })).status).toBe(204);
    expect((await t.db.user.findUniqueOrThrow({ where: { id: second.id } })).role).toBe("CITIZEN");
  });

  it("T-AUTHZ-ADMIN-03 role change and suspension end the target's sessions; suspended users cannot sign in", async () => {
    const target = await createUser(t.db);
    const tc = await client(target);
    expect((await tc.get("/users/me")).status).toBe(200);
    const a = await client(w.admin);
    expect((await a.patch(`/admin/users/${target.id}/role`, { role: "MODERATOR" })).status).toBe(204);
    expect([401, 404]).toContain((await tc.get("/users/me")).status);
    expect((await a.post(`/admin/users/${target.id}/suspend`, { reason: "Kršenje pravila" })).status).toBe(204);
    const login = await browser(t.app).post(`${API}/auth/login`).send({ email: target.email, password: target.password });
    expect(login.status).toBeGreaterThanOrEqual(400);
    expect((await a.post(`/admin/users/${target.id}/unsuspend`)).status).toBe(204);
    expect((await browser(t.app).post(`${API}/auth/login`).send({ email: target.email, password: target.password })).status).toBe(200);
  });

  it("T-AUTHZ-ADMIN-04 membership grant gives staff access; revoke removes it", async () => {
    const officer = await createUser(t.db, { displayName: "Novi službenik" });
    const a = await client(w.admin);
    const grant = await a.post(`/institutions/${w.inst.slug}/members`, { userEmail: officer.email, role: "OFFICER" });
    expect(grant.status).toBe(201);
    expectProblem(await a.post(`/institutions/${w.inst.slug}/members`, { userEmail: officer.email, role: "OFFICER" }), 409, "CONFLICT");
    expect((await (await client(officer)).get(`/workspace/overview?city=${w.city.slug}`)).status).toBe(200);
    expect((await a.del(`/institutions/${w.inst.slug}/members/${grant.body.data.membershipId}`)).status).toBe(204);
    expect((await (await client(officer)).get(`/workspace/overview?city=${w.city.slug}`)).status).toBe(403);
    expect(await t.db.auditLog.count({ where: { action: { in: ["membership.granted", "membership.revoked"] } } })).toBeGreaterThanOrEqual(2);
  });

  it("T-AUTHZ-ADMIN-05 verification change needs the admin's password (step-up) and is audited", async () => {
    const a = await client(w.admin);
    expectProblem(await a.patch(`/admin/institutions/${w.inst.id}/verification`, { verification: "VERIFIED", password: "pogresna-lozinka" }), 400, "VALIDATION_FAILED");
    expect((await a.patch(`/admin/institutions/${w.inst.id}/verification`, { verification: "VERIFIED", password: w.admin.password })).status).toBe(204);
    const row = await t.db.institution.findUniqueOrThrow({ where: { id: w.inst.id } });
    expect(row.verification).toBe("VERIFIED");
    expect(row.verifiedById).toBe(w.admin.id);
    const audit = await a.get("/admin/audit-logs?action=institution.verification_changed");
    expect(audit.body.data[0]).toMatchObject({ action: "institution.verification_changed", entityId: w.inst.id, actor: { id: w.admin.id } });
  });

  it("exports the audit log as CSV with a BOM and an attachment name", async () => {
    const res = await (await client(w.admin)).get("/admin/audit-logs/export.csv").buffer(true).parse((r, cb) => {
      let data = "";
      r.setEncoding("utf8");
      r.on("data", (chunk: string) => (data += chunk));
      r.on("end", () => cb(null, data));
    });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.headers["content-disposition"]).toMatch(/attachment; filename="audit-log-/);
    expect((res.body as string).charCodeAt(0)).toBe(0xfeff);
  });
});
