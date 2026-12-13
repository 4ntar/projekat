// The table-driven authorization matrix (docs/TESTING.md §4.3): every /api/v1 route × actor archetype
// (T-AUTHZ-MATRIX-01), the completeness check against the route registry (T-AUTHZ-MATRIX-02), citizen
// writes that also need a verified e-mail (T-AUTHZ-MATRIX-03) and the cross-city suite (T-AUTHZ-CITY-*). The archetype
// `firstSignIn` is a made worker account before its first password (ADR 030): every other route refuses it (T-WACC-03).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Response } from "supertest";
import { buildRoutes } from "../../src/routes.ts";
import { truncateAllTables } from "../helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "../helpers/fixtures.ts";
import { API, browser, expectProblem, signIn } from "../helpers/http.ts";
import { createCategoryIn, createCityAt, insertReport, SARAJEVO, TUZLA } from "../helpers/report-fixtures.ts";
import { createTestApp } from "../helpers/test-app.ts";
import { ARCHETYPES, expectedOutcome, MATRIX, probePath, type Archetype, type Probe } from "./matrix.ts";

const START = "2026-11-29T12:00:00.000Z";
const DAY = 86_400_000;
const daysFromStart = (days: number) => new Date(Date.parse(START) + days * DAY);
const t = createTestApp({ TRUST_PROXY: "1" });

type Method = "get" | "post" | "put" | "patch" | "delete";
type Agent = ReturnType<typeof browser>;
interface Session {
  agent: Agent;
  csrfToken: string | null;
}

const w = {} as {
  sarajevo: { id: string; slug: string };
  tuzla: { id: string; slug: string };
  category: { id: string; slug: string };
  instSa: { id: string; slug: string; name: string };
  instTz: { id: string; slug: string; name: string };
  users: Record<Exclude<Archetype, "guest">, TestUser>;
  /** Staff of a Tuzla institution, for the cross-city suite. */
  officerTz: TestUser;
  /** Writes the reports and initiatives the suites act on. */
  author: TestUser;
};

const sessions = new Map<Archetype | "officerTz", Session>();
/** Signed in before the suspension, for the one probe that ends its session (sign-out). */
let spareSuspendedSession: Session | null = null;

async function signedIn(user: TestUser): Promise<Session> {
  const agent = browser(t.app);
  const s = await signIn(agent, user);
  return { agent, csrfToken: s.csrfToken };
}

function send(session: Session, method: Method, path: string, probe: Pick<Probe, "body" | "query">): Promise<Response> {
  let req = session.agent[method](`${API}${path}`);
  if (probe.query) req = req.query(probe.query);
  if (method !== "get" && session.csrfToken) req = req.set("X-CSRF-Token", session.csrfToken);
  return method === "get" || probe.body === undefined ? req : req.send(probe.body);
}

interface Client {
  get: (path: string, query?: Record<string, string>) => Promise<Response>;
  post: (path: string, body?: object) => Promise<Response>;
  put: (path: string, body?: object) => Promise<Response>;
  patch: (path: string, body: object) => Promise<Response>;
  del: (path: string) => Promise<Response>;
}
function as(who: Exclude<Archetype, "guest"> | "officerTz"): Client {
  const session = sessions.get(who)!;
  return {
    get: (path, query) => send(session, "get", path, { query }),
    post: (path, body) => send(session, "post", path, { body: body ?? {} }),
    put: (path, body) => send(session, "put", path, { body: body ?? {} }),
    patch: (path, body) => send(session, "patch", path, { body }),
    del: (path) => send(session, "delete", path, {}),
  };
}

const sarajevoReport = (over: Partial<Parameters<typeof insertReport>[1]> = {}) =>
  insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, ...over });

