// Phase 12.1 against the real DB: citizen initiatives (T-INIT-*): creation, lists, support and
// sign-ups with exact counters, the organiser's status rules and updates, notifications, endorsement
// by city staff or a Super Admin, photos, moderation and the public profile count.
import { initiativeCardSchema, initiativeDetailSchema, initiativeEngagementSchema, notificationSchema, publicProfileSchema, uploadedInitiativeImageSchema } from "@mojgrad/shared";
import { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDiskStorage } from "../src/core/storage/storage.ts";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { createCityAt, makeJpeg, SARAJEVO, tempStorageDir, TUZLA } from "./helpers/report-fixtures.ts";
import type { Prisma } from "../src/generated/prisma/client.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const IN_A_WEEK = new Date(Date.parse(START) + 7 * DAY_MS).toISOString();
const tmp = tempStorageDir();
const t = createTestApp({ TRUST_PROXY: "1" }, { storage: createLocalDiskStorage(tmp.dir) });

const w = {} as {
  sarajevo: { id: string; slug: string };
  tuzla: { id: string; slug: string };
  instSa: { id: string; slug: string; name: string };
  instSa2: { id: string; slug: string; name: string };
  instTz: { id: string; slug: string; name: string };
  admin: TestUser;
  moderator: TestUser;
  staffSa: TestUser;
  staffTz: TestUser;
  organizer: TestUser;
  citizen: TestUser;
  neighbour: TestUser;
  unverified: TestUser;
};

type Who = "admin" | "moderator" | "staffSa" | "staffTz" | "organizer" | "citizen" | "neighbour" | "unverified";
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
    upload: (file: Buffer) => h(agent.post(`${API}/initiatives/images`)).attach("file", file, { filename: "akcija.jpg", contentType: "image/jpeg" }),
  };
}
const guest = () => browser(t.app);

const body = (over: Record<string, unknown> = {}) => ({
  citySlug: w.sarajevo.slug,
  category: "CLEANUP",
  title: "Čišćenje obale Miljacke",
  description: "Okupljamo se da očistimo obalu od Vrbanje do Skenderije i odvojimo otpad za reciklažu.",
  goal: "Očistiti dva kilometra obale",
  latitude: SARAJEVO.center.lat,
  longitude: SARAJEVO.center.lng,
  addressText: "Obala Kulina bana",
  ...over,
});

async function create(over: Record<string, unknown> = {}) {
  const res = await (await as("organizer")).post("/initiatives", body(over));
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return initiativeDetailSchema.parse(res.body.data);
}

/** Direct insert for tests that are not about creation (POST /initiatives is rate-limited per day). */
let seq = 0;
async function seed(over: Partial<Prisma.CitizenInitiativeUncheckedCreateInput> = {}) {
  seq += 1;
  return t.db.citizenInitiative.create({
    data: {
      cityId: w.sarajevo.id,
      organizerId: w.organizer.id,
      category: "CLEANUP",
      title: `Akcija čišćenja broj ${seq}`,
      description: "Okupljamo se da očistimo obalu i odvojimo otpad za reciklažu.",
      goal: "Očistiti dva kilometra obale",
      createdAt: new Date(Date.parse(START) + seq * 1000),
      ...over,
    },
    select: { id: true },
  });
}

const notificationsOf = async (who: Who) =>
  z.array(notificationSchema).parse((await (await as(who)).get("/notifications?limit=50")).body.data);

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.admin = await createUser(db, { role: "SUPER_ADMIN" });
  w.moderator = await createUser(db, { role: "MODERATOR" });
  w.staffSa = await createUser(db, { displayName: "Službenik Sarajevo" });
  w.staffTz = await createUser(db, { displayName: "Službenik Tuzla" });
  w.instSa = await createInstitution(db, { cityId: w.sarajevo.id, name: "Gradska uprava Sarajevo" });
  w.instSa2 = await createInstitution(db, { cityId: w.sarajevo.id, name: "KJKP Park" });
  w.instTz = await createInstitution(db, { cityId: w.tuzla.id, name: "Gradska uprava Tuzla" });
  await createMembership(db, { userId: w.staffSa.id, institutionId: w.instSa.id, grantedById: w.admin.id });
  await createMembership(db, { userId: w.staffTz.id, institutionId: w.instTz.id, grantedById: w.admin.id });
  w.organizer = await createUser(db, { displayName: "Organizatorka Akcije" });
  w.citizen = await createUser(db, { displayName: "Komšija" });
  w.neighbour = await createUser(db, { displayName: "Komšinica" });
  w.unverified = await createUser(db, { emailVerified: false });
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await t.close();
  tmp.cleanup();
});

