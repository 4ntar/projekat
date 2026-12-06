// Phase 12.3 recognitions (TESTING.md T-REC-02..05): computed on read from the database, with every
// exclusion, the same list on the public profile and on your own, and the privacy rule.
import {
  myRecognitionsSchema,
  publicProfileSchema,
  type FeedbackReview,
  type FeedbackType,
  type InitiativeStatus,
  type Recognition,
  type RecognitionKey,
  type ReportStatus,
} from "@mojgrad/shared";
import request from "supertest";
import { z } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createCategory, createCity, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn } from "./helpers/http.ts";
import { insertReport } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp({ TRUST_PROXY: "1" });
const publicResponse = z.strictObject({ data: publicProfileSchema });
const ownResponse = z.strictObject({ data: myRecognitionsSchema });

let cityId: string;
let categoryId: string;
let neighbour: TestUser; // writes the reports other people check

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  cityId = (await createCity(t.db)).id;
  categoryId = (await createCategory(t.db)).id;
  neighbour = await createUser(t.db);
});
afterAll(() => t.close());

async function publicRecognitions(userId: string): Promise<Recognition[]> {
  const res = await request(t.app).get(`${API}/users/${userId}`);
  expect(res.status).toBe(200);
  return publicResponse.parse(res.body).data.recognitions;
}
const keysOf = async (userId: string): Promise<RecognitionKey[]> => (await publicRecognitions(userId)).map((r) => r.key);

type Visibility = { contentState?: "VISIBLE" | "HIDDEN"; isAnonymousPublic?: boolean };
async function reports(authorId: string, status: ReportStatus, count: number, visibility: Visibility = {}) {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const hidden = visibility.contentState === "HIDDEN";
    const asInserted = status === "DUPLICATE" ? "SUBMITTED" : status; // DUPLICATE needs its original (reports_dup_status_ck)
    const { id } = await insertReport(t.db, { cityId, categoryId, authorId, status: asInserted, ...visibility, ...(hidden ? { hiddenReason: "Lični podaci na fotografiji" } : {}) });
    if (status === "DUPLICATE") {
      const original = await insertReport(t.db, { cityId, categoryId, authorId: neighbour.id, status: "VERIFIED" });
      await t.db.report.update({ where: { id }, data: { status: "DUPLICATE", duplicateOfId: original.id } });
    }
    ids.push(id);
  }
  return ids;
}

async function feedback(userId: string, reportId: string, type: FeedbackType, review: FeedbackReview, cycle = 1) {
  await t.db.resolutionFeedback.create({ data: { reportId, userId, resolutionCycle: cycle, type, review } });
}

async function initiative(organizerId: string, status: InitiativeStatus, contentState: "VISIBLE" | "HIDDEN" = "VISIBLE") {
  await t.db.citizenInitiative.create({
    data: {
      cityId,
      organizerId,
      category: "CLEANUP",
      title: "Čišćenje obale rijeke",
      description: "Okupljamo se u subotu ujutro i čistimo obalu od plastike.",
      goal: "Očistiti 500 metara obale",
      status,
      contentState,
      ...(contentState === "HIDDEN" ? { hiddenReason: "Neprimjeren sadržaj" } : {}),
    },
  });
}

