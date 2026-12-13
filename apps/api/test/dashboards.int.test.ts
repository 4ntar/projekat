// Dashboards against the real DB (Phase 14.5, docs/TESTING.md §4.3j): the staff command centre's numbers equal
// direct SQL counts on a fixture (T-DASH-01), the overdue queue filter and the command-centre map follow the
// same definitions and stay inside the actor's institutions and cities (T-DASH-02); the leadership overview's
// numbers equal direct counts, city-wide and for one municipality (T-DASH-03), only the city's leadership and
// Super Admins read it, and since Phase 15.2 the city's staff (T-DASH-04), a municipal leader opens on their municipality (T-DASH-05), and only a
// Super Admin grants LEADERSHIP, only where it belongs, with no staff authority (T-DASH-06). The route × actor
// matrix (leader archetype) covers every other route.
import { ACTIVE_STATUSES, KPI_MIN_N, leadershipOverviewSchema, sessionResponseSchema, workspaceOverviewSchema, workspaceReportRowSchema, type LeadershipOverview, type ReportStatus } from "@mojgrad/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, createUnitAt, insertReport, offset, SARAJEVO, TUZLA } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = new Date("2026-12-12T09:00:00.000Z");
const at = (days: number) => new Date(START.getTime() + days * DAY_MS);
const t = createTestApp({ TRUST_PROXY: "1" });

type Who = "officer" | "officerBoth" | "officerOther" | "officerTz" | "workerA1" | "workerA2" | "workerOther" | "leaderCity" | "leaderCentar" | "leaderTz" | "superAdmin";
const w = {} as {
  sarajevo: { id: string; slug: string };
  tuzla: { id: string; slug: string };
  category: { id: string };
  inst: { id: string; slug: string; name: string };
  other: { id: string; slug: string; name: string };
  instTz: { id: string; slug: string; name: string };
  superAdmin: TestUser;
  author: TestUser;
  users: Record<Who, TestUser>;
  memberships: Record<"workerA1" | "workerA2" | "workerOther", string>;
  reports: Record<string, { id: string; number: number }>;
};

const sessions = new Map<string, { agent: ReturnType<typeof browser>; s: SignedIn }>();
async function as(who: Who) {
  const user = w.users[who];
  let entry = sessions.get(user.id);
  if (!entry) {
    const agent = browser(t.app);
    entry = { agent, s: await signIn(agent, user) };
    sessions.set(user.id, entry);
  }
  const { agent, s } = entry;
  return {
    get: (p: string) => agent.get(`${API}${p}`),
    post: (p: string, body: object) => agent.post(`${API}${p}`).set("X-CSRF-Token", s.csrfToken).send(body),
  };
}

