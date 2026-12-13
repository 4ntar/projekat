// Reports core (docs/API_DESIGN.md §5.7, §6; docs/DATABASE_DESIGN.md §8; TESTING.md T-REP-*, T-REP-VAL-*,
// T-UPLOAD-08): creation (idempotent), detail and permissions, author edits, photos, feed, similar
// reports, map points and the author's own list.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import {
  myReportCardSchema,
  normalizeForSearch,
  reportCardSchema,
  reportDetailSchema,
  similarReportSchema,
  uploadedImageSchema,
  type CreateReportBody,
} from "@mojgrad/shared";
import request, { type Agent } from "supertest";
import { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { createLocalDiskStorage } from "../src/core/storage/storage.ts";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn } from "./helpers/http.ts";
import {
  createCategoryIn,
  createCityAt,
  createCountingDb,
  createUnitAt,
  insertReport,
  makeJpeg,
  offset,
  SARAJEVO,
  tempStorageDir,
  TUZLA,
  uploadImage,
} from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const tmp = tempStorageDir();
const storage = createLocalDiskStorage(tmp.dir);
const t = createTestApp({ TRUST_PROXY: "1" }, { storage });

const feedPage = z.strictObject({ data: z.array(reportCardSchema), meta: z.strictObject({ nextCursor: z.string().nullable(), hasMore: z.boolean() }) });

const w = {} as {
  sarajevo: { id: string; slug: string; code: string };
  tuzla: { id: string; slug: string };
  centar: { id: string; name: string };
  potholes: { id: string; slug: string; name: string };
  sidewalks: { id: string; slug: string };
  lighting: { id: string; slug: string };
  retired: { id: string };
  staffSa: TestUser;
  staffTz: TestUser;
  moderator: TestUser;
  citizen: TestUser;
  unverified: TestUser;
};

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.centar = await createUnitAt(db, { cityId: w.sarajevo.id, name: "Centar", ...offset(SARAJEVO.center, 100, 0) });
  w.potholes = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.sidewalks = await createCategoryIn(db, { name: "Oštećeni trotoari", group: "ROADS_TRAFFIC" });
  w.lighting = await createCategoryIn(db, { name: "Javna rasvjeta", group: "LIGHTING" });
  w.retired = await createCategoryIn(db, { name: "Stara kategorija", isActive: false });

  const admin = await createUser(db, { role: "SUPER_ADMIN" });
  w.staffSa = await createUser(db, { displayName: "Službenik Sarajevo" });
  w.staffTz = await createUser(db, { displayName: "Službenik Tuzla" });
  const instSa = await createInstitution(db, { cityId: w.sarajevo.id });
  const instTz = await createInstitution(db, { cityId: w.tuzla.id });
  await createMembership(db, { userId: w.staffSa.id, institutionId: instSa.id, grantedById: admin.id });
  await createMembership(db, { userId: w.staffTz.id, institutionId: instTz.id, grantedById: admin.id });
  w.moderator = await createUser(db, { role: "MODERATOR" });
  w.citizen = await createUser(db);
  w.unverified = await createUser(db, { emailVerified: false });
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await t.close();
  tmp.cleanup();
});

interface Session {
  user: TestUser;
  agent: Agent;
  csrfToken: string;
}

async function session(user?: TestUser): Promise<Session> {
  const u = user ?? (await createUser(t.db));
  const agent = browser(t.app);
  const { csrfToken } = await signIn(agent, u);
  return { user: u, agent, csrfToken };
}

const point = (northM = 0, eastM = 0) => offset(SARAJEVO.center, northM, eastM);

function body(overrides: Partial<CreateReportBody> = {}): CreateReportBody {
  const p = point(120, 40);
  return {
    clientSubmissionId: randomUUID(),
    citySlug: w.sarajevo.slug,
    categoryId: w.potholes.id,
    title: `Udarna rupa ispred ulaza ${randomUUID().slice(0, 8)}`,
    description: `Rupa je duboka desetak centimetara i oštećuje automobile (${randomUUID()}).`,
    latitude: p.lat,
    longitude: p.lng,
    imageIds: [],
    isAnonymousPublic: false,
    ...overrides,
  };
}

const post = (s: Session, payload: unknown) => s.agent.post(`${API}/reports`).set("X-CSRF-Token", s.csrfToken).send(payload as object);
const patch = (s: Session, id: string, payload: unknown) => s.agent.patch(`${API}/reports/${id}`).set("X-CSRF-Token", s.csrfToken).send(payload as object);
const del = (s: Session, url: string) => s.agent.delete(url).set("X-CSRF-Token", s.csrfToken);

async function upload(s: Session, size = { width: 900, height: 600 }) {
  const res = await uploadImage(s.agent, s.csrfToken, await makeJpeg(size));
  expect(res.status).toBe(201);
  return uploadedImageSchema.parse(res.body.data);
}

async function createViaApi(s: Session, overrides: Partial<CreateReportBody> = {}) {
  const res = await post(s, body(overrides));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return reportDetailSchema.parse(res.body.data);
}

const detail = (agent: Agent | ReturnType<typeof request>, id: string) => (agent as Agent).get(`${API}/reports/${id}`);

// ───────────────────────────── create ─────────────────────────────