describe("creating and reading", () => {
  it("T-INIT-01 a verified citizen starts an initiative; a start time makes it SCHEDULED; it is audited", async () => {
    const open = await create();
    expect(open).toMatchObject({ status: "OPEN", supportCount: 0, participantCount: 0, endorsement: null, isDemo: false });
    expect(open.organizer).toMatchObject({ kind: "user", displayName: "Organizatorka Akcije" });
    expect(open.permissions).toEqual({ manage: true, endorse: false, withdrawEndorsement: false, flag: false });
    expect(open.participants).toEqual([]);

    const scheduled = await create({ eventStartAt: IN_A_WEEK });
    expect(scheduled.status).toBe("SCHEDULED");
    expect(await t.db.auditLog.count({ where: { action: "initiative.created", entityId: scheduled.id } })).toBe(1);

    const forGuest = initiativeDetailSchema.parse((await guest().get(`${API}/initiatives/${open.id}`)).body.data);
    expect(forGuest.viewer).toBeNull();
    expect(forGuest.participants).toBeNull();
    expect(forGuest.permissions).toEqual({ manage: false, endorse: false, withdrawEndorsement: false, flag: false });
  });

  it("T-INIT-01b unverified users, places outside the city and past start times are refused", async () => {
    expectProblem(await (await as("unverified")).post("/initiatives", body()), 403, "EMAIL_NOT_VERIFIED");
    expectProblem(await (await as("organizer")).post("/initiatives", body({ latitude: TUZLA.center.lat, longitude: TUZLA.center.lng })), 422, "LOCATION_OUT_OF_COVERAGE");
    expectProblem(await (await as("organizer")).post("/initiatives", body({ eventStartAt: "2026-11-01T10:00:00.000Z" })), 422, "VALIDATION_FAILED");
    expectProblem(await (await as("organizer")).post("/initiatives", body({ latitude: SARAJEVO.center.lat, longitude: null })), 400, "VALIDATION_FAILED");
    expectProblem(await (await as("organizer")).post("/initiatives", body({ eventStartAt: IN_A_WEEK, eventEndAt: START })), 400, "VALIDATION_FAILED");
    expectProblem(await (await as("organizer")).post("/initiatives", body({ organizerId: w.citizen.id })), 400, "VALIDATION_FAILED");
  });

  it("T-INIT-02 lists split active and past, filter by category, page by cursor and skip hidden and other cities", async () => {
    await t.db.citizenInitiative.deleteMany({});
    const a = await seed({ title: "Sadnja lipa u Velikom parku", category: "TREE_PLANTING" });
    const b = await seed({ title: "Klupe za park na Ciglanama" });
    const c = await seed({ title: "Uređenje igrališta na Grbavici", category: "PLAYGROUND", status: "COMPLETED" });
    await seed({ title: "Sakrivena inicijativa za test", contentState: "HIDDEN" });
    await seed({ cityId: w.tuzla.id, title: "Inicijativa u drugom gradu" });

    const list = async (q: string) => {
      const res = await guest().get(`${API}/initiatives?city=${w.sarajevo.slug}${q}`);
      expect(res.status).toBe(200);
      return { ids: z.array(initiativeCardSchema).parse(res.body.data).map((x) => x.id), meta: res.body.meta as { nextCursor: string | null; hasMore: boolean } };
    };
    expect((await list("")).ids).toEqual([b.id, a.id]);
    expect((await list("&status=past")).ids).toEqual([c.id]);
    expect((await list("&category=TREE_PLANTING")).ids).toEqual([a.id]);
    const first = await list("&limit=1");
    expect(first.ids).toEqual([b.id]);
    expect(first.meta.hasMore).toBe(true);
    const second = await list(`&limit=1&cursor=${first.meta.nextCursor}`);
    expect(second.ids).toEqual([a.id]);
    expect(second.meta).toEqual({ nextCursor: null, hasMore: false });
    expectProblem(await guest().get(`${API}/initiatives?city=nepostojeci-grad`), 404, "NOT_FOUND");
  });
});