/** A visible report in Sarajevo (by default) with its active assignment, estimate and history of assignments. */
async function report(
  key: string,
  input: {
    status: ReportStatus;
    institutionId?: string;
    endedInstitutionId?: string;
    estimatedResolutionAt?: Date;
    contentState?: "VISIBLE" | "HIDDEN";
    cityId?: string;
    createdAt?: Date;
    north?: number;
  },
) {
  const cityId = input.cityId ?? w.sarajevo.id;
  const point = offset(cityId === w.sarajevo.id ? SARAJEVO.center : TUZLA.center, input.north ?? 0, 0);
  const r = await insertReport(t.db, {
    cityId,
    categoryId: w.category.id,
    authorId: w.author.id,
    status: input.status,
    title: `Prijava ${key}`,
    createdAt: input.createdAt ?? at(-20),
    ...(input.contentState === "HIDDEN" ? { contentState: "HIDDEN", hiddenReason: "Spam" } : {}),
    ...point,
  });
  if (input.estimatedResolutionAt) await t.db.report.update({ where: { id: r.id }, data: { estimatedResolutionAt: input.estimatedResolutionAt } });
  if (input.endedInstitutionId) {
    await t.db.reportAssignment.create({ data: { reportId: r.id, institutionId: input.endedInstitutionId, assignedById: w.superAdmin.id, endedAt: at(-10) } });
  }
  if (input.institutionId) await t.db.reportAssignment.create({ data: { reportId: r.id, institutionId: input.institutionId, assignedById: w.superAdmin.id } });
  w.reports[key] = { id: r.id, number: r.number };
  return r;
}

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  t.clock.set(START.toISOString());
  const db = t.db;
  w.reports = {};
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.inst = await createInstitution(db, { cityId: w.sarajevo.id, name: "Komunalna služba Sarajevo" });
  w.other = await createInstitution(db, { cityId: w.sarajevo.id, name: "Služba za javnu rasvjetu Sarajevo" });
  w.instTz = await createInstitution(db, { cityId: w.tuzla.id, name: "Gradska uprava Tuzla" });
  w.superAdmin = await createUser(db, { role: "SUPER_ADMIN", displayName: "Super Admin" });
  w.author = await createUser(db, { displayName: "Autorica" });
  w.users = {
    officer: await createUser(db, { displayName: "Službenica Komunalne" }),
    officerBoth: await createUser(db, { displayName: "Službenik obje službe" }),
    officerOther: await createUser(db, { displayName: "Službenik Rasvjete" }),
    officerTz: await createUser(db, { displayName: "Službenica Tuzla" }),
    workerA1: await createUser(db, { displayName: "Radnik Amer" }),
    workerA2: await createUser(db, { displayName: "Radnica Belma" }),
    workerOther: await createUser(db, { displayName: "Radnik Rasvjete" }),
    leaderCity: await createUser(db, { displayName: "Gradonačelnica" }),
    leaderCentar: await createUser(db, { displayName: "Načelnik Centra" }),
    leaderTz: await createUser(db, { displayName: "Gradonačelnik Tuzle" }),
    superAdmin: w.superAdmin,
  };
  const grant = (who: Who, institutionId: string, role: "OFFICER" | "WORKER" = "OFFICER") =>
    createMembership(db, { userId: w.users[who].id, institutionId, grantedById: w.superAdmin.id, role });
  await grant("officer", w.inst.id);
  await grant("officerBoth", w.inst.id);
  await grant("officerBoth", w.other.id);
  await grant("officerOther", w.other.id);
  await grant("officerTz", w.instTz.id);
  w.memberships = {
    workerA1: (await grant("workerA1", w.inst.id, "WORKER")).id,
    workerA2: (await grant("workerA2", w.inst.id, "WORKER")).id,
    workerOther: (await grant("workerOther", w.other.id, "WORKER")).id,
  };

  // Sarajevo. "Mine" below = assigned now to Komunalna služba (w.inst).
  await report("unassigned", { status: "SUBMITTED", north: 100 });
  await report("unassignedOld", { status: "UNDER_REVIEW", createdAt: at(-60), north: 200 });
  await report("mineOverdue", { status: "VERIFIED", institutionId: w.inst.id, estimatedResolutionAt: at(-1), north: 300 });
  await report("mineOnTime", { status: "IN_PROGRESS", institutionId: w.inst.id, estimatedResolutionAt: at(5), north: 400 });
  await report("mineReopened", { status: "REOPENED", institutionId: w.inst.id, north: 500 });
  await report("mineResolved", { status: "RESOLVED", institutionId: w.inst.id, estimatedResolutionAt: at(-3), createdAt: at(-200), north: 600 });
  await report("mineHidden", { status: "VERIFIED", institutionId: w.inst.id, estimatedResolutionAt: at(-2), contentState: "HIDDEN", north: 700 });
  await report("movedAway", { status: "VERIFIED", endedInstitutionId: w.inst.id, institutionId: w.other.id, north: 800 });
  await report("otherOverdue", { status: "PLANNED", institutionId: w.other.id, estimatedResolutionAt: at(-3), north: 900 });
  await report("otherResolved", { status: "RESOLVED", institutionId: w.other.id, north: 1000 });
  // Tuzla.
  await report("tuzla", { status: "VERIFIED", institutionId: w.instTz.id, estimatedResolutionAt: at(-1), cityId: w.tuzla.id });

  // Field work: one task of each active state for Komunalna služba, an approved one, and one of the other service.
  const task = (key: string, worker: "workerA1" | "workerA2" | "workerOther", state: "OPEN" | "SUBMITTED" | "RETURNED" | "APPROVED") =>
    db.workTask.create({
      data: {
        reportId: w.reports[key]!.id,
        institutionId: worker === "workerOther" ? w.other.id : w.inst.id,
        membershipId: w.memberships[worker],
        workerId: w.users[worker].id,
        createdById: w.users.officer.id,
        instructions: "Zakrpiti udarnu rupu i postaviti znak upozorenja.",
        state,
        ...(state === "SUBMITTED" || state === "APPROVED" ? { submittedAt: at(-1) } : {}),
        ...(state === "RETURNED" || state === "APPROVED" ? { reviewedAt: at(-1), reviewedById: w.users.officer.id } : {}),
      },
    });
  await task("mineOverdue", "workerA1", "OPEN");
  await task("mineOnTime", "workerA2", "SUBMITTED");
  await task("mineReopened", "workerA1", "RETURNED");
  await task("mineResolved", "workerA2", "APPROVED");
  await task("otherOverdue", "workerOther", "OPEN");

  // Citizens' answers to „Je li riješeno?".
  const voter = () => createUser(db, {});
  const feedback = async (key: string, type: "CONFIRMED_RESOLVED" | "NOT_RESOLVED", createdAt: Date, comment: string | null) =>
    db.resolutionFeedback.create({ data: { reportId: w.reports[key]!.id, userId: (await voter()).id, resolutionCycle: 1, type, comment, createdAt } });
  await feedback("mineResolved", "CONFIRMED_RESOLVED", at(-2), "Sve je popravljeno, hvala.");
  await feedback("mineResolved", "NOT_RESOLVED", at(-1), null);
  await feedback("mineResolved", "NOT_RESOLVED", at(-5), "Rupa se opet otvorila na istom mjestu.");
  await feedback("mineResolved", "CONFIRMED_RESOLVED", at(-120), "Staro mišljenje, izvan perioda.");
  await feedback("otherResolved", "CONFIRMED_RESOLVED", at(-1), "Rasvjeta radi.");
});
afterAll(async () => {
  await t.close();
});