const sarajevoInitiative = (over: { contentState?: "VISIBLE" | "HIDDEN"; hiddenReason?: string } = {}) =>
  t.db.citizenInitiative.create({
    data: {
      cityId: w.sarajevo.id,
      organizerId: w.author.id,
      category: "CLEANUP",
      title: "Čišćenje obale Miljacke",
      description: "Okupljamo se da očistimo obalu i odvojimo otpad za reciklažu.",
      goal: "Očistiti dva kilometra obale",
      ...over,
    },
    select: { id: true },
  });

async function sessionFor(who: Archetype, probe: Probe): Promise<Session> {
  if (who === "guest") return { agent: browser(t.app), csrfToken: null };
  if (!probe.freshSession) return sessions.get(who)!;
  if (who === "suspended") {
    if (!spareSuspendedSession) throw new Error("the spare suspended session was used already");
    const spare = spareSuspendedSession;
    spareSuspendedSession = null;
    return spare;
  }
  return signedIn(w.users[who]);
}

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  t.clock.set(START);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.instSa = await createInstitution(db, { cityId: w.sarajevo.id, name: "Gradska uprava Sarajevo" });
  w.instTz = await createInstitution(db, { cityId: w.tuzla.id, name: "Gradska uprava Tuzla" });
  const superAdmin = await createUser(db, { role: "SUPER_ADMIN", displayName: "Super Admin" });
  w.users = {
    unverified: await createUser(db, { emailVerified: false, displayName: "Nepotvrđeni" }),
    citizen: await createUser(db, { displayName: "Građanka" }),
    suspended: await createUser(db, { displayName: "Suspendovani" }),
    officer: await createUser(db, { displayName: "Službenik Sarajevo" }),
    worker: await createUser(db, { displayName: "Radnik Sarajevo" }),
    firstSignIn: await createUser(db, { emailVerified: false, displayName: "Novi radnik Sarajevo" }),
    leader: await createUser(db, { displayName: "Gradonačelnica Sarajevo" }),
    moderator: await createUser(db, { role: "MODERATOR", displayName: "Moderatorka" }),
    superAdmin,
  };
  await createMembership(db, { userId: w.users.officer.id, institutionId: w.instSa.id, grantedById: superAdmin.id });
  await createMembership(db, { userId: w.users.worker.id, institutionId: w.instSa.id, grantedById: superAdmin.id, role: "WORKER" });
  // As the institution's admin makes it (ADR 030): the fixture's password stands for the temporary one.
  await createMembership(db, { userId: w.users.firstSignIn.id, institutionId: w.instSa.id, grantedById: superAdmin.id, role: "WORKER" });
  await db.user.update({
    where: { id: w.users.firstSignIn.id },
    data: { mustChangePassword: true, temporaryPasswordExpiresAt: daysFromStart(7), provisionedByInstitutionId: w.instSa.id, termsVersion: null, termsAcceptedAt: null },
  });
  await createMembership(db, { userId: w.users.leader.id, institutionId: w.instSa.id, grantedById: superAdmin.id, role: "LEADERSHIP" });
  w.officerTz = await createUser(db, { displayName: "Službenik Tuzla" });
  await createMembership(db, { userId: w.officerTz.id, institutionId: w.instTz.id, grantedById: superAdmin.id });
  w.author = await createUser(db, { displayName: "Autor" });
  sessions.set("officerTz", await signedIn(w.officerTz));

  for (const who of ARCHETYPES) {
    if (who !== "guest") sessions.set(who, await signedIn(w.users[who]));
  }
  // Suspension after sign-in: the sessions stay, and every request through them meets the suspension.
  spareSuspendedSession = await signedIn(w.users.suspended);
  await db.user.update({
    where: { id: w.users.suspended.id },
    data: { status: "SUSPENDED", suspendedUntil: new Date(Date.parse(START) + 7 * 86_400_000) },
  });
});
afterAll(async () => {
  await t.close();
});