describe("support and sign-ups", () => {
  it("T-INIT-03 support and sign-up are idempotent and the counters follow; the organiser, unverified users and closed initiatives are refused", async () => {
    const i = await seed();
    const c = await as("citizen");
    const s1 = initiativeEngagementSchema.parse((await c.put(`/initiatives/${i.id}/support`)).body.data);
    expect(s1).toEqual({ supported: true, participating: false, supportCount: 1, participantCount: 0 });
    expect((await c.put(`/initiatives/${i.id}/support`)).body.data.supportCount).toBe(1);
    expect((await c.put(`/initiatives/${i.id}/participation`)).body.data).toEqual({ supported: true, participating: true, supportCount: 1, participantCount: 1 });
    expect((await c.del(`/initiatives/${i.id}/participation`)).body.data.participantCount).toBe(0);
    expect((await c.put(`/initiatives/${i.id}/participation`)).body.data.participantCount).toBe(1);
    expect((await c.del(`/initiatives/${i.id}/support`)).body.data).toEqual({ supported: false, participating: true, supportCount: 0, participantCount: 1 });
    expect((await c.del(`/initiatives/${i.id}/support`)).body.data.supportCount).toBe(0);

    expectProblem(await (await as("organizer")).put(`/initiatives/${i.id}/support`), 403, "CANNOT_SUPPORT_OWN_INITIATIVE");
    expectProblem(await (await as("unverified")).put(`/initiatives/${i.id}/support`), 403, "EMAIL_NOT_VERIFIED");
    await t.db.citizenInitiative.update({ where: { id: i.id }, data: { status: "CANCELLED" } });
    expectProblem(await c.put(`/initiatives/${i.id}/support`), 409, "INITIATIVE_CLOSED");
    expectProblem(await guest().put(`${API}/initiatives/${i.id}/support`), 401, "UNAUTHENTICATED");
  });

  it("T-INIT-04 concurrent support from many users never loses an increment (row lock)", async () => {
    const i = await seed();
    const users = await Promise.all(Array.from({ length: 8 }, () => createUser(t.db)));
    const agents = await Promise.all(
      users.map(async (u) => {
        const a = browser(t.app);
        return { a, s: await signIn(a, u) };
      }),
    );
    const results = await Promise.all(agents.map(({ a, s }) => a.put(`${API}/initiatives/${i.id}/support`).set("X-CSRF-Token", s.csrfToken).send({})));
    expect(results.every((r) => r.status === 200)).toBe(true);
    const row = await t.db.citizenInitiative.findUniqueOrThrow({ where: { id: i.id }, select: { supportCount: true } });
    expect(row.supportCount).toBe(8);
    expect(await t.db.initiativeSupport.count({ where: { initiativeId: i.id } })).toBe(8);
  });

  it("T-INIT-05 participants are a count for everyone and display names (never e-mails) for the organiser", async () => {
    const i = await seed();
    await (await as("citizen")).put(`/initiatives/${i.id}/participation`);
    await (await as("neighbour")).put(`/initiatives/${i.id}/participation`);
    const forOrganizer = await (await as("organizer")).get(`/initiatives/${i.id}`);
    const names = initiativeDetailSchema.parse(forOrganizer.body.data).participants?.map((p) => p.displayName);
    expect(names).toEqual(["Komšija", "Komšinica"]);
    expect(JSON.stringify(forOrganizer.body)).not.toContain("@example.com");
    const forCitizen = initiativeDetailSchema.parse((await (await as("citizen")).get(`/initiatives/${i.id}`)).body.data);
    expect(forCitizen).toMatchObject({ participantCount: 2, participants: null, viewer: { supported: false, participating: true } });
    expect(forCitizen.permissions).toEqual({ manage: false, endorse: false, withdrawEndorsement: false, flag: true });
  });
});