const overviewOf = async (who: Who, city = w.sarajevo.slug) => {
  const res = await (await as(who)).get(`/workspace/overview?city=${city}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return workspaceOverviewSchema.parse(res.body.data);
};
const queueTotal = async (who: Who, query: string) => {
  const res = await (await as(who)).get(`/workspace/reports?city=${w.sarajevo.slug}&pageSize=100&${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return { total: res.body.meta.total as number, numbers: z.array(workspaceReportRowSchema).parse(res.body.data).map((r) => r.number) };
};

describe("T-DASH-01 the command centre's numbers equal direct counts", () => {
  it("mine: open, overdue and by status count only visible active reports assigned now to the actor's institutions", async () => {
    const o = await overviewOf("officer");
    expect(o.mine.institutions).toEqual([{ slug: w.inst.slug, name: w.inst.name }]);
    const byStatus = await t.db.$queryRaw<{ status: string; n: number }[]>`
      SELECT r.status::text AS status, count(*)::int AS n FROM reports r
      WHERE r.city_id = ${w.sarajevo.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
        AND r.status IN ('SUBMITTED','UNDER_REVIEW','VERIFIED','PLANNED','IN_PROGRESS','REOPENED')
        AND EXISTS (SELECT 1 FROM report_assignments a WHERE a.report_id = r.id AND a.ended_at IS NULL AND a.institution_id = ${w.inst.id}::uuid)
      GROUP BY r.status`;
    const [overdue] = await t.db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM reports r
      WHERE r.city_id = ${w.sarajevo.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
        AND r.status IN ('SUBMITTED','UNDER_REVIEW','VERIFIED','PLANNED','IN_PROGRESS','REOPENED')
        AND r.estimated_resolution_at < ${START}
        AND EXISTS (SELECT 1 FROM report_assignments a WHERE a.report_id = r.id AND a.ended_at IS NULL AND a.institution_id = ${w.inst.id}::uuid)`;
    const order = ["SUBMITTED", "UNDER_REVIEW", "VERIFIED", "PLANNED", "IN_PROGRESS", "REOPENED"];
    expect(o.mine.byStatus).toEqual(byStatus.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((g) => ({ status: g.status, count: g.n })));
    expect(o.mine.open).toBe(byStatus.reduce((n, g) => n + g.n, 0));
    expect(o.mine.overdue).toBe(overdue!.n);
    // The fixture's own answer, so the SQL above cannot drift into agreeing with a wrong handler:
    // the hidden, resolved and moved-away reports are left out.
    expect(o.mine).toMatchObject({ open: 3, overdue: 1 });
    expect(o.mine.byStatus).toEqual([
      { status: "VERIFIED", count: 1 },
      { status: "IN_PROGRESS", count: 1 },
      { status: "REOPENED", count: 1 },
    ]);
    // The city-wide numbers keep their meaning (ARCHITECTURE §10.3): overdue is every visible active report
    // past its estimate, whoever holds it.
    const [cityOverdue] = await t.db.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM reports r
      WHERE r.city_id = ${w.sarajevo.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
        AND r.status IN ('SUBMITTED','UNDER_REVIEW','VERIFIED','PLANNED','IN_PROGRESS','REOPENED')
        AND r.estimated_resolution_at < ${START}`;
    expect(o.overdue).toBe(cityOverdue!.n);
    expect(o.overdue).toBe(2);
  });

  it("field work: active tasks by state and per worker, waiting for review first", async () => {
    const o = await overviewOf("officer");
    const byState = await t.db.$queryRaw<{ state: string; n: number }[]>`
      SELECT state::text AS state, count(*)::int AS n FROM work_tasks
      WHERE institution_id = ${w.inst.id}::uuid AND state IN ('OPEN','SUBMITTED','RETURNED') GROUP BY state`;
    const of = (state: string) => byState.find((g) => g.state === state)?.n ?? 0;
    expect(o.fieldWork).toMatchObject({ submitted: of("SUBMITTED"), open: of("OPEN"), returned: of("RETURNED") });
    expect(o.fieldWork).toMatchObject({ submitted: 1, open: 1, returned: 1 });
    expect(o.fieldWork!.workers).toEqual([
      { membershipId: w.memberships.workerA2, displayName: "Radnica Belma", institutionName: w.inst.name, submitted: 1, open: 0, returned: 0 },
      { membershipId: w.memberships.workerA1, displayName: "Radnik Amer", institutionName: w.inst.name, submitted: 0, open: 1, returned: 1 },
    ]);
    // An institution with no workers and no tasks gets no card at all.
    expect((await overviewOf("officerTz", w.tuzla.slug)).fieldWork).toBeNull();
  });

  it("feedback: the answers of the last 90 days on the actor's institutions' reports, and the latest comments", async () => {
    const o = await overviewOf("officer");
    const since = new Date(START.getTime() - 90 * DAY_MS);
    const byType = await t.db.$queryRaw<{ type: string; n: number }[]>`
      SELECT f.type::text AS type, count(*)::int AS n FROM resolution_feedback f JOIN reports r ON r.id = f.report_id
      WHERE f.created_at >= ${since} AND r.city_id = ${w.sarajevo.id}::uuid AND r.content_state = 'VISIBLE' AND r.deleted_at IS NULL
        AND EXISTS (SELECT 1 FROM report_assignments a WHERE a.report_id = r.id AND a.ended_at IS NULL AND a.institution_id = ${w.inst.id}::uuid)
      GROUP BY f.type`;
    const of = (type: string) => byType.find((g) => g.type === type)?.n ?? 0;
    expect(o.feedback).toMatchObject({ days: 90, confirmed: of("CONFIRMED_RESOLVED"), notResolved: of("NOT_RESOLVED") });
    expect(o.feedback).toMatchObject({ confirmed: 1, notResolved: 2 });
    // Only answers with a comment, newest first, with no author.
    expect(o.feedback.latest.map((f) => [f.reportNumber, f.type, f.comment])).toEqual([
      [w.reports.mineResolved!.number, "CONFIRMED_RESOLVED", "Sve je popravljeno, hvala."],
      [w.reports.mineResolved!.number, "NOT_RESOLVED", "Rupa se opet otvorila na istom mjestu."],
    ]);
    expect(JSON.stringify(o.feedback)).not.toMatch(/Građanin|userId|author/);
  });
});

describe("T-DASH-02 the overdue queue and the map stay within the actor's institutions and cities", () => {
  it("the overdue filter matches the overview, alone and with „moja institucija“", async () => {
    const o = await overviewOf("officer");
    const all = await queueTotal("officer", "overdue=true");
    expect(all.total).toBe(o.overdue);
    expect(all.numbers.sort()).toEqual([w.reports.mineOverdue!.number, w.reports.otherOverdue!.number].sort());
    const mine = await queueTotal("officer", "overdue=true&assigned=my_institution");
    expect(mine.total).toBe(o.mine.overdue);
    expect(mine.numbers).toEqual([w.reports.mineOverdue!.number]);
    // A closed status is never overdue, whatever the filter asks for.
    expect((await queueTotal("officer", "overdue=true&status=RESOLVED")).total).toBe(0);
    expectProblem(await (await as("officer")).get(`/workspace/reports?city=${w.sarajevo.slug}&overdue=da`), 400, "VALIDATION_FAILED");
  });

  it("the map shows the visible active reports of the actor's institutions only", async () => {
    const points = async (who: Who) => {
      const res = await (await as(who)).get(`/workspace/map?city=${w.sarajevo.slug}`);
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      expect(res.headers["cache-control"]).toBe("private, no-store");
      expect(res.body.data.truncated).toBe(false);
      expect(res.body.data.total).toBe(res.body.data.points.length);
      return (res.body.data.points as { number: number }[]).map((p) => p.number).sort();
    };
    const n = (...keys: string[]) => keys.map((k) => w.reports[k]!.number).sort();
    expect(await points("officer")).toEqual(n("mineOverdue", "mineOnTime", "mineReopened"));
    expect(await points("officerOther")).toEqual(n("movedAway", "otherOverdue"));
    expect(await points("officerBoth")).toEqual(n("mineOverdue", "mineOnTime", "mineReopened", "movedAway", "otherOverdue"));
    // Another city's staff and workers are refused; an unknown city is not found.
    expectProblem(await (await as("officerTz")).get(`/workspace/map?city=${w.sarajevo.slug}`), 403, "FORBIDDEN");
    expectProblem(await (await as("officer")).get(`/workspace/map?city=${w.tuzla.slug}`), 403, "FORBIDDEN");
    expectProblem(await (await as("workerA1")).get(`/workspace/map?city=${w.sarajevo.slug}`), 403, "FORBIDDEN");
    expectProblem(await (await as("officer")).get("/workspace/map?city=nema-takvog"), 404, "NOT_FOUND");
  });

  it("an officer of two services sees both in „mine“, and nothing of another city", async () => {
    const o = await overviewOf("officerBoth");
    expect(o.mine.institutions.map((i) => i.slug).sort()).toEqual([w.inst.slug, w.other.slug].sort());
    expect(o.mine).toMatchObject({ open: 5, overdue: 2 });
    expect(o.fieldWork).toMatchObject({ submitted: 1, open: 2, returned: 1 });
    expect(o.fieldWork!.workers.map((x) => x.displayName)).toEqual(["Radnica Belma", "Radnik Amer", "Radnik Rasvjete"]);
    const tz = await overviewOf("officerTz", w.tuzla.slug);
    expect(tz.mine).toMatchObject({ open: 1, overdue: 1 });
    expect(tz.feedback).toMatchObject({ confirmed: 0, notResolved: 0, latest: [] });
  });
});

// ───────────────────────── city leadership (T-DASH-03..06) ─────────────────────────

const l = {} as {
  cityAdmin: { id: string; slug: string; name: string };
  opcinaCentar: { id: string; slug: string; name: string };
  utility: { id: string; slug: string; name: string };
  centar: { id: string; name: string };
  kosevo: { id: string; name: string };
  noviGrad: { id: string; name: string };
  tuzlaUnit: { id: string; name: string };
};

const hours = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 3_600_000;
/** The median the API must show: hours to a tenth, withheld below KPI_MIN_N. */
function medianOf(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  if (n < KPI_MIN_N) return { value: null, n };
  const mid = (n - 1) / 2;
  const v = (sorted[Math.floor(mid)]! + sorted[Math.ceil(mid)]!) / 2;
  return { value: Math.round(v * 10) / 10, n };
}

/** Every leadership KPI, counted directly through Prisma (another code path than the overview's SQL). */
async function directKpis(o: LeadershipOverview, unitIds: string[] | null) {
  const from = new Date(o.period.from);
  const to = new Date(o.period.to);
  const visible = { cityId: w.sarajevo.id, contentState: "VISIBLE" as const, deletedAt: null, ...(unitIds ? { adminUnitId: { in: unitIds } } : {}) };
  const active = { in: [...ACTIVE_STATUSES] };
  const [open, overdue, unassigned, created, resolvedRows, firstRows, resolutions, feedback] = await Promise.all([
    t.db.report.count({ where: { ...visible, status: active } }),
    t.db.report.count({ where: { ...visible, status: active, estimatedResolutionAt: { lt: START } } }),
    t.db.report.count({ where: { ...visible, status: active, assignments: { none: { endedAt: null } } } }),
    t.db.report.count({ where: { ...visible, createdAt: { gte: from, lt: to } } }),
    t.db.report.findMany({ where: { ...visible, resolvedAt: { gte: from, lt: to } }, select: { createdAt: true, resolvedAt: true } }),
    t.db.report.findMany({ where: { ...visible, firstResponseAt: { gte: from, lt: to } }, select: { createdAt: true, firstResponseAt: true } }),
    t.db.reportStatusHistory.findMany({ where: { toStatus: "RESOLVED", createdAt: { gte: from, lt: to }, report: visible }, select: { reportId: true, createdAt: true } }),
    t.db.resolutionFeedback.findMany({ where: { createdAt: { gte: from, lt: to }, report: visible }, select: { type: true } }),
  ]);
  let reopened = 0;
  for (const h of resolutions) {
    if (await t.db.reportStatusHistory.count({ where: { reportId: h.reportId, toStatus: "REOPENED", createdAt: { gt: h.createdAt } } })) reopened++;
  }
  const confirmed = feedback.filter((f) => f.type === "CONFIRMED_RESOLVED").length;
  return {
    open,
    overdue,
    unassigned,
    created,
    resolved: resolvedRows.length,
    medianFirstResponseHours: medianOf(firstRows.map((r) => hours(r.createdAt, r.firstResponseAt!))),
    medianResolutionHours: medianOf(resolvedRows.map((r) => hours(r.createdAt, r.resolvedAt!))),
    reopenRate: { value: resolutions.length >= KPI_MIN_N ? reopened / resolutions.length : null, resolutions: resolutions.length, reopened },
    satisfaction: { value: feedback.length >= KPI_MIN_N ? confirmed / feedback.length : null, confirmed, answers: feedback.length },
  };
}

const leadership = async (who: Who, city = w.sarajevo.slug, query = "") => {
  const res = await (await as(who)).get(`/leadership/cities/${city}/overview${query}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  expect(res.headers["cache-control"]).toBe("private, no-store");
  return leadershipOverviewSchema.parse(res.body.data);
};

describe("city leadership", () => {
  beforeAll(async () => {
    const db = t.db;
    l.cityAdmin = await createInstitution(db, { cityId: w.sarajevo.id, name: "Gradska uprava Sarajevo" });
    l.opcinaCentar = await createInstitution(db, { cityId: w.sarajevo.id, name: "Općinske službe Centar", type: "MUNICIPALITY" });
    l.utility = await createInstitution(db, { cityId: w.sarajevo.id, name: "Vodovod Sarajevo", type: "PUBLIC_UTILITY" });
    l.centar = await createUnitAt(db, { cityId: w.sarajevo.id, name: "Centar", type: "MUNICIPALITY", ...SARAJEVO.center });
    l.kosevo = await createUnitAt(db, { cityId: w.sarajevo.id, name: "Koševo", parentId: l.centar.id, ...SARAJEVO.center });
    l.noviGrad = await createUnitAt(db, { cityId: w.sarajevo.id, name: "Novi Grad", type: "MUNICIPALITY", ...SARAJEVO.center });
    l.tuzlaUnit = await createUnitAt(db, { cityId: w.tuzla.id, name: "Tuzla centar", type: "MUNICIPALITY", ...TUZLA.center });
    await db.institutionJurisdiction.create({ data: { institutionId: l.opcinaCentar.id, adminUnitId: l.centar.id } });
    const lead = (who: Who, institutionId: string) => createMembership(db, { userId: w.users[who].id, institutionId, grantedById: w.superAdmin.id, role: "LEADERSHIP" });
    await lead("leaderCity", l.cityAdmin.id);
    await lead("leaderCentar", l.opcinaCentar.id);
    await lead("leaderTz", w.instTz.id);

    const inUnit = async (key: string, unitId: string, input: Parameters<typeof report>[1], extra: Record<string, unknown> = {}) => {
      await report(key, input);
      await db.report.update({ where: { id: w.reports[key]!.id }, data: { adminUnitId: unitId, ...extra } });
    };
    // Centar: one open report in Koševo, one resolved on the municipality itself (with a confirmation).
    await inUnit("kosevoOpen", l.kosevo.id, { status: "VERIFIED", institutionId: w.inst.id, createdAt: at(-5) }, { firstResponseAt: at(-4) });
    await inUnit("centarResolved", l.centar.id, { status: "RESOLVED", institutionId: w.inst.id, createdAt: at(-3) }, { resolvedAt: at(-1), resolutionCycle: 1 });
    await db.reportStatusHistory.create({ data: { reportId: w.reports.centarResolved!.id, fromStatus: "IN_PROGRESS", toStatus: "RESOLVED", createdAt: at(-1) } });
    const voter = await createUser(db, {});
    await db.resolutionFeedback.create({ data: { reportId: w.reports.centarResolved!.id, userId: voter.id, resolutionCycle: 1, type: "CONFIRMED_RESOLVED", createdAt: at(-0.5) } });
    // Novi Grad: an overdue one, a reopened one, and five resolved in the period (medians need N ≥ 5).
    await inUnit("noviGradOverdue", l.noviGrad.id, { status: "IN_PROGRESS", institutionId: w.other.id, estimatedResolutionAt: at(-2), createdAt: at(-10) });
    await inUnit("noviGradReopened", l.noviGrad.id, { status: "REOPENED", institutionId: w.other.id, createdAt: at(-40) });
    await db.reportStatusHistory.create({ data: { reportId: w.reports.noviGradReopened!.id, fromStatus: "IN_PROGRESS", toStatus: "RESOLVED", createdAt: at(-20) } });
    await db.reportStatusHistory.create({ data: { reportId: w.reports.noviGradReopened!.id, fromStatus: "RESOLVED", toStatus: "REOPENED", createdAt: at(-15) } });
    for (const [i, h] of [10, 20, 30, 40, 50].entries()) {
      const createdAt = at(-12 + i);
      await inUnit(`noviGradResolved${i}`, l.noviGrad.id, { status: "RESOLVED", institutionId: w.other.id, createdAt }, {
        resolvedAt: new Date(createdAt.getTime() + h * 3_600_000),
        firstResponseAt: new Date(createdAt.getTime() + (i + 1) * 3_600_000),
        resolutionCycle: 1,
      });
      await db.reportStatusHistory.create({ data: { reportId: w.reports[`noviGradResolved${i}`]!.id, fromStatus: "IN_PROGRESS", toStatus: "RESOLVED", createdAt: new Date(createdAt.getTime() + h * 3_600_000) } });
    }
    // Initiatives: one endorsed (listed), one endorsed but hidden and one not endorsed (neither listed).
    const initiative = (title: string, data: Record<string, unknown>) =>
      db.citizenInitiative.create({ data: { cityId: w.sarajevo.id, organizerId: w.author.id, category: "CLEANUP", title, description: "Okupljamo se da očistimo obalu i odvojimo otpad.", goal: "Čista obala", ...data } });
    await initiative("Čišćenje obale Miljacke", { endorsedByInstitutionId: l.cityAdmin.id, endorsedAt: at(-2) });
    await initiative("Sakrivena akcija", { endorsedByInstitutionId: l.cityAdmin.id, endorsedAt: at(-1), contentState: "HIDDEN", hiddenReason: "Spam" });
    await initiative("Sadnja drveća", {});
  });

  describe("T-DASH-03 every number equals a direct count", () => {
    it("city-wide: KPIs, institutions, areas, categories, trend and endorsed initiatives", async () => {
      const o = await leadership("leaderCity");
      expect(o.unit).toBeNull();
      expect(o.city).toEqual({ slug: w.sarajevo.slug, name: "Sarajevo" });
      expect(Date.parse(o.period.to) - Date.parse(o.period.from)).toBe(30 * DAY_MS);
      expect(o.units.map((u) => u.name)).toEqual(["Centar", "Novi Grad"]);
      expect(o.kpis).toEqual(await directKpis(o, null));
      // The fixture's own medians: Novi Grad's five resolutions plus the others resolved in the period.
      expect(o.kpis.medianResolutionHours.n).toBeGreaterThanOrEqual(KPI_MIN_N);
      expect(o.kpis.medianResolutionHours.value).not.toBeNull();

      // Institutions: every active one of the city, by name, each counted directly.
      const active = await t.db.institution.findMany({ where: { cityId: w.sarajevo.id, isActive: true }, select: { slug: true, name: true } });
      expect(o.institutions.map((i) => i.slug)).toEqual(active.sort((a, b) => a.name.localeCompare(b.name, "bs")).map((i) => i.slug));
      const from = new Date(o.period.from);
      const to = new Date(o.period.to);
      for (const row of o.institutions) {
        const mine = { cityId: w.sarajevo.id, contentState: "VISIBLE" as const, deletedAt: null, assignments: { some: { endedAt: null, institution: { slug: row.slug } } } };
        const resolvedRows = await t.db.report.findMany({ where: { ...mine, resolvedAt: { gte: from, lt: to } }, select: { createdAt: true, resolvedAt: true } });
        expect(row, row.name).toMatchObject({
          open: await t.db.report.count({ where: { ...mine, status: { in: [...ACTIVE_STATUSES] } } }),
          overdue: await t.db.report.count({ where: { ...mine, status: { in: [...ACTIVE_STATUSES] }, estimatedResolutionAt: { lt: START } } }),
          resolved: resolvedRows.length,
          medianResolutionHours: medianOf(resolvedRows.map((r) => hours(r.createdAt, r.resolvedAt!))),
        });
      }

      // Areas: the municipalities with everything inside them, and the reports without an area.
      const areaCount = async (unitIds: string[] | null) => {
        const where = { cityId: w.sarajevo.id, contentState: "VISIBLE" as const, deletedAt: null, adminUnitId: unitIds ? { in: unitIds } : null };
        return {
          created: await t.db.report.count({ where: { ...where, createdAt: { gte: from, lt: to } } }),
          open: await t.db.report.count({ where: { ...where, status: { in: [...ACTIVE_STATUSES] } } }),
        };
      };
      expect(o.areas).toEqual([
        { unit: l.centar, ...(await areaCount([l.centar.id, l.kosevo.id])) },
        { unit: l.noviGrad, ...(await areaCount([l.noviGrad.id])) },
        { unit: null, ...(await areaCount(null)) },
      ]);
      expect(o.areas[0]).toMatchObject({ created: 2, open: 1 });

      // Categories (one in this fixture) and the trend add up to the KPIs.
      expect(o.categories).toEqual([{ category: expect.objectContaining({ id: w.category.id }), created: o.kpis.created }]);
      expect(o.trend.interval).toBe("day");
      expect(o.trend.points).toHaveLength(30);
      expect(o.trend.points.reduce((n, p) => n + p.created, 0)).toBe(o.kpis.created);
      expect(o.trend.points.reduce((n, p) => n + p.resolved, 0)).toBe(o.kpis.resolved);

      expect(o.endorsedInitiatives).toEqual([
        expect.objectContaining({ title: "Čišćenje obale Miljacke", status: "OPEN", endorsedBy: { slug: l.cityAdmin.slug, name: l.cityAdmin.name } }),
      ]);
    });

    it("one municipality: everything inside it, and its own areas", async () => {
      const o = await leadership("leaderCity", w.sarajevo.slug, `?unit=${l.noviGrad.id}&range=90d`);
      expect(o.unit).toEqual(l.noviGrad);
      expect(o.period.preset).toBe("90d");
      expect(o.kpis).toEqual(await directKpis(o, [l.noviGrad.id]));
      // Exact values of the fixture: one overdue, the reopened one; five resolutions of 10–50 h and first answers of 1–5 h.
      expect(o.kpis).toMatchObject({ open: 2, overdue: 1, unassigned: 0, resolved: 5 });
      expect(o.kpis.medianResolutionHours).toEqual({ value: 30, n: 5 });
      expect(o.kpis.medianFirstResponseHours).toEqual({ value: 3, n: 5 });
      expect(o.kpis.reopenRate).toEqual({ value: 1 / 6, resolutions: 6, reopened: 1 });
      expect(o.kpis.satisfaction).toEqual({ value: null, confirmed: 0, answers: 0 });
      // Novi Grad has no smaller areas in this fixture; all seven reports (created within 90 days) sit on the municipality itself.
      expect(o.areas).toEqual([{ unit: null, created: 7, open: 2 }]);
      const centar = await leadership("leaderCity", w.sarajevo.slug, `?unit=${l.centar.id}`);
      expect(centar.areas).toEqual([
        { unit: l.kosevo, created: 1, open: 1 },
        { unit: null, created: 1, open: 0 },
      ]);
      expect(centar.kpis).toEqual(await directKpis(centar, [l.centar.id, l.kosevo.id]));
      expect(centar.institutions.find((i) => i.slug === w.inst.slug)).toMatchObject({ open: 1, resolved: 1 });
      expect(centar.institutions.find((i) => i.slug === w.other.slug)).toMatchObject({ open: 0, overdue: 0, resolved: 0 });
    });
  });

  describe("T-DASH-04 only the city's leadership, its staff (Phase 15.2) and Super Admins read it", () => {
    it("refuses other cities and workers; the city's staff read it („Uvid“); a Super Admin opens any city", async () => {
      expectProblem(await (await as("leaderTz")).get(`/leadership/cities/${w.sarajevo.slug}/overview`), 403, "FORBIDDEN");
      expectProblem(await (await as("leaderCity")).get(`/leadership/cities/${w.tuzla.slug}/overview`), 403, "FORBIDDEN");
      expectProblem(await (await as("officerTz")).get(`/leadership/cities/${w.sarajevo.slug}/overview`), 403, "FORBIDDEN");
      expectProblem(await (await as("officer")).get(`/leadership/cities/${w.tuzla.slug}/overview`), 403, "FORBIDDEN");
      expectProblem(await (await as("workerA1")).get(`/leadership/cities/${w.sarajevo.slug}/overview`), 403, "FORBIDDEN");
      // A city-wide institution's officer opens on the whole city.
      expect((await leadership("officer", w.sarajevo.slug)).unit).toBeNull();
      expect((await leadership("superAdmin", w.tuzla.slug)).city.slug).toBe(w.tuzla.slug);
      expect((await leadership("leaderTz", w.tuzla.slug)).kpis.open).toBe(1);
      // A unit must be a municipality of this city.
      expectProblem(await (await as("leaderCity")).get(`/leadership/cities/${w.sarajevo.slug}/overview?unit=${l.tuzlaUnit.id}`), 404, "NOT_FOUND");
      expectProblem(await (await as("leaderCity")).get(`/leadership/cities/${w.sarajevo.slug}/overview?unit=${l.kosevo.id}`), 404, "NOT_FOUND");
      expectProblem(await (await as("leaderCity")).get("/leadership/cities/nema-takvog/overview"), 404, "NOT_FOUND");
      expectProblem(await (await as("leaderCity")).get(`/leadership/cities/${w.sarajevo.slug}/overview?range=custom`), 400, "VALIDATION_FAILED");
    });

    it("a leader has no staff authority: the workspace and staff writes refuse them", async () => {
      const leader = await as("leaderCity");
      expectProblem(await leader.get(`/workspace/overview?city=${w.sarajevo.slug}`), 403, "FORBIDDEN");
      expectProblem(await leader.get(`/workspace/reports?city=${w.sarajevo.slug}`), 403, "FORBIDDEN");
      expectProblem(await leader.post(`/reports/${w.reports.unassigned!.id}/comments`, { body: "Službeni odgovor rukovodstva.", asOfficial: true, institutionId: l.cityAdmin.id }), 403, "FORBIDDEN");
    });
  });

  describe("T-DASH-05 a municipal leader opens on their municipality", () => {
    it("defaults to the municipality of their institution; scope=city and other units stay open to them", async () => {
      expect((await leadership("leaderCentar")).unit).toEqual(l.centar);
      expect((await leadership("leaderCentar", w.sarajevo.slug, "?scope=city")).unit).toBeNull();
      expect((await leadership("leaderCentar", w.sarajevo.slug, `?unit=${l.noviGrad.id}`)).unit).toEqual(l.noviGrad);
      expect((await leadership("leaderCity")).unit).toBeNull();
      expect((await leadership("superAdmin")).unit).toBeNull();
    });
  });

  describe("T-DASH-06 granting LEADERSHIP", () => {
    it("only a Super Admin grants it, only in a city administration, municipality or district government; it gives no staff authority", async () => {
      const person = await createUser(t.db, { displayName: "Nova članica rukovodstva" });
      const body = { userEmail: person.email, role: "LEADERSHIP" };
      // An institution admin cannot grant memberships at all (route level), so the leadership role is no exception.
      expectProblem(await (await as("officer")).post(`/institutions/${l.cityAdmin.slug}/members`, body), 403, "FORBIDDEN");
      const admin = await as("superAdmin");
      expectProblem(await admin.post(`/institutions/${l.utility.slug}/members`, body), 422, "LEADERSHIP_NOT_ALLOWED");
      const department = await t.db.department.create({ data: { institutionId: l.cityAdmin.id, name: "Kabinet" } });
      expectProblem(await admin.post(`/institutions/${l.cityAdmin.slug}/members`, { ...body, departmentId: department.id }), 400, "VALIDATION_FAILED");
      expect(await t.db.institutionMembership.count({ where: { userId: person.id } })).toBe(0);
      const granted = await admin.post(`/institutions/${l.cityAdmin.slug}/members`, body);
      expect(granted.status, JSON.stringify(granted.body)).toBe(201);
      expect(await t.db.auditLog.count({ where: { action: "membership.granted", entityId: granted.body.data.membershipId } })).toBe(1);

      // The new leader's session lists the leadership apart from staff and follows the standard policy.
      const agent = browser(t.app);
      await signIn(agent, person);
      const session = sessionResponseSchema.parse((await agent.get(`${API}/auth/session`)).body).data;
      expect(session.memberships).toEqual([]);
      expect(session.workerMemberships).toEqual([]);
      expect(session.leadershipMemberships).toEqual([{ institutionSlug: l.cityAdmin.slug, institutionName: l.cityAdmin.name, citySlug: w.sarajevo.slug }]);
      const sessions = await t.db.session.findMany({ where: { userId: person.id, revokedAt: null }, select: { isPrivileged: true } });
      expect(sessions.map((x) => x.isPrivileged)).toEqual([false]);
      expect((await agent.get(`${API}/leadership/cities/${w.sarajevo.slug}/overview`)).status).toBe(200);
      expect((await agent.get(`${API}/workspace/context`)).status).toBe(403);
    });
  });
});