describe("POST /reports", () => {
  it("T-REP-01/02 creates a report with photos, the SUBMITTED history entry, the author follow and an audit row", async () => {
    const s = await session();
    const [first, second] = [await upload(s), await upload(s)];
    const payload = body({ imageIds: [second.imageId, first.imageId], addressText: "  Titova 12 ", locationNote: "" });
    const res = await post(s, payload);

    expect(res.status).toBe(201);
    const report = reportDetailSchema.parse(res.body.data);
    expect(res.headers.location).toBe(`/api/v1/reports/${report.id}`);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    expect(report).toMatchObject({
      ref: `SA-${report.number}`,
      title: payload.title,
      description: payload.description,
      status: "SUBMITTED",
      severity: "UNASSESSED",
      city: { slug: w.sarajevo.slug, name: "Sarajevo" },
      category: { id: w.potholes.id, name: "Udarne rupe", group: "ROADS_TRAFFIC" },
      location: { lat: payload.latitude, lng: payload.longitude, addressText: "Titova 12", adminUnit: { id: w.centar.id, name: "Centar" } },
      locationNote: null,
      author: { kind: "user", id: s.user.id, displayName: s.user.displayName, avatarUrl: null },
      imageCount: 2,
      support: { up: 0, down: 0, net: 0 },
      myVote: null,
      followerCount: 1,
      isFollowing: true,
      isSaved: false,
      assignment: null,
      resolvedAt: null,
      isDemo: false,
      contentState: "VISIBLE",
      hiddenReason: null,
      editedAt: null,
      isAnonymousPublic: false,
      duplicateOf: null,
      duplicateCount: 0,
      resolutionFeedback: null,
      permissions: {
        canEdit: true,
        canDelete: true,
        canAddImages: true,
        canVote: false, // never on one's own report
        canComment: true,
        canFlag: false,
        canGiveFeedback: false,
        canManage: false,
        canAnswerOfficially: false,
      },
    });
    expect(report.priority).toBeUndefined();
    expect(report.images.map((i) => [i.id, i.kind])).toEqual([
      [second.imageId, "EVIDENCE"],
      [first.imageId, "EVIDENCE"],
    ]);
    expect(report.coverImage?.id).toBe(second.imageId);
    expect(report.coverImage?.alt).toBe("Fotografija prijave: Udarne rupe, Titova 12");
    expect(report.history).toEqual([
      {
        id: expect.any(String),
        fromStatus: null,
        toStatus: "SUBMITTED",
        reason: null,
        isPublic: true,
        createdAt: report.createdAt,
        actor: { kind: "citizen" },
        evidence: [],
        triggeredByFeedback: false,
      },
    ]);

    const row = await t.db.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(row.searchText).toBe(normalizeForSearch(`${payload.title} ${payload.description}`));
    expect(row.clientSubmissionId).toBe(payload.clientSubmissionId);
    const images = await t.db.reportImage.findMany({ where: { reportId: report.id }, orderBy: { position: "asc" } });
    expect(images.map((i) => [i.id, i.state, i.position, i.expiresAt])).toEqual([
      [second.imageId, "ATTACHED", 0, null],
      [first.imageId, "ATTACHED", 1, null],
    ]);
    expect(await t.db.reportFollower.count({ where: { reportId: report.id, userId: s.user.id } })).toBe(1);
    const audit = await t.db.auditLog.findFirstOrThrow({ where: { action: "report.created", entityId: report.id } });
    expect(audit).toMatchObject({ actorId: s.user.id, cityId: w.sarajevo.id, entityType: "report" });
  });

  it("T-REP-07 answers a retry with the same clientSubmissionId with 200 and the original report", async () => {
    const s = await session();
    const payload = body();
    const first = await post(s, payload);
    expect(first.status).toBe(201);
    const retry = await post(s, { ...payload, title: "Potpuno drugačiji naslov prijave" });
    expect(retry.status).toBe(200);
    expect(retry.headers.location).toBeUndefined();
    expect(retry.body.data.id).toBe(first.body.data.id);
    expect(retry.body.data.title).toBe(payload.title);
    expect(await t.db.report.count({ where: { clientSubmissionId: payload.clientSubmissionId } })).toBe(1);
  });

  it("T-REP-07 parallel submissions with one clientSubmissionId create exactly one report", async () => {
    const s = await session();
    const payload = body();
    const responses = await Promise.all(Array.from({ length: 5 }, () => post(s, payload)));
    expect(responses.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(responses.map((r) => r.body.data.id)).size).toBe(1);
    const id = responses[0]!.body.data.id as string;
    expect(await t.db.report.count({ where: { clientSubmissionId: payload.clientSubmissionId } })).toBe(1);
    expect(await t.db.reportStatusHistory.count({ where: { reportId: id } })).toBe(1);
    expect(await t.db.reportFollower.count({ where: { reportId: id } })).toBe(1);
  });

  it("requires a verified e-mail (403) and a session (401)", async () => {
    const s = await session(w.unverified);
    expectProblem(await post(s, body()), 403, "EMAIL_NOT_VERIFIED");
    const guest = await browser(t.app).post(`${API}/reports`).send(body());
    expectProblem(guest, 401, "UNAUTHENTICATED");
  });

  it("T-REP-VAL validates lengths, required fields, coordinates, image count and unknown fields", async () => {
    const s = await session();
    const short = await post(s, body({ title: "Rupa" }));
    expectProblem(short, 400, "VALIDATION_FAILED");
    expect(short.body.errors).toContainEqual({ path: "title", code: "too_small", message: "Unesi najmanje 8 znakova." });

    const { description: _d, ...missing } = body();
    const noDescription = await post(s, missing);
    expectProblem(noDescription, 400, "VALIDATION_FAILED");
    expect(noDescription.body.errors).toContainEqual({ path: "description", code: "invalid_type", message: "Ovo polje je obavezno." });

    const latitude = await post(s, body({ latitude: 95 }));
    expect(latitude.body.errors[0].path).toBe("latitude");

    const many = await post(s, body({ imageIds: Array.from({ length: 7 }, () => randomUUID()) }));
    expectProblem(many, 400, "VALIDATION_FAILED");
    expect(many.body.errors[0]).toMatchObject({ path: "imageIds", message: "Najviše 6 stavki." });

    // Mass assignment: server-controlled fields are rejected, not ignored.
    const mass = await post(s, { ...body(), status: "RESOLVED", upvoteCount: 99 });
    expectProblem(mass, 400, "VALIDATION_FAILED");
    expect(mass.body.errors[0]).toMatchObject({ code: "unrecognized_keys", message: "Zahtjev sadrži nepoznata polja." });

    const id = randomUUID();
    const dupes = await post(s, body({ imageIds: [id, id] }));
    expectProblem(dupes, 400, "VALIDATION_FAILED");
    expect(dupes.body.errors[0].path).toBe("imageIds");
  });

  it("normalises user text: NFC, no zero-width or bidi override characters, tidy whitespace", async () => {
    const s = await session();
    const zw = String.fromCharCode(0x200b);
    const rlo = String.fromCharCode(0x202e);
    const decomposed = "Cesta kod škole".normalize("NFD"); // "š" as s + combining caron
    const report = await createViaApi(s, {
      title: `${rlo}Rupa${zw} na  ${decomposed}`,
      description: "Prvi red opisa problema.\r\n\r\n\r\n\r\nDrugi red\t poslije praznih redova.",
      addressText: `Titova${zw} 12`,
    });
    expect(report.title).toBe("Rupa na Cesta kod škole".normalize("NFC"));
    expect(report.description).toBe("Prvi red opisa problema.\n\nDrugi red poslije praznih redova.");
    expect(report.location.addressText).toBe("Titova 12");

    // Invisible characters do not count towards the minimum length.
    const padded = await post(s, body({ title: `Rupa${zw.repeat(6)}` }));
    expectProblem(padded, 400, "VALIDATION_FAILED");
    expect(padded.body.errors).toEqual([{ path: "title", code: "too_small", message: "Unesi najmanje 8 znakova." }]);
  });

  it("rejects inactive categories and unknown cities with 422", async () => {
    const s = await session();
    const inactive = await post(s, body({ categoryId: w.retired.id }));
    expectProblem(inactive, 422, "CATEGORY_INACTIVE");
    expect(inactive.body.errors[0].path).toBe("categoryId");
    const unknownCategory = await post(s, body({ categoryId: randomUUID() }));
    expectProblem(unknownCategory, 422, "CATEGORY_INACTIVE");
    const city = await post(s, body({ citySlug: "atlantida" }));
    expectProblem(city, 422, "VALIDATION_FAILED");
    expect(city.body.errors[0].path).toBe("citySlug");
  });

  it("T-REP-VAL-06 rejects locations outside the city, suggesting the city that covers them", async () => {
    const s = await session();
    const inTuzla = await post(s, body({ latitude: TUZLA.center.lat, longitude: TUZLA.center.lng }));
    expectProblem(inTuzla, 422, "LOCATION_OUT_OF_COVERAGE");
    expect(inTuzla.body.meta).toEqual({ suggestedCity: { slug: w.tuzla.slug, name: "Tuzla" } });
    expect(inTuzla.body.errors.map((e: { path: string }) => e.path)).toEqual(["latitude", "longitude"]);

    const nowhere = await post(s, body({ latitude: 42.1, longitude: 16.2 }));
    expectProblem(nowhere, 422, "LOCATION_OUT_OF_COVERAGE");
    expect(nowhere.body.detail).toBe("Lokacija je izvan područja pokrivenosti.");
    expect(nowhere.body.meta).toBeUndefined();
  });

  it("T-UPLOAD-08 refuses another user's, an expired or an already attached image, creating nothing", async () => {
    const author = await session();
    const stranger = await session();
    const theirs = await upload(stranger);
    const payload = body({ imageIds: [theirs.imageId] });
    expectProblem(await post(author, payload), 422, "PENDING_IMAGE_INVALID");
    expect(await t.db.report.count({ where: { clientSubmissionId: payload.clientSubmissionId } })).toBe(0);
    expect(await t.db.reportImage.findUniqueOrThrow({ where: { id: theirs.imageId } })).toMatchObject({ state: "PENDING", reportId: null });

    t.clock.set("2026-11-27T09:00:00.000Z");
    const old = await upload(author); // expired 2026-11-28T09:00Z
    t.clock.set(START);
    expectProblem(await post(author, body({ imageIds: [old.imageId] })), 422, "PENDING_IMAGE_INVALID");

    const used = await upload(author);
    await createViaApi(author, { imageIds: [used.imageId] });
    const fresh = await upload(author);
    const res = await post(author, body({ imageIds: [fresh.imageId, used.imageId] }));
    expectProblem(res, 422, "PENDING_IMAGE_INVALID");
    // All or nothing: the valid photo stays PENDING for the next attempt.
    expect(await t.db.reportImage.findUniqueOrThrow({ where: { id: fresh.imageId } })).toMatchObject({ state: "PENDING" });
  });

  it("answers 409 DUPLICATE_CONTENT for a near-identical report by the same author within 24 h", async () => {
    const s = await session();
    const original = await createViaApi(s, { title: "Ugašena ulična rasvjeta u cijeloj ulici", description: "Već tri noći ne radi nijedna svjetiljka u ulici, potpuni mrak." });
    const again = await post(s, body({ title: "Ugašena ulična rasvjeta u cijeloj ulici", description: "Već tri noći ne radi nijedna svjetiljka u ulici, potpuni mrak!" }));
    expectProblem(again, 409, "DUPLICATE_CONTENT");
    expect(again.body.meta).toEqual({ reportId: original.id, number: original.number });
    // Another citizen may report the same problem.
    expect((await post(await session(), body({ title: original.title, description: original.description }))).status).toBe(201);
  });
});

