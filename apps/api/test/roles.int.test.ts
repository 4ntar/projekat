// Phase 15.1 (ADR 029): an institution's account (a staff, field-worker or leadership membership) reads the public
// app but never acts in it as a citizen; official answers stay with the staff of the report's city (T-ROLE-*).
import { randomUUID } from "node:crypto";
import { commentSchema, initiativeDetailSchema, reportDetailSchema } from "@mojgrad/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, insertReport, offset, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-12-13T10:00:00.000Z";
const t = createTestApp({ TRUST_PROXY: "1" });

type Who = "citizen" | "officer" | "worker" | "leader" | "former";
const INSTITUTION_ACCOUNTS = ["officer", "worker", "leader"] as const;
const w = {} as {
  sarajevo: { id: string; slug: string };
  category: { id: string; slug: string };
  superAdmin: TestUser;
  users: Record<Who, TestUser>;
};

const sessions = new Map<Who, { agent: ReturnType<typeof browser>; s: SignedIn }>();
async function as(who: Who) {
  let entry = sessions.get(who);
  if (!entry) {
    const agent = browser(t.app);
    entry = { agent, s: await signIn(agent, w.users[who]) };
    sessions.set(who, entry);
  }
  const { agent, s } = entry;
  const h = (req: ReturnType<typeof agent.get>) => req.set("X-CSRF-Token", s.csrfToken);
  return {
    get: (p: string) => agent.get(`${API}${p}`),
    put: (p: string, body?: object) => h(agent.put(`${API}${p}`)).send(body ?? {}),
    post: (p: string, body?: object) => h(agent.post(`${API}${p}`)).send(body ?? {}),
  };
}

const report = (over: Partial<Parameters<typeof insertReport>[1]> = {}) =>
  insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.users.citizen.id, ...over });

const newReport = () => {
  const p = offset(SARAJEVO.center, 140, 60);
  return {
    clientSubmissionId: randomUUID(),
    citySlug: w.sarajevo.slug,
    categoryId: w.category.id,
    title: `Udarna rupa kod škole ${randomUUID().slice(0, 8)}`,
    description: "Rupa je duboka desetak centimetara i djeca je zaobilaze po kolovozu.",
    latitude: p.lat,
    longitude: p.lng,
  };
};

const newInitiative = () => ({
  citySlug: w.sarajevo.slug,
  category: "CLEANUP",
  title: "Čišćenje obale Miljacke",
  description: "Okupljamo se da očistimo obalu od Vrbanje do Skenderije i odvojimo otpad za reciklažu.",
  goal: "Očistiti dva kilometra obale",
  latitude: SARAJEVO.center.lat,
  longitude: SARAJEVO.center.lng,
  addressText: "Obala Kulina bana",
});

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.superAdmin = await createUser(db, { role: "SUPER_ADMIN" });
  const municipality = await createInstitution(db, { cityId: w.sarajevo.id, name: "Općina Centar", type: "MUNICIPALITY" });
  w.users = {
    citizen: await createUser(db, { displayName: "Komšija" }),
    officer: await createUser(db, { displayName: "Službenica općine" }),
    worker: await createUser(db, { displayName: "Radnik na terenu" }),
    leader: await createUser(db, { displayName: "Načelnik" }),
    former: await createUser(db, { displayName: "Bivši službenik" }),
  };
  await createMembership(db, { userId: w.users.officer.id, institutionId: municipality.id, grantedById: w.superAdmin.id, role: "INSTITUTION_ADMIN" });
  await createMembership(db, { userId: w.users.worker.id, institutionId: municipality.id, grantedById: w.superAdmin.id, role: "WORKER" });
  await createMembership(db, { userId: w.users.leader.id, institutionId: municipality.id, grantedById: w.superAdmin.id, role: "LEADERSHIP" });
  const former = await createMembership(db, { userId: w.users.former.id, institutionId: municipality.id, grantedById: w.superAdmin.id });
  await db.institutionMembership.update({ where: { id: former.id }, data: { revokedAt: new Date(START), revokedById: w.superAdmin.id } });
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await t.close();
});

