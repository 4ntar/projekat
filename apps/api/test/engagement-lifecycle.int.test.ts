// Phases 5–7 against the real DB: votes (T-VOTE-*), follow/save, comments and official responses
// (T-COMMENT-*), staff lifecycle (T-LIFE-*), resolution feedback and reopening, workspace queue,
// public analytics (T-AN-*), notifications and institution profiles.
import { analyticsSummarySchema, commentSchema, institutionProfileSchema, notificationSchema, reportDetailSchema, voteResultSchema, workspaceReportRowSchema } from "@mojgrad/shared";
import { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, insertReport, SARAJEVO, TUZLA } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const t = createTestApp({ TRUST_PROXY: "1" });

const w = {} as {
  sarajevo: { id: string; slug: string };
  tuzla: { id: string; slug: string };
  category: { id: string; slug: string };
  instSa: { id: string; slug: string; name: string };
  instTz: { id: string; slug: string; name: string };
  admin: TestUser;
  staffSa: TestUser;
  staffTz: TestUser;
  author: TestUser;
  citizen: TestUser;
  unverified: TestUser;
};

type Who = "staffSa" | "staffTz" | "author" | "citizen" | "unverified";
const sessions = new Map<Who, { agent: ReturnType<typeof browser>; s: SignedIn }>();
async function as(who: Who) {
  let entry = sessions.get(who);
  if (!entry) {
    const agent = browser(t.app);
    entry = { agent, s: await signIn(agent, w[who]) };
    sessions.set(who, entry);
  }
  const { agent, s } = entry;
  const h = (req: ReturnType<typeof agent.get>) => req.set("X-CSRF-Token", s.csrfToken);
  return {
    get: (p: string) => agent.get(`${API}${p}`),
    put: (p: string, body?: object) => h(agent.put(`${API}${p}`)).send(body ?? {}),
    post: (p: string, body?: object) => h(agent.post(`${API}${p}`)).send(body ?? {}),
    patch: (p: string, body: object) => h(agent.patch(`${API}${p}`)).send(body),
    del: (p: string) => h(agent.delete(`${API}${p}`)),
  };
}
const report = (over: Partial<Parameters<typeof insertReport>[1]> = {}) =>
  insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, ...over });

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.admin = await createUser(db, { role: "SUPER_ADMIN" });
  w.staffSa = await createUser(db, { displayName: "Službenik Sarajevo" });
  w.staffTz = await createUser(db, { displayName: "Službenik Tuzla" });
  w.instSa = await createInstitution(db, { cityId: w.sarajevo.id, name: "Gradska uprava Sarajevo" });
  w.instTz = await createInstitution(db, { cityId: w.tuzla.id, name: "Gradska uprava Tuzla" });
  await createMembership(db, { userId: w.staffSa.id, institutionId: w.instSa.id, grantedById: w.admin.id });
  await createMembership(db, { userId: w.staffTz.id, institutionId: w.instTz.id, grantedById: w.admin.id });
  w.author = await createUser(db, { displayName: "Autor Prijave" });
  w.citizen = await createUser(db, { displayName: "Komšija" });
  w.unverified = await createUser(db, { emailVerified: false });
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await t.close();
});

describe("votes", () => {
  it("T-VOTE-01 support, switch, remove: counters follow the single vote", async () => {
    const r = await report();
    const c = await as("citizen");
    const up = await c.put(`/reports/${r.id}/vote`, { value: 1 });
    expect(up.status).toBe(200);
    expect(voteResultSchema.parse(up.body.data)).toEqual({ myVote: 1, upvoteCount: 1, downvoteCount: 0, net: 1 });
    expect((await c.put(`/reports/${r.id}/vote`, { value: -1 })).body.data).toEqual({ myVote: -1, upvoteCount: 0, downvoteCount: 1, net: -1 });
    expect((await c.del(`/reports/${r.id}/vote`)).body.data).toEqual({ myVote: null, upvoteCount: 0, downvoteCount: 0, net: 0 });
  });

  it("T-VOTE-02 the author cannot vote; closed and unverified are refused", async () => {
    const r = await report();
    expectProblem(await (await as("author")).put(`/reports/${r.id}/vote`, { value: 1 }), 403, "CANNOT_VOTE_OWN_REPORT");
    const closed = await report({ status: "RESOLVED" });
    expectProblem(await (await as("citizen")).put(`/reports/${closed.id}/vote`, { value: 1 }), 409, "VOTING_CLOSED");
    expectProblem(await (await as("unverified")).put(`/reports/${r.id}/vote`, { value: 1 }), 403, "EMAIL_NOT_VERIFIED");
  });

  it("T-VOTE-03 concurrent votes from many users never lose an increment (row lock)", async () => {
    const r = await report();
    const voters = await Promise.all(Array.from({ length: 8 }, () => createUser(t.db)));
    const agents = await Promise.all(
      voters.map(async (u) => {
        const a = browser(t.app);
        const s = await signIn(a, u);
        return { a, s };
      }),
    );
    const results = await Promise.all(agents.map(({ a, s }) => a.put(`${API}/reports/${r.id}/vote`).set("X-CSRF-Token", s.csrfToken).send({ value: 1 })));
    expect(results.every((x) => x.status === 200)).toBe(true);
    const row = await t.db.report.findUniqueOrThrow({ where: { id: r.id }, select: { upvoteCount: true } });
    expect(row.upvoteCount).toBe(8);
    expect(await t.db.reportVote.count({ where: { reportId: r.id } })).toBe(8);
  });
});