describe("organiser", () => {
  it("T-INIT-06 status rules: a start time is needed to schedule, final states stay final, expectedStatus guards, only the organiser", async () => {
    const i = await seed();
    const o = await as("organizer");
    expectProblem(await o.patch(`/initiatives/${i.id}`, { status: "SCHEDULED" }), 422, "VALIDATION_FAILED");
    expectProblem(await o.patch(`/initiatives/${i.id}`, { status: "COMPLETED" }), 422, "INITIATIVE_INVALID_TRANSITION");
    expectProblem(await o.patch(`/initiatives/${i.id}`, { eventStartAt: IN_A_WEEK, status: "SCHEDULED", expectedStatus: "SCHEDULED" }), 409, "INITIATIVE_STATUS_CONFLICT");
    expectProblem(await (await as("citizen")).patch(`/initiatives/${i.id}`, { title: "Tuđa izmjena naslova" }), 403, "FORBIDDEN");

    const scheduled = await o.patch(`/initiatives/${i.id}`, { eventStartAt: IN_A_WEEK, status: "SCHEDULED", expectedStatus: "OPEN" });
    expect(scheduled.status).toBe(200);
    expect(initiativeDetailSchema.parse(scheduled.body.data)).toMatchObject({ status: "SCHEDULED", eventStartAt: IN_A_WEEK });
    expectProblem(await o.patch(`/initiatives/${i.id}`, { eventStartAt: null }), 422, "VALIDATION_FAILED");
    expect((await o.patch(`/initiatives/${i.id}`, { status: "COMPLETED" })).body.data.status).toBe("COMPLETED");
    expectProblem(await o.patch(`/initiatives/${i.id}`, { title: "Izmjena nakon završetka" }), 409, "INITIATIVE_CLOSED");
    expect(await t.db.auditLog.count({ where: { action: "initiative.status_changed", entityId: i.id } })).toBe(2);
  });

  it("T-INIT-07 a status change and an important update notify supporters and participants once; a normal update and the organiser do not", async () => {
    const i = await seed();
    await (await as("citizen")).put(`/initiatives/${i.id}/support`);
    await (await as("neighbour")).put(`/initiatives/${i.id}/participation`);
    const o = await as("organizer");
    const before = (await notificationsOf("citizen")).length;

    await o.post(`/initiatives/${i.id}/updates`, { body: "Hvala svima, vidimo se uskoro!" });
    expect((await notificationsOf("citizen")).length).toBe(before);
    const posted = await o.post(`/initiatives/${i.id}/updates`, { body: "Mjesto okupljanja je promijenjeno: ispred Vijećnice.", isImportant: true });
    expect(posted.status).toBe(201);
    expect(initiativeDetailSchema.parse(posted.body.data).updates.map((u) => u.isImportant)).toEqual([true, false]);
    await o.patch(`/initiatives/${i.id}`, { eventStartAt: IN_A_WEEK, status: "SCHEDULED" });

    for (const who of ["citizen", "neighbour"] as const) {
      const mine = (await notificationsOf(who)).filter((n) => n.type === "INITIATIVE_UPDATED" && n.data.initiativeId === i.id);
      expect(mine.map((n) => n.data.kind).sort()).toEqual(["status", "update"]);
      expect(mine.find((n) => n.data.kind === "update")?.href).toBe(`/inicijative/${i.id}#novosti`);
      expect(mine.find((n) => n.data.kind === "status")?.href).toBe(`/inicijative/${i.id}`);
    }
    expect((await notificationsOf("organizer")).filter((n) => n.data.initiativeId === i.id)).toEqual([]);
    expectProblem(await (await as("citizen")).post(`/initiatives/${i.id}/updates`, { body: "Nisam organizator ove akcije" }), 403, "FORBIDDEN");
  });
});

describe("endorsement", () => {
  it("T-INIT-08 staff of the city endorse with their own institution; other cities, citizens and foreign institutions are refused; another institution's endorsement stays theirs; withdrawal is audited", async () => {
    const i = await seed();
    const staff = await as("staffSa");
    const detail = initiativeDetailSchema.parse((await staff.get(`/initiatives/${i.id}`)).body.data);
    expect(detail.permissions.endorse).toBe(true);
    expect(detail.endorsableInstitutions).toEqual([{ id: w.instSa.id, slug: w.instSa.slug, name: w.instSa.name }]);

    expectProblem(await (await as("staffTz")).put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instTz.id }), 403, "FORBIDDEN");
    expectProblem(await (await as("citizen")).put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instSa.id }), 403, "FORBIDDEN");
    // Withdrawing is refused to citizens and other cities' staff even while there is nothing to withdraw.
    expectProblem(await (await as("citizen")).del(`/initiatives/${i.id}/endorsement`), 403, "FORBIDDEN");
    expectProblem(await (await as("staffTz")).del(`/initiatives/${i.id}/endorsement`), 403, "FORBIDDEN");
    expectProblem(await staff.put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instTz.id }), 422, "VALIDATION_FAILED");
    expectProblem(await staff.put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instSa2.id }), 403, "FORBIDDEN");

    const endorsed = await staff.put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instSa.id });
    expect(endorsed.status).toBe(200);
    const afterEndorse = initiativeDetailSchema.parse(endorsed.body.data);
    expect(afterEndorse.endorsement?.institution.name).toBe(w.instSa.name);
    expect(afterEndorse.permissions).toMatchObject({ endorse: true, withdrawEndorsement: true });
    const organizerNotes = (await notificationsOf("organizer")).filter((n) => n.data.initiativeId === i.id);
    expect(organizerNotes.map((n) => [n.data.kind, n.data.institutionName])).toEqual([["endorsed", w.instSa.name]]);

    const admin = await as("admin");
    const forAdmin = initiativeDetailSchema.parse((await admin.get(`/initiatives/${i.id}`)).body.data);
    expect(forAdmin.endorsableInstitutions.map((x) => x.id).sort()).toEqual([w.instSa.id, w.instSa2.id].sort());
    expect((await admin.put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instSa2.id })).body.data.endorsement.institution.name).toBe(w.instSa2.name);
    // Another institution's endorsement: staff of instSa can neither replace nor withdraw it.
    const forStaff = initiativeDetailSchema.parse((await staff.get(`/initiatives/${i.id}`)).body.data);
    expect(forStaff.permissions).toMatchObject({ endorse: false, withdrawEndorsement: false });
    expect(forStaff.endorsableInstitutions).toEqual([]);
    expectProblem(await staff.put(`/initiatives/${i.id}/endorsement`, { institutionId: w.instSa.id }), 403, "FORBIDDEN");
    expectProblem(await staff.del(`/initiatives/${i.id}/endorsement`), 403, "FORBIDDEN");
    expect((await admin.del(`/initiatives/${i.id}/endorsement`)).body.data.endorsement).toBeNull();
    expect(await t.db.auditLog.count({ where: { action: "initiative.endorsed", entityId: i.id } })).toBe(2);
    expect(await t.db.auditLog.count({ where: { action: "initiative.endorsement_removed", entityId: i.id } })).toBe(1);
  });
});