// ───────────────────────────── detail ─────────────────────────────

describe("GET /reports/{id} and /reports/ref/{number}", () => {
  it("serves public detail with permissions computed for guest, citizen, author and staff", async () => {
    const author = await session();
    const report = await createViaApi(author);

    const guest = await request(t.app).get(`${API}/reports/${report.id}`);
    expect(guest.status).toBe(200);
    expect(guest.headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=300");
    expect(guest.headers.vary).toContain("Cookie");
    const g = reportDetailSchema.parse(guest.body.data);
    expect({ isSaved: g.isSaved, isFollowing: g.isFollowing, myVote: g.myVote }).toEqual({ isSaved: null, isFollowing: null, myVote: null });
    expect(Object.values(g.permissions).every((v) => v === false)).toBe(true);

    const other = await session(w.citizen);
    const o = await detail(other.agent, report.id);
    expect(o.headers["cache-control"]).toBe("private, no-store");
    expect(o.body.data.permissions).toEqual({
      canEdit: false,
      canDelete: false,
      canAddImages: false,
      canVote: true,
      canComment: true,
      canFlag: true,
      canGiveFeedback: false,
      canManage: false,
      canAnswerOfficially: false,
    });
    expect(o.body.data.isFollowing).toBe(false);

    const staff = await session(w.staffSa);
    const s = reportDetailSchema.parse((await detail(staff.agent, report.id)).body.data);
    expect(s.permissions.canManage).toBe(true);
    expect(s.priority).toEqual({ score: 100, band: "MEDIUM", agePoints: 0, supportPoints: 0 });

    const otherCityStaff = await session(w.staffTz);
    const x = reportDetailSchema.parse((await detail(otherCityStaff.agent, report.id)).body.data);
    expect(x.permissions.canManage).toBe(false);
    expect(x.priority).toBeUndefined();

    const byNumber = await request(t.app).get(`${API}/reports/ref/${report.number}`);
    expect(byNumber.status).toBe(200);
    expect(byNumber.body.data.id).toBe(report.id);
  });

  it("answers 404 for unknown ids and numbers, 400 for malformed ones", async () => {
    expectProblem(await request(t.app).get(`${API}/reports/${randomUUID()}`), 404, "NOT_FOUND");
    expectProblem(await request(t.app).get(`${API}/reports/ref/99999999`), 404, "NOT_FOUND");
    expectProblem(await request(t.app).get(`${API}/reports/ne-postoji`), 400, "VALIDATION_FAILED");
    expectProblem(await request(t.app).get(`${API}/reports/ref/abc`), 400, "VALIDATION_FAILED");
  });

  it("hides the identity behind an anonymous report from everyone except the author", async () => {
    const author = await session();
    const report = await createViaApi(author, { isAnonymousPublic: true });
    expect(report.author).toEqual({ kind: "user", id: author.user.id, displayName: author.user.displayName, avatarUrl: null });
    expect(report.isAnonymousPublic).toBe(true);
    for (const viewer of [null, w.citizen, w.staffSa, w.moderator]) {
      const res = viewer ? await detail((await session(viewer)).agent, report.id) : await request(t.app).get(`${API}/reports/${report.id}`);
      expect(res.body.data.author).toEqual({ kind: "anonymous" });
      expect(JSON.stringify(res.body)).not.toContain(author.user.displayName);
    }
  });

  it("shows reports of deleted accounts as by a former user", async () => {
    const gone = await createUser(t.db, { status: "DELETED", displayName: "Bivši korisnik" });
    const r = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.potholes.id, authorId: gone.id });
    const res = await request(t.app).get(`${API}/reports/${r.id}`);
    expect(res.body.data.author).toEqual({ kind: "former_user" });
  });

  it("HIDDEN reports: 404 for the public, readable with the reason by the author, city staff and moderators", async () => {
    const author = await session();
    const r = await insertReport(t.db, {
      cityId: w.sarajevo.id,
      categoryId: w.potholes.id,
      authorId: author.user.id,
      contentState: "HIDDEN",
      hiddenReason: "Sadrži lične podatke.",
    });
    expectProblem(await request(t.app).get(`${API}/reports/${r.id}`), 404, "NOT_FOUND");
    expectProblem(await detail((await session(w.citizen)).agent, r.id), 404, "NOT_FOUND");
    expectProblem(await detail((await session(w.staffTz)).agent, r.id), 404, "NOT_FOUND");

    const own = reportDetailSchema.parse((await detail(author.agent, r.id)).body.data);
    expect(own).toMatchObject({ contentState: "HIDDEN", hiddenReason: "Sadrži lične podatke." });
    expect(own.permissions.canEdit).toBe(false);
    expect((await detail((await session(w.staffSa)).agent, r.id)).status).toBe(200);
    expect((await detail((await session(w.moderator)).agent, r.id)).status).toBe(200);
  });
});