describe("T-AUTHZ-MATRIX-01 every route × actor archetype", () => {
  for (const [key, entry] of Object.entries(MATRIX)) {
    const [verb, path] = key.split(" ") as [string, string];
    const method = verb.toLowerCase() as Method;
    for (const who of ARCHETYPES) {
      const want = expectedOutcome(entry, who);
      it(`${key} as ${who} → ${want.status}${want.code ? ` ${want.code}` : ""}`, async () => {
        const res = await send(await sessionFor(who, entry.probe), method, probePath(path, entry.probe), entry.probe);
        expect({ status: res.status, code: res.body?.code as string | undefined }).toEqual({ status: want.status, code: want.code });
      });
    }
  }
});

describe("T-AUTHZ-MATRIX-02 completeness", () => {
  it("every registered route has a row with its declared access level, and no row is stale", () => {
    const routes = buildRoutes({ config: t.config, logger: t.logger, db: t.db, clock: t.clock, mailer: t.mailer, rateLimits: t.rateLimits });
    const registry = new Map(routes.map((r) => [`${r.method.toUpperCase()} ${r.path}`, r.auth]));
    expect(registry.size, "two routes share a method and path").toBe(routes.length);
    expect([...registry.keys()].filter((key) => !(key in MATRIX)), "routes without a matrix row").toEqual([]);
    expect(Object.keys(MATRIX).filter((key) => !registry.has(key)), "matrix rows without a route").toEqual([]);
    const differing = Object.entries(MATRIX)
      .filter(([key, entry]) => registry.get(key) !== entry.access)
      .map(([key, entry]) => `${key}: route says ${registry.get(key)}, matrix says ${entry.access}`);
    expect(differing, "access levels that differ").toEqual([]);
    // What a made account may reach before its first password (ADR 030) is written here on purpose too.
    const openRoutes = routes.filter((r) => r.beforeFirstPassword).map((r) => `${r.method.toUpperCase()} ${r.path}`);
    const openRows = Object.entries(MATRIX).filter(([, entry]) => entry.beforeFirstPassword).map(([key]) => key);
    expect(openRoutes.sort(), "routes open before the first password").toEqual(openRows.sort());
  });
});

describe("T-AUTHZ-MATRIX-03 citizen writes need a verified e-mail", () => {
  it("comment, flag, vote and resolution feedback refuse an unverified account and work for a verified one", async () => {
    const r = await sarajevoReport();
    const resolved = await sarajevoReport({ status: "RESOLVED", resolvedAt: daysFromStart(-2) });
    const writes: { method: Method; path: string; body: object; okStatus: number }[] = [
      { method: "post", path: `/reports/${r.id}/comments`, body: { body: "Slažem se, ovo je opasno za djecu." }, okStatus: 201 },
      { method: "post", path: "/moderation/flags", body: { targetType: "report", targetId: r.id, reason: "SPAM" }, okStatus: 201 },
      { method: "put", path: `/reports/${r.id}/vote`, body: { value: 1 }, okStatus: 200 },
      { method: "post", path: `/reports/${resolved.id}/resolution-feedback`, body: { type: "NOT_RESOLVED" }, okStatus: 204 },
    ];
    for (const q of writes) expectProblem(await send(sessions.get("unverified")!, q.method, q.path, q), 403, "EMAIL_NOT_VERIFIED");
    const userId = w.users.unverified.id;
    expect(await t.db.reportComment.count({ where: { authorId: userId } })).toBe(0);
    expect(await t.db.contentFlag.count({ where: { reporterId: userId } })).toBe(0);
    expect(await t.db.reportVote.count({ where: { userId } })).toBe(0);
    expect(await t.db.resolutionFeedback.count({ where: { userId } })).toBe(0);
    // The same requests are valid: a verified citizen may send them.
    for (const q of writes) expect((await send(sessions.get("citizen")!, q.method, q.path, q)).status, `${q.method} ${q.path}`).toBe(q.okStatus);
  });
});