describe("follow and save", () => {
  it("is idempotent and keeps the follower counter exact", async () => {
    const r = await report();
    const c = await as("citizen");
    expect((await c.put(`/reports/${r.id}/follow`)).status).toBe(204);
    expect((await c.put(`/reports/${r.id}/follow`)).status).toBe(204);
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).followerCount).toBe(1);
    expect((await c.put(`/reports/${r.id}/save`)).status).toBe(204);
    const detail = reportDetailSchema.parse((await c.get(`/reports/ref/${r.number}`)).body.data);
    expect(detail.isFollowing).toBe(true);
    expect(detail.isSaved).toBe(true);
    await c.del(`/reports/${r.id}/follow`);
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).followerCount).toBe(0);
  });
});

describe("comments", () => {
  it("T-COMMENT-01 threads replies one level deep and counts comments", async () => {
    const r = await report();
    const c = await as("citizen");
    const top = await c.post(`/reports/${r.id}/comments`, { body: "Rupa je danas još veća." });
    expect(top.status).toBe(201);
    const reply = await (await as("author")).post(`/reports/${r.id}/comments`, { body: "Hvala na potvrdi!", parentId: top.body.data.id });
    // answering a reply attaches to the top-level comment
    const nested = await c.post(`/reports/${r.id}/comments`, { body: "Nema na čemu.", parentId: reply.body.data.id });
    expect(nested.body.data.parentId).toBe(top.body.data.id);
    const list = z.array(commentSchema).parse((await c.get(`/reports/${r.id}/comments`)).body.data);
    expect(list).toHaveLength(1);
    expect(list[0]?.replies).toHaveLength(2);
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).commentCount).toBe(3);
    const n = await t.db.notification.findMany({ where: { userId: w.citizen.id, type: "COMMENT_REPLY" } });
    expect(n.length).toBeGreaterThanOrEqual(1);
  });

  it("T-COMMENT-02 official responses: staff of the city only, first response recorded, author notified", async () => {
    const r = await report();
    expectProblem(await (await as("staffTz")).post(`/reports/${r.id}/comments`, { body: "Službeni odgovor.", asOfficial: true }), 403, "FORBIDDEN");
    const res = await (await as("staffSa")).post(`/reports/${r.id}/comments`, { body: "Ekipa izlazi na teren u četvrtak.", asOfficial: true });
    expect(res.status).toBe(201);
    const c = commentSchema.parse(res.body.data);
    expect(c.isOfficial).toBe(true);
    expect(c.institution?.slug).toBe(w.instSa.slug);
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).firstResponseAt).not.toBeNull();
    expect(await t.db.notification.count({ where: { userId: w.author.id, type: "REPORT_OFFICIAL_RESPONSE", reportId: r.id } })).toBe(1);
  });

  it("T-COMMENT-03 only the author edits; deletion keeps a placeholder for replies", async () => {
    const r = await report();
    const mine = (await (await as("citizen")).post(`/reports/${r.id}/comments`, { body: "Prvi komentar." })).body.data;
    expectProblem(await (await as("author")).patch(`/comments/${mine.id}`, { body: "Tuđa izmjena" }), 403, "FORBIDDEN");
    const edited = await (await as("citizen")).patch(`/comments/${mine.id}`, { body: "Prvi komentar, dopunjen." });
    expect(edited.body.data.editedAt).not.toBeNull();
    await (await as("author")).post(`/reports/${r.id}/comments`, { body: "Odgovor.", parentId: mine.id });
    expect((await (await as("citizen")).del(`/comments/${mine.id}`)).status).toBe(204);
    const list = (await (await as("citizen")).get(`/reports/${r.id}/comments`)).body.data;
    expect(list[0].body).toBeNull();
    expect(list[0].state).toBe("DELETED");
    expect(list[0].replies).toHaveLength(1);
  });
});