// ───────────────────────────── author edits ─────────────────────────────

describe("PATCH /reports/{id}", () => {
  it("lets the author edit while SUBMITTED: search text, admin unit and edit time follow", async () => {
    const s = await session();
    const report = await createViaApi(s);
    t.clock.set("2026-11-29T13:30:00.000Z");
    const far = point(-3000, -4000);
    const res = await patch(s, report.id, {
      title: "Ispravljen naslov: rupa kod Vječne vatre",
      latitude: far.lat,
      longitude: far.lng,
      addressText: null,
      isAnonymousPublic: true,
    });
    expect(res.status).toBe(200);
    const updated = reportDetailSchema.parse(res.body.data);
    expect(updated).toMatchObject({
      title: "Ispravljen naslov: rupa kod Vječne vatre",
      description: report.description,
      editedAt: "2026-11-29T13:30:00.000Z",
      isAnonymousPublic: true,
      location: { lat: far.lat, lng: far.lng, addressText: null, adminUnit: null },
    });
    const row = await t.db.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(row.searchText).toBe(normalizeForSearch(`Ispravljen naslov: rupa kod Vječne vatre ${report.description}`));
    const audit = await t.db.auditLog.findFirstOrThrow({ where: { action: "report.edited", entityId: report.id } });
    expect(audit.metadata).toEqual({ fields: ["title", "latitude", "longitude", "addressText", "isAnonymousPublic"] });
  });

  it("enforces author-only (403), SUBMITTED-only (409), coverage and category rules", async () => {
    const s = await session();
    const report = await createViaApi(s);
    expectProblem(await patch(await session(w.citizen), report.id, { title: "Tuđa izmjena naslova" }), 403, "FORBIDDEN");
    expectProblem(await browser(t.app).patch(`${API}/reports/${report.id}`).send({ title: "Gost mijenja naslov" }), 401, "UNAUTHENTICATED");
    expectProblem(await patch(s, report.id, {}), 400, "VALIDATION_FAILED");
    expectProblem(await patch(s, report.id, { latitude: 43.86 }), 400, "VALIDATION_FAILED");
    expectProblem(await patch(s, report.id, { status: "RESOLVED" }), 400, "VALIDATION_FAILED");
    expectProblem(await patch(s, report.id, { categoryId: w.retired.id }), 422, "CATEGORY_INACTIVE");
    expectProblem(await patch(s, report.id, { latitude: TUZLA.center.lat, longitude: TUZLA.center.lng }), 422, "LOCATION_OUT_OF_COVERAGE");

    await t.db.report.update({ where: { id: report.id }, data: { status: "UNDER_REVIEW" } });
    const locked = await patch(s, report.id, { title: "Kasna izmjena naslova prijave" });
    expectProblem(locked, 409, "REPORT_NOT_EDITABLE");
    const after = reportDetailSchema.parse((await detail(s.agent, report.id)).body.data);
    expect(after.permissions).toMatchObject({ canEdit: false, canDelete: false, canAddImages: true });
  });
});

describe("DELETE /reports/{id}", () => {
  it("soft-deletes the author's SUBMITTED report and removes it from public views", async () => {
    const s = await session();
    const report = await createViaApi(s);
    const res = await del(s, `${API}/reports/${report.id}`);
    expect(res.status).toBe(204);
    const row = await t.db.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(row).toMatchObject({ contentState: "DELETED", deletedAt: new Date(START) });
    expectProblem(await request(t.app).get(`${API}/reports/${report.id}`), 404, "NOT_FOUND");
    const feed = await request(t.app).get(`${API}/reports`).query({ city: w.sarajevo.slug, limit: 50 });
    expect(feed.body.data.map((c: { id: string }) => c.id)).not.toContain(report.id);
    expect(await t.db.auditLog.count({ where: { action: "report.deleted_by_author", entityId: report.id } })).toBe(1);
  });

  it("refuses other users (403) and reports already in processing (409)", async () => {
    const s = await session();
    const report = await createViaApi(s);
    expectProblem(await del(await session(w.citizen), `${API}/reports/${report.id}`), 403, "FORBIDDEN");
    await t.db.report.update({ where: { id: report.id }, data: { status: "VERIFIED" } });
    expectProblem(await del(s, `${API}/reports/${report.id}`), 409, "REPORT_NOT_EDITABLE");
  });
});