describe("an institution's account in the public app", () => {
  it.each(INSTITUTION_ACCOUNTS)("T-ROLE-01 %s: no report, vote, comment, feedback or flag (403 INSTITUTION_ACCOUNT), and nothing is written", async (who) => {
    const open = await report();
    const resolved = await report({ status: "RESOLVED", resolvedAt: new Date(Date.parse(START) - 2 * DAY_MS) });
    const a = await as(who);

    expectProblem(await a.post("/reports", newReport()), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.put(`/reports/${open.id}/vote`, { value: 1 }), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.put(`/reports/${open.id}/vote`, { value: -1 }), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.post(`/reports/${open.id}/comments`, { body: "Vidio sam i ja, opasno je." }), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.post(`/reports/${resolved.id}/resolution-feedback`, { type: "NOT_RESOLVED" }), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.post("/moderation/flags", { targetType: "report", targetId: open.id, reason: "SPAM" }), 403, "INSTITUTION_ACCOUNT");

    const reports = await t.db.report.count({ where: { authorId: w.users[who].id } });
    const votes = await t.db.reportVote.count({ where: { userId: w.users[who].id } });
    const comments = await t.db.reportComment.count({ where: { authorId: w.users[who].id } });
    expect({ reports, votes, comments }).toEqual({ reports: 0, votes: 0, comments: 0 });
  });

  it.each(INSTITUTION_ACCOUNTS)("T-ROLE-02 %s: no initiative of its own, no support and no sign-up (403 INSTITUTION_ACCOUNT)", async (who) => {
    const created = await (await as("citizen")).post("/initiatives", newInitiative());
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const initiative = initiativeDetailSchema.parse(created.body.data);
    const a = await as(who);

    expectProblem(await a.post("/initiatives", newInitiative()), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.put(`/initiatives/${initiative.id}/support`), 403, "INSTITUTION_ACCOUNT");
    expectProblem(await a.put(`/initiatives/${initiative.id}/participation`), 403, "INSTITUTION_ACCOUNT");
  });

  it("T-ROLE-03 following and saving stay allowed: they are the account's own reading list", async () => {
    const r = await report();
    const a = await as("officer");
    expect((await a.put(`/reports/${r.id}/follow`)).status).toBe(204);
    expect((await a.put(`/reports/${r.id}/save`)).status).toBe(204);
  });

  it("T-ROLE-04 official answers stay with the city's staff; a field worker or leadership cannot post one", async () => {
    const r = await report();
    const official = await (await as("officer")).post(`/reports/${r.id}/comments`, { body: "Ekipa izlazi na teren u četvrtak.", asOfficial: true });
    expect(official.status, JSON.stringify(official.body)).toBe(201);
    expect(commentSchema.parse(official.body.data).isOfficial).toBe(true);
    expectProblem(await (await as("worker")).post(`/reports/${r.id}/comments`, { body: "Završeno.", asOfficial: true }), 403, "FORBIDDEN");
    expectProblem(await (await as("leader")).post(`/reports/${r.id}/comments`, { body: "Pratimo.", asOfficial: true }), 403, "FORBIDDEN");
  });

  it("T-ROLE-05 the report's permissions tell the interface the same rule", async () => {
    // Someone else's report, so the citizen's flag is not refused as their own.
    const r = await report({ authorId: w.users.former.id });
    const officer = reportDetailSchema.parse((await (await as("officer")).get(`/reports/${r.id}`)).body.data).permissions;
    expect(officer).toMatchObject({ canVote: false, canComment: false, canFlag: false, canGiveFeedback: false, canAnswerOfficially: true });
    const worker = reportDetailSchema.parse((await (await as("worker")).get(`/reports/${r.id}`)).body.data).permissions;
    expect(worker).toMatchObject({ canVote: false, canComment: false, canFlag: false, canAnswerOfficially: false });
    const citizen = reportDetailSchema.parse((await (await as("citizen")).get(`/reports/${r.id}`)).body.data).permissions;
    expect(citizen).toMatchObject({ canComment: true, canFlag: true, canAnswerOfficially: false });
  });

  it("T-ROLE-06 a revoked membership gives the person back a citizen's account", async () => {
    const r = await report();
    const a = await as("former");
    expect((await a.put(`/reports/${r.id}/vote`, { value: 1 })).status).toBe(200);
    expect((await a.post(`/reports/${r.id}/comments`, { body: "Prolazim tu svaki dan, potvrđujem." })).status).toBe(201);
  });
});