describe("cross-city: staff act only in their own city", () => {
  it("T-AUTHZ-CITY-01 a Tuzla officer cannot change the status, triage or assignment of a Sarajevo report", async () => {
    const r = await sarajevoReport();
    const history = () => t.db.reportStatusHistory.count({ where: { reportId: r.id } });
    const historyBefore = await history();
    const tz = as("officerTz");
    expectProblem(await tz.patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "UNDER_REVIEW" }), 403, "FORBIDDEN");
    expectProblem(await tz.patch(`/reports/${r.id}/triage`, { severity: "HIGH" }), 403, "FORBIDDEN");
    expectProblem(await tz.put(`/reports/${r.id}/assignment`, { institutionId: w.instSa.id }), 403, "FORBIDDEN");
    expectProblem(await tz.put(`/reports/${r.id}/assignment`, { institutionId: w.instTz.id }), 403, "FORBIDDEN");
    expectProblem(await tz.del(`/reports/${r.id}/assignment`), 403, "FORBIDDEN");
    expect(await t.db.report.findUniqueOrThrow({ where: { id: r.id }, select: { status: true, severity: true } })).toEqual({
      status: "SUBMITTED",
      severity: "UNASSESSED",
    });
    expect(await t.db.reportAssignment.count({ where: { reportId: r.id } })).toBe(0);
    expect(await history()).toBe(historyBefore);
    // The same requests are valid: Sarajevo staff may send them.
    const sa = as("officer");
    expect((await sa.put(`/reports/${r.id}/assignment`, { institutionId: w.instSa.id })).status).toBe(200);
    expect((await sa.patch(`/reports/${r.id}/triage`, { severity: "HIGH" })).status).toBe(200);
    expect((await sa.patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "UNDER_REVIEW" })).status).toBe(200);
    expect((await sa.del(`/reports/${r.id}/assignment`)).status).toBe(204);
  });

  it("T-AUTHZ-CITY-02 a Tuzla officer cannot review a Sarajevo reopen request or read the Sarajevo reopen queue", async () => {
    const r = await sarajevoReport({ status: "RESOLVED", resolvedAt: daysFromStart(-2) });
    expect((await as("citizen").post(`/reports/${r.id}/resolution-feedback`, { type: "NOT_RESOLVED", comment: "I dalje je tu." })).status).toBe(204);
    const queue = await as("officer").get("/workspace/reopen-requests", { city: w.sarajevo.slug });
    expect(queue.status).toBe(200);
    const feedbackId = (queue.body.data as { feedbackId: string; report: { id: string } }[]).find((x) => x.report.id === r.id)?.feedbackId;
    expect(feedbackId).toBeTruthy();
    const review = { outcome: "ACCEPT", note: "Vraćamo ekipu na teren." };
    const tz = as("officerTz");
    expectProblem(await tz.get("/workspace/reopen-requests", { city: w.sarajevo.slug }), 403, "FORBIDDEN");
    expectProblem(await tz.post(`/reports/${r.id}/resolution-feedback/${feedbackId}/review`, review), 403, "FORBIDDEN");
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("RESOLVED");
    expect((await as("officer").post(`/reports/${r.id}/resolution-feedback/${feedbackId}/review`, review)).status).toBe(204);
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("REOPENED");
  });

  it("T-AUTHZ-CITY-03 a Tuzla officer cannot answer officially on a Sarajevo report", async () => {
    const r = await sarajevoReport();
    const tz = as("officerTz");
    for (const extra of [{}, { institutionId: w.instTz.id }, { institutionId: w.instSa.id }]) {
      expectProblem(await tz.post(`/reports/${r.id}/comments`, { body: "Službeni odgovor.", asOfficial: true, ...extra }), 403, "FORBIDDEN");
    }
    expect(await t.db.reportComment.count({ where: { reportId: r.id } })).toBe(0);
    expect((await as("officer").post(`/reports/${r.id}/comments`, { body: "Ekipa izlazi na teren u četvrtak.", asOfficial: true })).status).toBe(201);
  });

  it("T-AUTHZ-CITY-04 hidden Sarajevo content stays invisible to a Tuzla officer (404), and the Sarajevo queues refuse him (403)", async () => {
    const hidden = await sarajevoReport({ contentState: "HIDDEN", hiddenReason: "Lični podaci na fotografiji" });
    const hiddenInitiative = await sarajevoInitiative({ contentState: "HIDDEN", hiddenReason: "Netačni podaci" });
    const tz = as("officerTz");
    const sa = as("officer");
    for (const path of [`/reports/${hidden.id}`, `/reports/ref/${hidden.number}`, `/reports/${hidden.id}/comments`, `/initiatives/${hiddenInitiative.id}`]) {
      expectProblem(await tz.get(path), 404, "NOT_FOUND");
      expect((await sa.get(path)).status, path).toBe(200);
    }
    // A staff action on hidden content does not reveal that it exists.
    expectProblem(await tz.patch(`/reports/${hidden.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "UNDER_REVIEW" }), 404, "NOT_FOUND");
    for (const path of ["/workspace/overview", "/workspace/reports"]) {
      expectProblem(await tz.get(path, { city: w.sarajevo.slug }), 403, "FORBIDDEN");
      expect((await sa.get(path, { city: w.sarajevo.slug })).status, path).toBe(200);
    }
    // The Tuzla queue is empty: no Tuzla reports exist here, and no Sarajevo report leaks into it.
    const own = await tz.get("/workspace/reports", { city: w.tuzla.slug });
    expect(own.status).toBe(200);
    expect(own.body.data).toEqual([]);
  });

  it("T-AUTHZ-CITY-05 a Tuzla officer cannot publish or edit announcements of a Sarajevo institution", async () => {
    const body = {
      type: "PLANNED_WORKS",
      title: "Radovi na vodovodu u Ulici Ferhadija",
      body: "Planirani radovi na vodovodnoj mreži.",
      validFrom: daysFromStart(1).toISOString(),
      validUntil: daysFromStart(2).toISOString(),
    };
    const tz = as("officerTz");
    expectProblem(await tz.post(`/institutions/${w.instSa.slug}/announcements`, body), 403, "FORBIDDEN");
    expect(await t.db.officialAnnouncement.count({ where: { institutionId: w.instSa.id } })).toBe(0);
    const created = await as("officer").post(`/institutions/${w.instSa.slug}/announcements`, body);
    expect(created.status).toBe(201);
    const id = created.body.data.id as string;
    expectProblem(await tz.patch(`/institutions/${w.instSa.slug}/announcements/${id}`, { title: "Izmijenio službenik iz Tuzle" }), 403, "FORBIDDEN");
    // Under his own institution's address the Sarajevo announcement does not exist.
    expectProblem(await tz.patch(`/institutions/${w.instTz.slug}/announcements/${id}`, { title: "Izmijenio službenik iz Tuzle" }), 404, "NOT_FOUND");
    expect((await t.db.officialAnnouncement.findUniqueOrThrow({ where: { id } })).title).toBe(body.title);
    expect((await as("officer").patch(`/institutions/${w.instSa.slug}/announcements/${id}`, { title: "Radovi na vodovodu, novi termin" })).status).toBe(200);
  });

  it("T-AUTHZ-CITY-06 a Tuzla officer cannot endorse a Sarajevo initiative or withdraw its endorsement", async () => {
    const i = await sarajevoInitiative();
    const endorsedBy = async () => (await t.db.citizenInitiative.findUniqueOrThrow({ where: { id: i.id } })).endorsedByInstitutionId;
    const tz = as("officerTz");
    for (const institutionId of [w.instTz.id, w.instSa.id]) {
      expectProblem(await tz.put(`/initiatives/${i.id}/endorsement`, { institutionId }), 403, "FORBIDDEN");
    }
    expect(await endorsedBy()).toBeNull();
    expect((await as("officer").put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instSa.id })).status).toBe(200);
    expectProblem(await tz.del(`/initiatives/${i.id}/endorsement`), 403, "FORBIDDEN");
    expect(await endorsedBy()).toBe(w.instSa.id);
  });
});