describe("photos on an existing report", () => {
  it("attaches more photos after the existing ones, up to 6 in total", async () => {
    const s = await session();
    const firstTwo = [await upload(s), await upload(s)];
    const report = await createViaApi(s, { imageIds: firstTwo.map((i) => i.imageId) });
    const more = [await upload(s), await upload(s), await upload(s)];
    const res = await s.agent.post(`${API}/reports/${report.id}/images`).set("X-CSRF-Token", s.csrfToken).send({ imageIds: more.map((i) => i.imageId) });
    expect(res.status).toBe(200);
    const updated = reportDetailSchema.parse(res.body.data);
    expect(updated.images.map((i) => i.id)).toEqual([...firstTwo, ...more].map((i) => i.imageId));
    expect(updated.permissions.canAddImages).toBe(true);

    const tooMany = [await upload(s), await upload(s)];
    const over = await s.agent.post(`${API}/reports/${report.id}/images`).set("X-CSRF-Token", s.csrfToken).send({ imageIds: tooMany.map((i) => i.imageId) });
    expectProblem(over, 422, "TOO_MANY_IMAGES");
    const sixth = await s.agent.post(`${API}/reports/${report.id}/images`).set("X-CSRF-Token", s.csrfToken).send({ imageIds: [tooMany[0]!.imageId] });
    expect(sixth.status).toBe(200);
    expect(sixth.body.data.imageCount).toBe(6);
    expect(sixth.body.data.permissions.canAddImages).toBe(false);
  });

  it("refuses foreign photos, foreign reports and terminal reports", async () => {
    const s = await session();
    const report = await createViaApi(s);
    const stranger = await session();
    const theirs = await upload(stranger);
    const attach = (who: Session, ids: string[]) => who.agent.post(`${API}/reports/${report.id}/images`).set("X-CSRF-Token", who.csrfToken).send({ imageIds: ids });
    expectProblem(await attach(s, [theirs.imageId]), 422, "PENDING_IMAGE_INVALID");
    expectProblem(await attach(stranger, [theirs.imageId]), 403, "FORBIDDEN");
    await t.db.report.update({ where: { id: report.id }, data: { status: "RESOLVED", resolvedAt: new Date(START) } });
    expectProblem(await attach(s, [(await upload(s)).imageId]), 409, "REPORT_NOT_EDITABLE");
  });

  it("removes a photo (row and files) only while SUBMITTED", async () => {
    const s = await session();
    const [keep, drop] = [await upload(s), await upload(s)];
    const report = await createViaApi(s, { imageIds: [keep.imageId, drop.imageId] });
    const dir = path.join(tmp.dir, path.dirname(drop.urls["400"]!.replace(`${t.config.MEDIA_PUBLIC_PATH}/`, "")));
    expect(existsSync(dir)).toBe(true);

    expectProblem(await del(await session(w.citizen), `${API}/reports/${report.id}/images/${drop.imageId}`), 403, "FORBIDDEN");
    expect((await del(s, `${API}/reports/${report.id}/images/${drop.imageId}`)).status).toBe(204);
    expect(await t.db.reportImage.findUnique({ where: { id: drop.imageId } })).toBeNull();
    expect(existsSync(dir)).toBe(false);
    expectProblem(await del(s, `${API}/reports/${report.id}/images/${drop.imageId}`), 404, "NOT_FOUND");

    await t.db.report.update({ where: { id: report.id }, data: { status: "UNDER_REVIEW" } });
    expectProblem(await del(s, `${API}/reports/${report.id}/images/${keep.imageId}`), 409, "REPORT_NOT_EDITABLE");
  });
});

// ───────────────────────────── feed ─────────────────────────────