describe("recognitions from database facts (T-REC-02)", () => {
  it("„Prvi korak“ needs a visible report under the person's name that the service accepted", async () => {
    const user = await createUser(t.db);
    for (const status of ["SUBMITTED", "UNDER_REVIEW", "REJECTED", "DUPLICATE"] as const) await reports(user.id, status, 1);
    await reports(user.id, "VERIFIED", 1, { contentState: "HIDDEN" });
    await reports(user.id, "VERIFIED", 1, { isAnonymousPublic: true });
    expect(await keysOf(user.id)).toEqual([]);

    await reports(user.id, "REOPENED", 1); // reopened after a resolution: still accepted
    expect(await keysOf(user.id)).toEqual(["FIRST_STEP"]);
  });

  it("„Riješeno uz tvoju pomoć“ counts visible, non-anonymous reports resolved now, at levels 1, 5 and 20", async () => {
    const user = await createUser(t.db);
    const level = async () => (await publicRecognitions(user.id)).find((r) => r.key === "RESOLVED_WITH_YOU")?.level ?? null;
    await reports(user.id, "RESOLVED", 1, { contentState: "HIDDEN" });
    await reports(user.id, "RESOLVED", 1, { isAnonymousPublic: true });
    await reports(user.id, "REOPENED", 1);
    expect(await level()).toBeNull();

    await reports(user.id, "RESOLVED", 4);
    expect(await level()).toBe(1);
    await reports(user.id, "RESOLVED", 1);
    expect(await level()).toBe(5);
    await reports(user.id, "RESOLVED", 14);
    expect(await level()).toBe(5);
    await reports(user.id, "RESOLVED", 1);
    expect(await level()).toBe(20);
  });

  it("„Pouzdan izvor“ needs 5 accepted reports and at most one in five refused; hidden refusals count, anonymous reports do not", async () => {
    const user = await createUser(t.db);
    const reliable = async () => (await keysOf(user.id)).includes("RELIABLE_SOURCE");
    await reports(user.id, "VERIFIED", 4);
    await reports(user.id, "VERIFIED", 2, { contentState: "HIDDEN" }); // hidden: never earns
    expect(await reliable()).toBe(false);

    await reports(user.id, "IN_PROGRESS", 1); // 5 accepted
    await reports(user.id, "REJECTED", 1); // 1 of 6 refused
    expect(await reliable()).toBe(true);

    await reports(user.id, "DUPLICATE", 1, { contentState: "HIDDEN" }); // 2 of 7: hiding it does not help
    expect(await reliable()).toBe(false);

    await reports(user.id, "RESOLVED", 3); // 8 accepted, 2 refused: exactly one in five
    await reports(user.id, "REJECTED", 2, { isAnonymousPublic: true }); // anonymous: not on the profile, not counted
    expect(await reliable()).toBe(true);
  });

  it("„Provjerivač“ needs accepted feedback on 3 different visible reports", async () => {
    const user = await createUser(t.db);
    const checked = async () => (await keysOf(user.id)).includes("VERIFIER");
    const [a, b, c, d] = await reports(neighbour.id, "RESOLVED", 4);
    const [reopened] = await reports(neighbour.id, "REOPENED", 1);
    const [hidden] = await reports(neighbour.id, "RESOLVED", 1, { contentState: "HIDDEN" });
    await feedback(user.id, a!, "CONFIRMED_RESOLVED", "ACCEPTED"); // confirmations need no review
    await feedback(user.id, a!, "CONFIRMED_RESOLVED", "ACCEPTED", 2); // the same report in a later cycle counts once
    await feedback(user.id, reopened!, "NOT_RESOLVED", "ACCEPTED"); // "not resolved", upheld by staff
    await feedback(user.id, b!, "NOT_RESOLVED", "DECLINED");
    await feedback(user.id, c!, "NOT_RESOLVED", "PENDING");
    await feedback(user.id, hidden!, "CONFIRMED_RESOLVED", "ACCEPTED");
    expect(await checked()).toBe(false);

    await feedback(user.id, d!, "CONFIRMED_RESOLVED", "ACCEPTED");
    expect(await checked()).toBe(true);
  });

  it("„Organizator“ needs a completed, visible initiative", async () => {
    const user = await createUser(t.db);
    for (const status of ["OPEN", "SCHEDULED", "CANCELLED"] as const) await initiative(user.id, status);
    await initiative(user.id, "COMPLETED", "HIDDEN");
    expect(await keysOf(user.id)).toEqual([]);

    await initiative(user.id, "COMPLETED");
    expect(await keysOf(user.id)).toEqual(["ORGANIZER"]);
  });
});

describe("own recognitions and privacy (T-REC-03)", () => {
  it("your own list equals the public one and stays available while the profile is private", async () => {
    const user = await createUser(t.db);
    await reports(user.id, "RESOLVED", 5);
    await initiative(user.id, "COMPLETED");
    const agent = browser(t.app);
    await signIn(agent, user);

    const own = await agent.get(`${API}/users/me/recognitions`);
    expect(own.status).toBe(200);
    expect(own.headers["cache-control"]).toBe("private, no-store");
    const expected = [
      { key: "FIRST_STEP", level: null },
      { key: "RESOLVED_WITH_YOU", level: 5 },
      { key: "RELIABLE_SOURCE", level: null },
      { key: "ORGANIZER", level: null },
    ];
    expect(ownResponse.parse(own.body).data.recognitions).toEqual(expected);
    expect(await publicRecognitions(user.id)).toEqual(expected);

    await t.db.user.update({ where: { id: user.id }, data: { isProfilePublic: false } });
    expectProblem(await request(t.app).get(`${API}/users/${user.id}`), 404, "NOT_FOUND");
    expect(ownResponse.parse((await agent.get(`${API}/users/me/recognitions`)).body).data.recognitions).toEqual(expected);
  });

  it("the public profile is revalidated on every view, so making it private takes effect at once", async () => {
    const user = await createUser(t.db);
    const res = await request(t.app).get(`${API}/users/${user.id}`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("private, no-cache");
  });

  it("own recognitions need a session", async () => {
    expectProblem(await request(t.app).get(`${API}/users/me/recognitions`), 401, "UNAUTHENTICATED");
  });

  it("only keys and the resolved level leave the server, never the counts behind them", async () => {
    const user = await createUser(t.db);
    await reports(user.id, "VERIFIED", 3);
    await reports(user.id, "REJECTED", 2);
    const res = await request(t.app).get(`${API}/users/${user.id}`);
    expect(res.body.data.recognitions).toEqual([{ key: "FIRST_STEP", level: null }]);
    expect(Object.keys(res.body.data).sort()).toEqual(["avatarUrl", "displayName", "id", "joinedAt", "primaryCity", "recognitions", "stats"]);
  });
});