describe("lifecycle (staff)", () => {
  it("T-LIFE-01 valid move records history, notifies the author and sets first response", async () => {
    const r = await report();
    const res = await (await as("staffSa")).patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED", reason: "Potvrđeno na terenu." });
    expect(res.status).toBe(200);
    const d = reportDetailSchema.parse(res.body.data);
    expect(d.status).toBe("VERIFIED");
    expect(d.history.at(-1)).toMatchObject({ fromStatus: "SUBMITTED", toStatus: "VERIFIED", actor: { kind: "institution" } });
    const n = await t.db.notification.findFirstOrThrow({ where: { userId: w.author.id, reportId: r.id, type: "REPORT_STATUS_CHANGED" } });
    expect(n.data).toMatchObject({ toStatus: "VERIFIED" });
  });

  it("T-LIFE-02 stale expectedStatus 409, illegal move 409 with allowed targets, missing reason 400", async () => {
    const r = await report();
    const s = await as("staffSa");
    expectProblem(await s.patch(`/reports/${r.id}/status`, { expectedStatus: "VERIFIED", toStatus: "PLANNED" }), 409, "REPORT_STATUS_CONFLICT");
    const illegal = await s.patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "IN_PROGRESS" });
    expectProblem(illegal, 409, "REPORT_INVALID_TRANSITION");
    expect(illegal.body.meta.allowed).toContain("VERIFIED");
    expectProblem(await s.patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "REJECTED" }), 400, "REASON_REQUIRED");
  });

  it("T-LIFE-03 staff of another city and citizens cannot manage; duplicate target must be in the same city", async () => {
    const r = await report();
    expectProblem(await (await as("staffTz")).patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED" }), 403, "FORBIDDEN");
    expect((await (await as("citizen")).patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED" })).status).toBe(403);
    const other = await insertReport(t.db, { cityId: w.tuzla.id, categoryId: w.category.id, authorId: w.author.id, lat: TUZLA.center.lat, lng: TUZLA.center.lng });
    expectProblem(
      await (await as("staffSa")).patch(`/reports/${r.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "DUPLICATE", reason: "Već prijavljeno.", duplicateOfId: other.id }),
      422,
      "DUPLICATE_TARGET_INVALID",
    );
  });

  it("T-LIFE-04 assignment keeps exactly one active row and rejects institutions of another city", async () => {
    const r = await report();
    const s = await as("staffSa");
    expect((await s.put(`/reports/${r.id}/assignment`, { institutionId: w.instSa.id })).status).toBe(200);
    expect((await s.put(`/reports/${r.id}/assignment`, { institutionId: w.instSa.id, note: "Hitno" })).status).toBe(200);
    expect(await t.db.reportAssignment.count({ where: { reportId: r.id, endedAt: null } })).toBe(1);
    expectProblem(await s.put(`/reports/${r.id}/assignment`, { institutionId: w.instTz.id }), 422, "VALIDATION_FAILED");
  });

  it("T-LIFE-05 'not resolved' feedback once per cycle; accepting reopens and clears resolvedAt", async () => {
    const r = await report({ status: "RESOLVED", resolvedAt: new Date(Date.parse(START) - 2 * DAY_MS) });
    const c = await as("citizen");
    expect((await c.post(`/reports/${r.id}/resolution-feedback`, { type: "NOT_RESOLVED", comment: "I dalje je tu." })).status).toBe(204);
    expectProblem(await c.post(`/reports/${r.id}/resolution-feedback`, { type: "NOT_RESOLVED" }), 409, "FEEDBACK_ALREADY_GIVEN");
    // The public detail counts it, and the citizen is no longer asked.
    const detail = await (await as("citizen")).get(`/reports/${r.id}`);
    expect(detail.body.data.resolutionFeedback).toEqual({ confirmed: 0, notResolved: 1 });
    expect(detail.body.data.permissions.canGiveFeedback).toBe(false);
    const queue = await (await as("staffSa")).get(`/workspace/reopen-requests?city=${w.sarajevo.slug}`);
    const fb = queue.body.data.find((x: { report: { id: string } }) => x.report.id === r.id);
    expect(fb).toBeTruthy();
    const review = await (await as("staffSa")).post(`/reports/${r.id}/resolution-feedback/${fb.feedbackId}/review`, { outcome: "ACCEPT", note: "Ekipa se vraća." });
    expect(review.status).toBe(204);
    const row = await t.db.report.findUniqueOrThrow({ where: { id: r.id } });
    expect(row.status).toBe("REOPENED");
    expect(row.resolvedAt).toBeNull();
    // The cycle counts resolutions (DATABASE_DESIGN): reopening keeps it, resolving again starts cycle 2…
    expect(row.resolutionCycle).toBe(1);
    expectProblem(await (await as("staffSa")).post(`/reports/${r.id}/resolution-feedback/${fb.feedbackId}/review`, { outcome: "DECLINE", note: "x" }), 409, "CONFLICT");
    const s = await as("staffSa");
    expect((await s.patch(`/reports/${r.id}/status`, { expectedStatus: "REOPENED", toStatus: "RESOLVED", reason: "Ponovo sanirano." })).status).toBe(200);
    expect((await t.db.report.findUniqueOrThrow({ where: { id: r.id } })).resolutionCycle).toBe(2);
    // …in which the same citizen may answer again.
    expect((await c.post(`/reports/${r.id}/resolution-feedback`, { type: "CONFIRMED_RESOLVED" })).status).toBe(204);
  });
});

describe("workspace", () => {
  it("queue is staff-only per city and sorted by priority (critical first)", async () => {
    const low = await report({ title: "Manja rupa kod parka" });
    const critical = await report({ title: "Otvoren šaht nasred ceste" });
    await t.db.report.update({ where: { id: critical.id }, data: { severity: "CRITICAL" } });
    await t.db.report.update({ where: { id: low.id }, data: { severity: "LOW" } });
    const res = await (await as("staffSa")).get(`/workspace/reports?city=${w.sarajevo.slug}&pageSize=100`);
    expect(res.status).toBe(200);
    const rows = z.array(workspaceReportRowSchema).parse(res.body.data);
    expect(rows.findIndex((x) => x.id === critical.id)).toBeLessThan(rows.findIndex((x) => x.id === low.id));
    expect(rows[0]?.priority.severityEffective).toBe("CRITICAL");
    expectProblem(await (await as("staffTz")).get(`/workspace/reports?city=${w.sarajevo.slug}`), 403, "FORBIDDEN");
    expect((await (await as("citizen")).get(`/workspace/overview?city=${w.sarajevo.slug}`)).status).toBe(403);
    const overview = await (await as("staffSa")).get(`/workspace/overview?city=${w.sarajevo.slug}`);
    expect(overview.body.data.unassigned).toBeGreaterThan(0);
  });
});

describe("analytics", () => {
  it("T-AN-01 KPIs follow ARCHITECTURE §10.3 and exclude hidden reports", async () => {
    const res = await (await as("citizen")).get(`/analytics/cities/${w.sarajevo.slug}/summary?range=30d`);
    expect(res.status).toBe(200);
    const s = analyticsSummarySchema.parse(res.body.data);
    const visibleInPeriod = await t.db.report.count({
      where: { cityId: w.sarajevo.id, contentState: "VISIBLE", createdAt: { gte: new Date(s.period.from), lt: new Date(s.period.to) } },
    });
    expect(s.kpis.totalReported.value).toBe(visibleInPeriod);
    await report({ contentState: "HIDDEN", hiddenReason: "Spam" });
    const again = analyticsSummarySchema.parse((await (await as("citizen")).get(`/analytics/cities/${w.sarajevo.slug}/summary?range=30d`)).body.data);
    expect(again.kpis.totalReported.value).toBe(visibleInPeriod);
    // medians are withheld below 5 resolved reports
    if (again.kpis.medianResolutionHours.n < 5) expect(again.kpis.medianResolutionHours.value).toBeNull();
    const series = (await (await as("citizen")).get(`/analytics/cities/${w.sarajevo.slug}/timeseries?range=30d`)).body.data;
    const created = series.points.reduce((sum: number, p: { created: number }) => sum + p.created, 0);
    expect(created).toBe(visibleInPeriod);
  });
});

describe("notifications", () => {
  it("lists my notifications, counts unread, marks read; others' ids are 404", async () => {
    const a = await as("author");
    const list = await a.get("/notifications");
    expect(list.status).toBe(200);
    const items = z.array(notificationSchema).parse(list.body.data);
    expect(items.length).toBeGreaterThan(0);
    const before = (await a.get("/notifications/unread-count")).body.data.count;
    expect((await a.post(`/notifications/${items[0]!.id}/read`)).status).toBe(204);
    expect((await a.get("/notifications/unread-count")).body.data.count).toBe(before - 1);
    expectProblem(await (await as("citizen")).post(`/notifications/${items[0]!.id}/read`), 404, "NOT_FOUND");
    expect((await a.post("/notifications/read-all")).status).toBe(204);
    expect((await a.get("/notifications/unread-count")).body.data.count).toBe(0);
  });
});

describe("institutions", () => {
  it("profiles expose real stats and hide medians below five resolved reports", async () => {
    const res = await (await as("citizen")).get(`/institutions/${w.instSa.slug}`);
    expect(res.status).toBe(200);
    const p = institutionProfileSchema.parse(res.body.data);
    expect(p.stats.assignedOpen).toBeGreaterThanOrEqual(1);
    expect(p.stats.n < 5 ? p.stats.medianResolutionHours : null).toBeNull();
    expect((await (await as("citizen")).get(`/institutions?city=${w.sarajevo.slug}`)).body.data).toHaveLength(1);
    expectProblem(await (await as("citizen")).get("/institutions/ne-postoji"), 404, "NOT_FOUND");
  });
});