describe("GET /reports (feed)", () => {
  const f = {} as {
    city: { id: string; slug: string };
    ids: Record<string, string>;
    author: TestUser;
  };
  const at = (iso: string) => new Date(iso);

  beforeAll(async () => {
    const db = t.db;
    f.city = await createCityAt(db, { name: "Feedgrad", ...SARAJEVO, bbox: SARAJEVO.bbox });
    f.author = await createUser(db, { displayName: "Autorka Feeda" });
    const base = { cityId: f.city.id, authorId: f.author.id, categoryId: w.potholes.id };
    const c = SARAJEVO.center;
    const add = async (key: string, input: Partial<Parameters<typeof insertReport>[1]>) => {
      f.ids[key] = (await insertReport(db, { ...base, ...input })).id;
    };
    f.ids = {};
    await add("submitted", { title: "Rupa na kolovozu kod pijace", createdAt: at("2026-11-25T09:00:00Z"), lat: c.lat, lng: c.lng, upvotes: 2 });
    await add("inProgress", { title: "Ugašena javna rasvjeta u parku", categoryId: w.lighting.id, status: "IN_PROGRESS", createdAt: at("2026-11-24T09:00:00Z"), ...offset(c, 0, 800), upvotes: 5 });
    await add("resolved", { title: "Saniran šaht na trotoaru", status: "RESOLVED", createdAt: at("2026-11-10T09:00:00Z"), resolvedAt: at("2026-11-26T15:00:00Z"), ...offset(c, 300, 0), upvotes: 40 });
    await add("rejected", { title: "Prijava izvan nadležnosti grada", status: "REJECTED", createdAt: at("2026-11-05T09:00:00Z"), upvotes: 50 });
    await add("verified", { title: "Džemala Bijedića: oštećen trotoar", categoryId: w.sidewalks.id, status: "VERIFIED", createdAt: at("2026-11-01T09:00:00Z"), ...offset(c, 0, -1200), upvotes: 12, downvotes: 2 });
    await add("cyrillic", { title: "Улица Џемала Биједића, рупа на коловозу", createdAt: at("2026-10-20T09:00:00Z"), ...offset(c, 2500, 0), upvotes: 1 });
    await add("anonymous", { title: "Divlja deponija kraj rijeke", isAnonymousPublic: true, createdAt: at("2026-11-15T09:00:00Z"), upvotes: 3 });
    await add("oldResolved", { title: "Popravljena klupa u parku", status: "RESOLVED", createdAt: at("2026-10-01T09:00:00Z"), resolvedAt: at("2026-11-28T08:00:00Z"), upvotes: 0 });
    await add("hidden", { title: "Skrivena prijava moderacijom", contentState: "HIDDEN", createdAt: at("2026-11-27T09:00:00Z") });
    await add("deleted", { title: "Prijava koju je autor obrisao", contentState: "DELETED", createdAt: at("2026-11-27T10:00:00Z") });
    // Midnight boundary in the city's time zone (UTC+1 in November): 2026-11-29 00:30 local.
    await add("lateNight", { title: "Noćna prijava buke iz kluba", createdAt: at("2026-11-28T23:30:00Z"), upvotes: 0 });
  });

  const feed = (query: Record<string, string | number>, agent?: Agent) =>
    (agent ?? request(t.app)).get(`${API}/reports`).query({ city: f.city.slug, ...query });
  const idsOf = (res: { body: { data: { id: string }[] } }) => res.body.data.map((c) => c.id);
  const k = (...keys: string[]) => keys.map((key) => f.ids[key]);

  it("lists visible reports of the city, newest first, as strict ReportCards", async () => {
    const res = await feed({ limit: 50 });
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=300");
    const page = feedPage.parse(res.body);
    expect(page.data.map((c) => c.id)).toEqual(k("lateNight", "submitted", "inProgress", "anonymous", "resolved", "rejected", "verified", "cyrillic", "oldResolved"));
    expect(page.meta).toEqual({ nextCursor: null, hasMore: false });
    const anonymous = page.data.find((c) => c.id === f.ids.anonymous)!;
    expect(anonymous.author).toEqual({ kind: "anonymous" });
    expect(page.data.find((c) => c.id === f.ids.submitted)!.author).toMatchObject({ kind: "user", displayName: "Autorka Feeda" });
    expect(page.data.every((c) => c.distanceMeters === undefined && c.isSaved === null && c.myVote === null)).toBe(true);
  });

  it("paginates with stable keyset cursors and rejects tampered ones", async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await feed({ limit: 4, ...(cursor ? { cursor } : {}) });
      const page = feedPage.parse(res.body);
      seen.push(...page.data.map((c) => c.id));
      cursor = page.meta.nextCursor;
      expect(page.meta.hasMore).toBe(cursor !== null);
      pages += 1;
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toEqual(idsOf(await feed({ limit: 50 })));

    const first = await feed({ limit: 2 });
    const valid = first.body.meta.nextCursor as string;
    expectProblem(await feed({ cursor: "bm90LWEtY3Vyc29y" }), 400, "VALIDATION_FAILED");
    expectProblem(await feed({ cursor: `${valid.slice(0, -3)}xyz` }), 400, "VALIDATION_FAILED");
    expectProblem(await feed({ cursor: valid, sort: "most_supported" }), 400, "VALIDATION_FAILED");
  });

  it("filters by status, category slug, category group and date range (city time zone)", async () => {
    expect(idsOf(await feed({ status: "RESOLVED,REJECTED" }))).toEqual(k("resolved", "rejected", "oldResolved"));
    expect(idsOf(await feed({ category: w.lighting.slug }))).toEqual(k("inProgress"));
    expect(idsOf(await feed({ category: `${w.sidewalks.slug},${w.lighting.slug}` }))).toEqual(k("inProgress", "verified"));
    expect(idsOf(await feed({ category: "nepostojeca-kategorija" }))).toEqual([]);
    expect(idsOf(await feed({ group: "LIGHTING" }))).toEqual(k("inProgress"));
    expect(idsOf(await feed({ from: "2026-11-24", to: "2026-11-25" }))).toEqual(k("submitted", "inProgress"));
    // 2026-11-28T23:30Z is already 29 November in Sarajevo.
    expect(idsOf(await feed({ from: "2026-11-29" }))).toEqual(k("lateNight"));
    expect(idsOf(await feed({ to: "2026-11-28", status: "SUBMITTED" }))).toEqual(k("submitted", "anonymous", "cyrillic"));
    expectProblem(await feed({ from: "2026-11-30", to: "2026-11-01" }), 400, "VALIDATION_FAILED");
    expectProblem(await feed({ status: "OTVORENO" }), 400, "VALIDATION_FAILED");
  });

  it("most_supported ranks open reports by net support, then upvotes, then recency", async () => {
    const res = await feed({ sort: "most_supported", limit: 3 });
    expect(idsOf(res)).toEqual(k("verified", "inProgress", "anonymous"));
    const rest = await feed({ sort: "most_supported", cursor: res.body.meta.nextCursor });
    expect(idsOf(rest)).toEqual(k("submitted", "cyrillic", "lateNight"));
    expect(rest.body.meta.hasMore).toBe(false);
  });

  it("recently_resolved lists resolved reports by resolution time", async () => {
    expect(idsOf(await feed({ sort: "recently_resolved" }))).toEqual(k("oldResolved", "resolved"));
  });

  it("nearby needs a location, sorts by distance and reports it, within the radius", async () => {
    expectProblem(await feed({ sort: "nearby" }), 400, "VALIDATION_FAILED");
    expectProblem(await feed({ radius: 500 }), 400, "VALIDATION_FAILED");
    const c = SARAJEVO.center;
    const res = await feed({ sort: "nearby", near: `${c.lat},${c.lng}`, radius: 1000, limit: 2 });
    const page = feedPage.parse(res.body);
    // Everything at the centre first (ties by id), then 300 m and 800 m away; 1200 m is outside.
    const atCentre = k("submitted", "rejected", "anonymous", "oldResolved", "lateNight").sort();
    expect(page.data.map((c) => c.id)).toEqual(atCentre.slice(0, 2));
    expect(page.data.every((card) => card.distanceMeters === 0)).toBe(true);
    const all = [...page.data];
    let cursor = page.meta.nextCursor;
    while (cursor) {
      const next = feedPage.parse((await feed({ sort: "nearby", near: `${c.lat},${c.lng}`, radius: 1000, limit: 2, cursor })).body);
      all.push(...next.data);
      cursor = next.meta.nextCursor;
    }
    expect(all.map((card) => card.id)).toEqual([...atCentre, f.ids.resolved, f.ids.inProgress]);
    expect(all.at(-2)!.distanceMeters).toBeGreaterThanOrEqual(299);
    expect(all.at(-2)!.distanceMeters).toBeLessThanOrEqual(301);
    expect(all.at(-1)!.distanceMeters).toBeGreaterThanOrEqual(799);
    expect(all.at(-1)!.distanceMeters).toBeLessThanOrEqual(801);
  });

  it("searches title and description ignoring case, diacritics, script and small typos", async () => {
    expect(idsOf(await feed({ q: "dzemala bijedica" }))).toEqual(k("verified", "cyrillic"));
    expect(idsOf(await feed({ q: "ДЖЕМАЛА" }))).toEqual(k("verified", "cyrillic"));
    expect(idsOf(await feed({ q: "RASVJETA park" }))).toEqual(k("inProgress"));
    expect(idsOf(await feed({ q: "deponja" }))).toEqual(k("anonymous")); // typo of "deponija"
    expect(idsOf(await feed({ q: "zzzzqqqq" }))).toEqual([]);
    expectProblem(await feed({ q: "a" }), 400, "VALIDATION_FAILED");
  });

  it("fills myVote, isSaved and isFollowing for a signed-in viewer", async () => {
    const viewer = await session();
    await t.db.reportVote.create({ data: { reportId: f.ids.inProgress!, userId: viewer.user.id, value: -1 } });
    await t.db.savedReport.create({ data: { reportId: f.ids.submitted!, userId: viewer.user.id } });
    await t.db.reportFollower.create({ data: { reportId: f.ids.submitted!, userId: viewer.user.id } });
    const res = await feed({ limit: 50 }, viewer.agent);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    const cards = new Map(feedPage.parse(res.body).data.map((c) => [c.id, c]));
    expect(cards.get(f.ids.inProgress!)).toMatchObject({ myVote: -1, isSaved: false, isFollowing: false });
    expect(cards.get(f.ids.submitted!)).toMatchObject({ myVote: null, isSaved: true, isFollowing: true });
  });

  it("is also served at /cities/{slug}/reports", async () => {
    const alias = await request(t.app).get(`${API}/cities/${f.city.slug}/reports`).query({ status: "RESOLVED" });
    expect(alias.status).toBe(200);
    expect(idsOf(alias)).toEqual(k("resolved", "oldResolved"));
    expectProblem(await request(t.app).get(`${API}/cities/nema-grada/reports`), 404, "NOT_FOUND");
  });

  it("validates the city and unknown parameters", async () => {
    expectProblem(await request(t.app).get(`${API}/reports`), 400, "VALIDATION_FAILED");
    expectProblem(await request(t.app).get(`${API}/reports`).query({ city: "nema-grada" }), 404, "NOT_FOUND");
    expectProblem(await feed({ sortiraj: "newest" }), 400, "VALIDATION_FAILED");
    expectProblem(await feed({ limit: 51 }), 400, "VALIDATION_FAILED");
  });

  it("loads any page size with the same number of SQL statements (no N+1)", async () => {
    const counting = createCountingDb(process.env.DATABASE_URL!);
    try {
      const app = createApp({ config: t.config, logger: t.logger, db: counting.db, clock: t.clock, mailer: t.mailer, rateLimits: t.rateLimits, storage });
      const viewer = await createUser(t.db);
      const agent = browser(app);
      await signIn(agent, viewer);
      const statementsFor = async (limit: number) => {
        counting.reset();
        const res = await agent.get(`${API}/reports`).query({ city: f.city.slug, limit });
        expect(res.body.data).toHaveLength(limit);
        return counting.count();
      };
      const small = await statementsFor(2);
      const large = await statementsFor(8);
      expect(large).toBe(small);
      // Session, city, feed query, report rows with their 4 relations, gallery, assignment (+2
      // relations), and the viewer's votes/saves/follows: fixed, whatever the page size.
      expect(small).toBeLessThanOrEqual(20);
    } finally {
      await counting.close();
    }
  });
});