describe("photos, moderation and profile", () => {
  it("T-INIT-09 initiative photos upload as PENDING and are claimed by their uploader only", async () => {
    const jpeg = await makeJpeg({ width: 900, height: 600 });
    const up = await (await as("organizer")).upload(jpeg);
    expect(up.status).toBe(201);
    const photo = uploadedInitiativeImageSchema.parse(up.body.data);
    const foreign = uploadedInitiativeImageSchema.parse((await (await as("citizen")).upload(jpeg)).body.data);
    expectProblem(await (await as("organizer")).post("/initiatives", body({ imageIds: [foreign.imageId] })), 422, "PENDING_IMAGE_INVALID");
    const created = await create({ imageIds: [photo.imageId] });
    expect(created.images.map((img) => img.id)).toEqual([photo.imageId]);
    expect(created.coverImage?.id).toBe(photo.imageId);
    expectProblem(await (await as("unverified")).upload(jpeg), 403, "EMAIL_NOT_VERIFIED");
  });

  it("T-INIT-10 a flagged initiative hidden by a moderator leaves the list, stays readable for its organiser and notifies them", async () => {
    const i = await seed({ title: "Inicijativa koja krši pravila" });
    const flag = await (await as("citizen")).post("/moderation/flags", { targetType: "initiative", targetId: i.id, reason: "SPAM" });
    expect(flag.status).toBe(201);
    expectProblem(await (await as("organizer")).post("/moderation/flags", { targetType: "initiative", targetId: i.id, reason: "SPAM" }), 403, "FORBIDDEN");
    const queue = await (await as("moderator")).get("/moderation/flags?targetType=initiative");
    expect(queue.body.data.map((f: { target: { id: string; href: string } }) => [f.target.id, f.target.href])).toContainEqual([i.id, `/inicijative/${i.id}`]);

    const hide = await (await as("moderator")).post("/moderation/actions", { targetType: "initiative", targetId: i.id, action: "HIDE", reason: "Reklamni sadržaj" });
    expect(hide.status).toBe(204);
    const ids = z.array(initiativeCardSchema).parse((await guest().get(`${API}/initiatives?city=${w.sarajevo.slug}`)).body.data).map((x) => x.id);
    expect(ids).not.toContain(i.id);
    expectProblem(await guest().get(`${API}/initiatives/${i.id}`), 404, "NOT_FOUND");
    const own = initiativeDetailSchema.parse((await (await as("organizer")).get(`/initiatives/${i.id}`)).body.data);
    expect(own).toMatchObject({ contentState: "HIDDEN", hiddenReason: "Reklamni sadržaj" });
    expect(own.permissions.manage).toBe(false);
    const note = (await notificationsOf("organizer")).find((n) => n.type === "CONTENT_MODERATED" && n.data.initiativeId === i.id);
    expect(note?.href).toBe(`/inicijative/${i.id}`);
    expect(await t.db.contentFlag.count({ where: { initiativeId: i.id, status: "OPEN" } })).toBe(0);
  });

  it("T-INIT-11 the public profile counts supported visible initiatives (G-29)", async () => {
    const before = publicProfileSchema.parse((await guest().get(`${API}/users/${w.neighbour.id}`)).body.data).stats.supportedInitiativesCount;
    const i = await seed();
    await (await as("neighbour")).put(`/initiatives/${i.id}/support`);
    const after = publicProfileSchema.parse((await guest().get(`${API}/users/${w.neighbour.id}`)).body.data).stats.supportedInitiativesCount;
    expect(after).toBe(before + 1);
  });
});