// ───────────────────────────── similar ─────────────────────────────

describe("GET /reports/similar", () => {
  it("returns open or recently resolved reports of the same category family within 250 m, best first", async () => {
    const city = await createCityAt(t.db, { name: "Slicnograd", ...SARAJEVO });
    const author = await createUser(t.db);
    const p = SARAJEVO.center;
    const base = { cityId: city.id, authorId: author.id, categoryId: w.potholes.id };
    const text = "Velika udarna rupa na kolovozu ispred osnovne škole";
    const best = await insertReport(t.db, { ...base, ...offset(p, 30, 0), title: "Udarna rupa ispred osnovne škole", description: "Velika udarna rupa na kolovozu, opasna za djecu." });
    const sibling = await insertReport(t.db, { ...base, categoryId: w.sidewalks.id, ...offset(p, 0, 100), title: "Polomljene ploče na trotoaru" });
    const resolvedRecently = await insertReport(t.db, { ...base, status: "RESOLVED", resolvedAt: new Date(Date.parse(START) - 10 * DAY_MS), ...offset(p, -50, 0) });
    await insertReport(t.db, { ...base, ...offset(p, 400, 0) }); // too far
    await insertReport(t.db, { ...base, categoryId: w.lighting.id, ...offset(p, 20, 0) }); // other family
    await insertReport(t.db, { ...base, status: "RESOLVED", resolvedAt: new Date(Date.parse(START) - 60 * DAY_MS), ...offset(p, 10, 0) }); // resolved long ago
    await insertReport(t.db, { ...base, status: "REJECTED", ...offset(p, 10, 0) });
    await insertReport(t.db, { ...base, contentState: "HIDDEN", ...offset(p, 10, 0) });
    await insertReport(t.db, { ...base, cityId: w.sarajevo.id, ...offset(p, 5, 0) }); // other city

    const s = await session();
    const res = await s.agent.get(`${API}/reports/similar`).query({ city: city.slug, category: w.potholes.id, lat: p.lat, lng: p.lng, text });
    expect(res.status).toBe(200);
    const results = z.array(similarReportSchema).parse(res.body.data);
    expect(results.map((r) => r.card.id).sort()).toEqual([best.id, sibling.id, resolvedRecently.id].sort());
    expect(results[0]!.card.id).toBe(best.id);
    expect(results[0]!.textSimilarity).toBeGreaterThan(results[1]!.textSimilarity);
    expect(results.find((r) => r.card.id === sibling.id)!.distanceMeters).toBe(100);
    for (let i = 1; i < results.length; i += 1) expect(results[i - 1]!.score).toBeGreaterThanOrEqual(results[i]!.score);

    expectProblem(await request(t.app).get(`${API}/reports/similar`).query({ city: city.slug, category: w.potholes.id, lat: p.lat, lng: p.lng }), 401, "UNAUTHENTICATED");
    expectProblem(await s.agent.get(`${API}/reports/similar`).query({ city: city.slug, category: randomUUID(), lat: p.lat, lng: p.lng }), 404, "NOT_FOUND");
  });

  it("returns at most 5", async () => {
    const city = await createCityAt(t.db, { name: "Petgrad", ...SARAJEVO });
    const author = await createUser(t.db);
    for (let i = 0; i < 7; i += 1) {
      await insertReport(t.db, { cityId: city.id, authorId: author.id, categoryId: w.potholes.id, ...offset(SARAJEVO.center, i * 10, 0) });
    }
    const s = await session();
    const res = await s.agent.get(`${API}/reports/similar`).query({ city: city.slug, category: w.potholes.id, lat: SARAJEVO.center.lat, lng: SARAJEVO.center.lng });
    expect(res.body.data).toHaveLength(5);
    expect(res.body.data.map((r: { distanceMeters: number }) => r.distanceMeters)).toEqual([0, 10, 20, 30, 40]);
  });
});

// ───────────────────────────── map ─────────────────────────────

describe("GET /reports/map", () => {
  const box = (b: { minLng: number; minLat: number; maxLng: number; maxLat: number }) => `${b.minLng},${b.minLat},${b.maxLng},${b.maxLat}`;
  const mapResponse = z.strictObject({
    data: z.strictObject({ points: z.array(z.object({ id: z.uuid(), title: z.string() }).loose()), truncated: z.boolean(), total: z.int() }),
  });

  it("returns compact points inside the bbox with the feed filters", async () => {
    const city = await createCityAt(t.db, { name: "Kartograd", ...SARAJEVO });
    const author = await createUser(t.db);
    const base = { cityId: city.id, authorId: author.id, categoryId: w.potholes.id };
    const c = SARAJEVO.center;
    const longTitle = `Vrlo dug naslov prijave ${"koji se nastavlja ".repeat(5)}`.slice(0, 110);
    const inside = await insertReport(t.db, { ...base, ...offset(c, 100, 100), title: longTitle, upvotes: 4, downvotes: 1 });
    const resolved = await insertReport(t.db, { ...base, ...offset(c, -100, 0), status: "RESOLVED" });
    await insertReport(t.db, { ...base, ...offset(c, 100, 100), contentState: "HIDDEN" });
    await insertReport(t.db, { ...base, ...offset(c, 5000, 0) }); // outside the bbox

    const bbox = { minLng: c.lng - 0.01, minLat: c.lat - 0.01, maxLng: c.lng + 0.01, maxLat: c.lat + 0.01 };
    const res = await request(t.app).get(`${API}/reports/map`).query({ city: city.slug, bbox: box(bbox) });
    expect(res.status).toBe(200);
    const { data } = mapResponse.parse(res.body);
    expect(data).toMatchObject({ truncated: false, total: 2 });
    expect(data.points.map((p) => p.id).sort()).toEqual([inside.id, resolved.id].sort());
    const point = data.points.find((p) => p.id === inside.id)!;
    expect(point).toEqual({
      id: inside.id,
      number: inside.number,
      lat: expect.any(Number),
      lng: expect.any(Number),
      status: "SUBMITTED",
      categoryId: w.potholes.id,
      net: 3,
      title: `${longTitle.slice(0, 79)}…`,
    });
    const filtered = await request(t.app).get(`${API}/reports/map`).query({ city: city.slug, bbox: box(bbox), status: "RESOLVED" });
    expect(filtered.body.data.points.map((p: { id: string }) => p.id)).toEqual([resolved.id]);
  });

  it("caps the answer at 2000 points and reports truncation with the total", async () => {
    const city = await createCityAt(t.db, { name: "Gustograd", ...SARAJEVO });
    const author = await createUser(t.db);
    const c = SARAJEVO.center;
    await t.db.report.createMany({
      data: Array.from({ length: 2001 }, (_, i) => ({
        cityId: city.id,
        categoryId: w.potholes.id,
        authorId: author.id,
        title: `Masovna prijava ${i}`,
        description: "Generisana prijava za test ograničenja broja tačaka na mapi.",
        searchText: `masovna prijava ${i}`,
        latitude: c.lat + (i % 50) * 0.0001,
        longitude: c.lng + Math.floor(i / 50) * 0.0001,
        createdAt: new Date(Date.parse("2026-11-01T00:00:00Z") + i * 60_000),
      })),
    });
    const bbox = { minLng: c.lng - 0.05, minLat: c.lat - 0.05, maxLng: c.lng + 0.05, maxLat: c.lat + 0.05 };
    const res = await request(t.app).get(`${API}/reports/map`).query({ city: city.slug, bbox: box(bbox) });
    expect(res.status).toBe(200);
    expect(res.body.data.points).toHaveLength(2000);
    expect(res.body.data).toMatchObject({ truncated: true, total: 2001 });
    expect(res.body.data.points[0].title).toBe("Masovna prijava 2000"); // newest first
  });

  it("validates the bbox", async () => {
    const q = (bbox: string) => request(t.app).get(`${API}/reports/map`).query({ city: w.sarajevo.slug, bbox });
    expectProblem(await q("18.3,43.8,18.4"), 400, "VALIDATION_FAILED");
    expectProblem(await q("18.4,43.9,18.3,43.8"), 400, "VALIDATION_FAILED");
    const big = await q("16.0,42.0,19.0,45.0");
    expectProblem(big, 400, "VALIDATION_FAILED");
    expect(big.body.detail).toBe("Područje je preveliko. Približi mapu.");
    expectProblem(await q("18.3,95,18.4,96"), 400, "VALIDATION_FAILED");
  });
});

// ───────────────────────────── own reports ─────────────────────────────

describe("GET /users/me/reports", () => {
  it("lists own reports newest first, including HIDDEN with the reason, without deleted or foreign ones", async () => {
    const me = await session();
    const base = { cityId: w.sarajevo.id, categoryId: w.potholes.id, authorId: me.user.id };
    const a = await insertReport(t.db, { ...base, createdAt: new Date("2026-11-20T10:00:00Z"), isAnonymousPublic: true });
    const hidden = await insertReport(t.db, { ...base, createdAt: new Date("2026-11-21T10:00:00Z"), contentState: "HIDDEN", hiddenReason: "Uvredljiv sadržaj." });
    await insertReport(t.db, { ...base, createdAt: new Date("2026-11-22T10:00:00Z"), contentState: "DELETED" });
    const resolved = await insertReport(t.db, { ...base, createdAt: new Date("2026-11-23T10:00:00Z"), status: "RESOLVED" });
    await insertReport(t.db, { ...base, authorId: w.citizen.id });

    const pageSchema = z.strictObject({ data: z.array(myReportCardSchema), meta: z.strictObject({ nextCursor: z.string().nullable(), hasMore: z.boolean() }) });
    const first = pageSchema.parse((await me.agent.get(`${API}/users/me/reports`).query({ limit: 2 })).body);
    expect(first.data.map((r) => r.id)).toEqual([resolved.id, hidden.id]);
    expect(first.data[1]).toMatchObject({ contentState: "HIDDEN", hiddenReason: "Uvredljiv sadržaj." });
    expect(first.meta.hasMore).toBe(true);
    const second = pageSchema.parse((await me.agent.get(`${API}/users/me/reports`).query({ limit: 2, cursor: first.meta.nextCursor! })).body);
    expect(second.data.map((r) => r.id)).toEqual([a.id]);
    expect(second.data[0]).toMatchObject({ contentState: "VISIBLE", hiddenReason: null, isAnonymousPublic: true, author: { kind: "user", id: me.user.id } });
    expect(second.meta).toEqual({ nextCursor: null, hasMore: false });

    expectProblem(await request(t.app).get(`${API}/users/me/reports`), 401, "UNAUTHENTICATED");
  });
});
