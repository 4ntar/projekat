// Web Push (Phase 14.6, ADR 028, docs/TESTING.md §4.3k, T-PUSH-04..17) against the real DB. The push
// service is a local mock on 127.0.0.1: no request ever reaches Google, Mozilla, Apple or Microsoft, and
// the developer's own VAPID keys are dropped (test/env.ts); this file makes its own.
import { createPublicKey, randomUUID, verify } from "node:crypto";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { pushConfigSchema, pushSettingsSchema, pushTestResultSchema } from "@mojgrad/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sha256Hex } from "../src/core/auth/crypto.ts";
import { DAY_MS, HOUR_MS } from "../src/core/time/clock.ts";
import { generateVapidKeys } from "../src/modules/push/web-push.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { browserKeys, decryptPushMessage, type BrowserKeys } from "./helpers/push.ts";
import { createCategoryIn, createCityAt, insertReport, SARAJEVO, TUZLA } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

// A Tuesday, 12:00 UTC (13:00 in Sarajevo).
const START = "2026-12-01T12:00:00.000Z";
const VAPID = generateVapidKeys();
const ANDROID_CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

// ---- the mock push service -----------------------------------------------------------------------
interface Received {
  path: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
}
let received: Received[] = [];
const answer = new Map<string, number>();
let server: Server;
let origin = "";

let t: ReturnType<typeof createTestApp>;
let off: ReturnType<typeof createTestApp>;

const w = {} as {
  sarajevo: { id: string; slug: string };
  tuzla: { id: string; slug: string };
  category: { id: string };
  inst: { id: string; slug: string; name: string };
  admin: TestUser;
  staff: TestUser;
  author: TestUser;
  neighbour: TestUser;
  other: TestUser;
};

type Session = { agent: ReturnType<typeof browser>; s: SignedIn };
/** A new session (a new device). Sign-ins are throttled per account, so tests use as() unless they need several devices. */
async function session(user: TestUser, userAgent = ANDROID_CHROME): Promise<Session> {
  const agent = browser(t.app, { userAgent });
  return { agent, s: await signIn(agent, user) };
}
const signedIn = new Map<string, Session>();
/** The person's one session for this file. */
async function as(user: TestUser): Promise<Session> {
  let s = signedIn.get(user.id);
  if (!s) {
    s = await session(user);
    signedIn.set(user.id, s);
  }
  return s;
}
const call = ({ agent, s }: Session) => ({
  get: (p: string) => agent.get(`${API}${p}`),
  put: (p: string, body: object) => agent.put(`${API}${p}`).set("X-CSRF-Token", s.csrfToken).send(body),
  post: (p: string, body: object = {}) => agent.post(`${API}${p}`).set("X-CSRF-Token", s.csrfToken).send(body),
  patch: (p: string, body: object) => agent.patch(`${API}${p}`).set("X-CSRF-Token", s.csrfToken).send(body),
  del: (p: string, body?: object) => agent.delete(`${API}${p}`).set("X-CSRF-Token", s.csrfToken).send(body ?? {}),
});

interface Device {
  endpoint: string;
  path: string;
  keys: BrowserKeys;
}
function newDevice(): Device {
  const path = `/push/${randomUUID()}`;
  return { endpoint: `${origin}${path}`, path, keys: browserKeys() };
}
async function subscribe(who: Session, device = newDevice()) {
  const res = await call(who).post("/push/subscriptions", { endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.keys.p256dh, auth: device.keys.auth } });
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return device;
}
/** What the device received, decrypted as the browser would. */
const inbox = (device: Device) =>
  received.filter((r) => r.path === device.path).map((r) => JSON.parse(decryptPushMessage(r.body, device.keys).toString()) as Record<string, string>);

beforeAll(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      received.push({ path: req.url ?? "", headers: req.headers, body: Buffer.concat(chunks) });
      res.statusCode = answer.get(req.url ?? "") ?? 201;
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  origin = `http://${host}`;
  t = createTestApp({ VAPID_PUBLIC_KEY: VAPID.publicKey, VAPID_PRIVATE_KEY: VAPID.privateKey, VAPID_SUBJECT: "https://mojgrad.example", PUSH_TEST_ENDPOINT_HOSTS: host });
  off = createTestApp();

  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.sarajevo = await createCityAt(db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  await db.city.update({ where: { id: w.sarajevo.id }, data: { localizedNames: { bs: { nom: "Sarajevo", gen: "Sarajeva", acc: "Sarajevo", loc: "Sarajevu", gender: "n" } } } });
  w.tuzla = await createCityAt(db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.category = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.admin = await createUser(db, { role: "SUPER_ADMIN" });
  w.inst = await createInstitution(db, { cityId: w.sarajevo.id, name: "Gradska uprava Sarajevo" });
  w.staff = await createUser(db, { displayName: "Službenica", primaryCityId: w.sarajevo.id });
  await createMembership(db, { userId: w.staff.id, institutionId: w.inst.id, grantedById: w.admin.id });
  w.author = await createUser(db, { displayName: "Autorica", primaryCityId: w.sarajevo.id });
  w.neighbour = await createUser(db, { displayName: "Komšija", primaryCityId: w.sarajevo.id });
  w.other = await createUser(db, { displayName: "Iz Tuzle", primaryCityId: w.tuzla.id });
});

beforeEach(async () => {
  t.clock.set(START);
  received = [];
  answer.clear();
  // Every test starts with no devices, default preferences and an empty outbox.
  await t.db.pushSubscription.deleteMany();
  await t.db.pushPreference.deleteMany();
  await t.db.pushDailyMark.deleteMany();
  await t.db.notification.updateMany({ where: { pushPending: true }, data: { pushPending: false } });
  await t.db.officialAnnouncement.updateMany({ where: { pushPending: true }, data: { pushPending: false } });
});

afterAll(async () => {
  await t.close();
  await off.close();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("subscriptions", () => {
  it("T-PUSH-04: the config gives the public key; only allowlisted endpoints and valid keys are stored", async () => {
    const me = call(await as(w.author));
    expect(pushConfigSchema.parse((await me.get("/push/config")).body.data)).toEqual({ enabled: true, publicKey: VAPID.publicKey });

    const keys = browserKeys();
    for (const endpoint of ["https://example.com/push/1", "http://169.254.169.254/latest/meta-data", "https://fcm.googleapis.com.evil.test/fcm/send/x", `${origin.replace("127.0.0.1", "localhost")}/push/1`]) {
      expectProblem(await me.post("/push/subscriptions", { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }), 422, "PUSH_ENDPOINT_NOT_ALLOWED");
    }
    const offCurve = Buffer.from(keys.p256dh, "base64url");
    offCurve[64] = offCurve[64]! ^ 0x01;
    const device = newDevice();
    expectProblem(await me.post("/push/subscriptions", { endpoint: device.endpoint, keys: { p256dh: offCurve.toString("base64url"), auth: keys.auth } }), 422, "PUSH_KEYS_INVALID");
    expectProblem(await me.post("/push/subscriptions", { endpoint: device.endpoint, keys: { p256dh: keys.p256dh, auth: "c2hvcnQ" } }), 422, "PUSH_KEYS_INVALID");
    expectProblem(await me.post("/push/subscriptions", { endpoint: device.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, userId: w.other.id }), 400, "VALIDATION_FAILED");
    expect(received).toHaveLength(0);
    expect(await t.db.pushSubscription.count()).toBe(0);

    const ok = await me.post("/push/subscriptions", { endpoint: device.endpoint, expirationTime: null, keys: { p256dh: device.keys.p256dh, auth: device.keys.auth } });
    expect(ok.status).toBe(201);
    expect(pushSettingsSchema.parse(ok.body.data)).toEqual({
      preferences: { reports: true, work: true, air: false, announcements: false },
      devices: 1,
      thisDevice: true,
      // No membership, and this app has no air quality (no WAQI token): only these two can ever arrive.
      available: ["reports", "announcements"],
    });
    const row = await t.db.pushSubscription.findFirstOrThrow({ select: { userId: true, sessionId: true, device: true, endpointHash: true } });
    expect(row).toMatchObject({ userId: w.author.id, device: "Chrome · Android", endpointHash: sha256Hex(device.endpoint) });
    expect(row.sessionId).not.toBeNull();

    const hash = sha256Hex(device.endpoint);
    expect((await me.get(`/push/settings?endpointHash=${hash}`)).body.data.thisDevice).toBe(true);
    expect((await me.get(`/push/settings?endpointHash=${sha256Hex("https://fcm.googleapis.com/fcm/send/other")}`)).body.data.thisDevice).toBe(false);
    expect((await me.get("/push/settings")).body.data.thisDevice).toBeNull();
    expectProblem(await me.get("/push/settings?endpointHash=abc"), 400, "VALIDATION_FAILED");
  });

  it("T-PUSH-05: a browser belongs to the last person who subscribed with it; at most ten devices each", async () => {
    const device = await subscribe(await as(w.author));
    const neighbour = call(await as(w.neighbour));
    await subscribe(await as(w.neighbour), device);
    expect(await t.db.pushSubscription.findMany({ select: { userId: true } })).toEqual([{ userId: w.neighbour.id }]);
    // Another person's endpoint cannot be removed: the delete only ever touches the caller's own rows.
    expect((await call(await as(w.author)).del("/push/subscriptions", { endpoint: device.endpoint })).status).toBe(204);
    expect(await t.db.pushSubscription.count()).toBe(1);
    expect((await neighbour.del("/push/subscriptions", { endpoint: device.endpoint })).status).toBe(204);
    expect(await t.db.pushSubscription.count()).toBe(0);

    // Someone with many devices (a person of their own: subscriptions are limited to 30 an hour each).
    const collector = await createUser(t.db, { displayName: "Ima mnogo uređaja" });
    const many = await as(collector);
    const first = await subscribe(many);
    for (let i = 0; i < 10; i++) {
      t.clock.set(new Date(Date.parse(START) + (i + 1) * 60_000));
      await subscribe(many);
    }
    expect(await t.db.pushSubscription.count({ where: { userId: collector.id } })).toBe(10);
    expect(await t.db.pushSubscription.count({ where: { endpointHash: sha256Hex(first.endpoint) } })).toBe(0);
  });

  it("T-PUSH-06: preferences per kind, with the defaults of Q21 until changed", async () => {
    const me = call(await as(w.author));
    expect((await me.get("/push/settings")).body.data.preferences).toEqual({ reports: true, work: true, air: false, announcements: false });
    const saved = await me.put("/push/preferences", { reports: false, work: true, air: true, announcements: true });
    expect(saved.status).toBe(200);
    expect(saved.body.data.preferences).toEqual({ reports: false, work: true, air: true, announcements: true });
    expect((await me.get("/push/settings")).body.data.preferences).toEqual({ reports: false, work: true, air: true, announcements: true });
    expectProblem(await me.put("/push/preferences", { reports: true }), 400, "VALIDATION_FAILED");
    // Staff and field workers also get work pushes.
    expect((await call(await as(w.staff)).get("/push/settings")).body.data.available).toEqual(["reports", "work", "announcements"]);
  });
});

describe("the outbox", () => {
  it("T-PUSH-07: a status change reaches the author's device encrypted and signed, never the staff member who made it", async () => {
    const report = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, title: "Rupa kod škole" });
    const authorDevice = await subscribe(await as(w.author));
    const staffSession = await as(w.staff);
    const staffDevice = await subscribe(staffSession);
    expect((await call(staffSession).put(`/reports/${report.id}/follow`, {})).status).toBe(204);

    const changed = await call(staffSession).patch(`/reports/${report.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED", reason: "Potvrđeno na terenu." });
    expect(changed.status).toBe(200);
    const drained = await t.push.drainOutbox();
    expect(drained).toMatchObject({ sent: 1, failed: 0, removed: 0 });

    expect(inbox(staffDevice)).toEqual([]);
    expect(inbox(authorDevice)).toEqual([{ title: "Prijava je sada: Potvrđeno", body: `#${report.number} Rupa kod škole`, path: `/prijave/${report.number}#tok`, tag: `prijava-${report.number}` }]);
    const [req] = received;
    expect(req!.headers).toMatchObject({ ttl: "86400", "content-encoding": "aes128gcm", "content-type": "application/octet-stream", urgency: "normal" });
    // The topic (which the push service reads in the clear) does not name the report.
    expect(req!.headers.topic).toMatch(/^[\w-]{32}$/);
    expect(req!.headers.topic).not.toMatch(/prijava/i);
    // The VAPID token is for this push service's origin and verifies with the public key it names.
    const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(String(req!.headers.authorization));
    expect(m?.[4]).toBe(VAPID.publicKey);
    expect(JSON.parse(Buffer.from(m![2]!, "base64url").toString())).toMatchObject({ aud: origin, sub: "https://mojgrad.example" });
    const pub = Buffer.from(VAPID.publicKey, "base64url");
    const key = createPublicKey({ format: "jwk", key: { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") } });
    expect(verify("sha256", Buffer.from(`${m![1]}.${m![2]}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(m![3]!, "base64url"))).toBe(true);

    // Each row is looked at once.
    expect(await t.db.notification.count({ where: { reportId: report.id, pushPending: true } })).toBe(0);
    expect((await t.push.drainOutbox()).sent).toBe(0);
    expect(received).toHaveLength(1);
  });

  it("T-PUSH-08: a kind turned off stays in the app only; kinds outside Q21 never push", async () => {
    const report = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id });
    const author = await as(w.author);
    const device = await subscribe(author);
    await call(author).put("/push/preferences", { reports: false, work: true, air: false, announcements: false });
    expect((await call(await as(w.staff)).patch(`/reports/${report.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED" })).status).toBe(200);
    expect((await t.push.drainOutbox()).notifications).toBe(1);

    await call(author).put("/push/preferences", { reports: true, work: true, air: false, announcements: false });
    await t.db.notification.create({ data: { userId: w.author.id, type: "COMMENT_REPLY", reportId: report.id, dedupeKey: `reply:${randomUUID()}`, data: {} } });
    await t.db.notification.create({ data: { userId: w.author.id, type: "INITIATIVE_UPDATED", dedupeKey: `init:${randomUUID()}`, data: { kind: "update", title: "Čišćenje parka" } } });
    expect((await t.push.drainOutbox()).notifications).toBe(2);
    expect(inbox(device)).toEqual([]);
    // In the app the notifications are there as before.
    expect(await t.db.notification.count({ where: { userId: w.author.id, OR: [{ reportId: report.id }, { type: "INITIATIVE_UPDATED" }] } })).toBe(3);
  });

  it("T-PUSH-09: field work pushes to the worker and to staff, with links into the app", async () => {
    const report = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, title: "Polomljena klupa" });
    const taskId = randomUUID();
    const staffDevice = await subscribe(await as(w.staff));
    const workerDevice = await subscribe(await as(w.neighbour));
    await t.db.notification.createMany({
      data: [
        { userId: w.neighbour.id, type: "WORK_TASK_ASSIGNED", reportId: report.id, dedupeKey: `a:${taskId}`, data: { taskId, audience: "worker", reportNumber: report.number, title: report.title } },
        { userId: w.staff.id, type: "WORK_TASK_SUBMITTED", reportId: report.id, dedupeKey: `s:${taskId}`, data: { taskId, audience: "staff", reportNumber: report.number, title: report.title } },
        { userId: w.neighbour.id, type: "WORK_TASK_APPROVED", reportId: report.id, dedupeKey: `ok:${taskId}`, data: { taskId, audience: "worker", reportNumber: report.number, title: report.title } },
      ],
    });
    await t.push.drainOutbox();
    expect(inbox(workerDevice)).toEqual([{ title: "Novi terenski zadatak", body: `#${report.number} Polomljena klupa`, path: `/zadaci/${taskId}`, tag: `zadatak-${taskId}` }]);
    expect(inbox(staffDevice)).toEqual([{ title: "Posao čeka tvoj pregled", body: `#${report.number} Polomljena klupa`, path: `/radni-prostor/radnici?prijava=${report.number}`, tag: `pregled-${taskId}` }]);
  });

  it("T-PUSH-10: a 404 or 410 deletes the subscription; other failures are counted", async () => {
    const report = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id });
    const author = await as(w.author);
    const gone = await subscribe(author);
    const flaky = await subscribe(author);
    answer.set(gone.path, 410);
    answer.set(flaky.path, 503);
    expect((await call(await as(w.staff)).patch(`/reports/${report.id}/status`, { expectedStatus: "SUBMITTED", toStatus: "VERIFIED" })).status).toBe(200);
    expect(await t.push.drainOutbox()).toMatchObject({ sent: 0, failed: 1, removed: 1 });
    expect(await t.db.pushSubscription.count({ where: { endpointHash: sha256Hex(gone.endpoint) } })).toBe(0);
    expect(await t.db.pushSubscription.findFirstOrThrow({ where: { endpointHash: sha256Hex(flaky.endpoint) }, select: { failureCount: true } })).toEqual({ failureCount: 1 });
  });

  it("T-PUSH-11: what waited longer than the TTL (24 hours) is dropped, not sent late", async () => {
    const report = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id });
    const device = await subscribe(await as(w.author));
    await t.db.notification.create({
      data: { userId: w.author.id, type: "REPORT_STATUS_CHANGED", reportId: report.id, dedupeKey: `old:${randomUUID()}`, data: { toStatus: "VERIFIED" }, createdAt: new Date(Date.parse(START) - 25 * HOUR_MS) },
    });
    expect((await t.push.drainOutbox()).notifications).toBe(1);
    expect(inbox(device)).toEqual([]);
  });

  it("T-PUSH-12: a published announcement reaches those in its city who turned announcements on, never its author", async () => {
    const staff = await as(w.staff);
    const staffDevice = await subscribe(staff);
    await call(staff).put("/push/preferences", { reports: true, work: true, air: false, announcements: true });
    const fan = await as(w.author);
    const fanDevice = await subscribe(fan);
    await call(fan).put("/push/preferences", { reports: true, work: true, air: false, announcements: true });
    const quietDevice = await subscribe(await as(w.neighbour));
    const far = await as(w.other);
    const farDevice = await subscribe(far);
    await call(far).put("/push/preferences", { reports: true, work: true, air: false, announcements: true });

    const fields = { type: "UTILITY_OUTAGE", title: "Bez vode u Ulici Zmaja od Bosne", body: "Zbog radova na vodovodu u utorak od 9 do 14 sati." };
    const draft = await call(staff).post(`/institutions/${w.inst.slug}/announcements`, { ...fields, publish: false });
    expect(draft.status).toBe(201);
    expect((await t.push.drainOutbox()).announcements).toBe(0);
    expect(received).toHaveLength(0);

    expect((await call(staff).patch(`/institutions/${w.inst.slug}/announcements/${draft.body.data.id}`, { published: true })).status).toBe(200);
    await t.push.drainOutbox();
    expect(inbox(fanDevice)).toEqual([
      { title: "Novo obavještenje: Gradska uprava Sarajevo", body: "Bez vode u Ulici Zmaja od Bosne", path: `/${w.sarajevo.slug}/oglasna-ploca`, tag: `obavjestenje-${draft.body.data.id}` },
    ]);
    expect([inbox(staffDevice), inbox(quietDevice), inbox(farDevice)]).toEqual([[], [], []]);

    // Taken down and published again: no second push.
    await call(staff).patch(`/institutions/${w.inst.slug}/announcements/${draft.body.data.id}`, { published: false });
    await call(staff).patch(`/institutions/${w.inst.slug}/announcements/${draft.body.data.id}`, { published: true });
    await t.push.drainOutbox();
    expect(inbox(fanDevice)).toHaveLength(1);

    // Seeded demo notices never push.
    await t.db.officialAnnouncement.create({
      data: { institutionId: w.inst.id, cityId: w.sarajevo.id, authorId: w.staff.id, type: "PLANNED_WORKS", title: "Demo radovi", body: "Simulacija.", publishedAt: t.clock.now(), isDemo: true },
    });
    expect((await t.push.drainOutbox()).announcements).toBe(1);
    expect(inbox(fanDevice)).toHaveLength(1);
  });
});

describe("scheduled pushes", () => {
  async function station(aqi: number, measuredAt: Date, name = "Sarajevo Otoka, Bosnia Herzegovina") {
    await t.db.airQualityStation.create({
      data: { cityId: w.sarajevo.id, waqiId: 9000 + aqi, name, lat: 43.85, lng: 18.36, aqi, pollutants: { pm25: aqi }, attributions: [], measuredAt, fetchedAt: measuredAt },
    });
  }

  it("T-PUSH-13: the air alert goes to those who asked for it, once a day per city, from a fresh reading of 151 or more", async () => {
    await t.db.airQualityStation.deleteMany();
    const fan = await as(w.author);
    const device = await subscribe(fan);
    await call(fan).put("/push/preferences", { reports: true, work: true, air: true, announcements: false });
    const quietDevice = await subscribe(await as(w.neighbour));

    await station(150, t.clock.now());
    expect(await t.push.airAlerts()).toEqual({ cities: 0, sent: 0 });
    // A high reading that is four hours old does not count either.
    await station(190, new Date(Date.parse(START) - 4 * HOUR_MS), "Sarajevo Ilidža, Bosnia Herzegovina");
    expect(await t.push.airAlerts()).toEqual({ cities: 0, sent: 0 });

    await station(168, t.clock.now(), "Sarajevo Bjelave, Bosnia Herzegovina");
    expect(await t.push.airAlerts()).toEqual({ cities: 1, sent: 1 });
    expect(inbox(device)).toEqual([
      {
        title: "Zrak u Sarajevu je nezdrav",
        body: "Indeks 168 (Sarajevo Bjelave). Neki ljudi mogu osjetiti zdravstvene posljedice, a osjetljive grupe ozbiljnije.",
        path: `/${w.sarajevo.slug}/zrak`,
        tag: `zrak-${w.sarajevo.slug}`,
      },
    ]);
    expect(inbox(quietDevice)).toEqual([]);

    t.clock.set(new Date(Date.parse(START) + 6 * HOUR_MS));
    await t.db.airQualityStation.updateMany({ data: { measuredAt: t.clock.now() } });
    expect(await t.push.airAlerts()).toEqual({ cities: 0, sent: 0 });
    // The next local day (00:30 in Sarajevo), again.
    t.clock.set("2026-12-01T23:30:00.000Z");
    await t.db.airQualityStation.updateMany({ data: { measuredAt: t.clock.now() } });
    expect(await t.push.airAlerts()).toEqual({ cities: 1, sent: 1 });
  });

  it("T-PUSH-14: staff get the morning summary of overdue reports on weekdays from 07:00, once a day", async () => {
    const overdue = await insertReport(t.db, { cityId: w.sarajevo.id, categoryId: w.category.id, authorId: w.author.id, status: "VERIFIED" });
    await t.db.report.update({ where: { id: overdue.id }, data: { estimatedResolutionAt: new Date(Date.parse(START) - 2 * DAY_MS) } });
    await t.db.reportAssignment.create({ data: { reportId: overdue.id, institutionId: w.inst.id, assignedById: w.staff.id } });
    const device = await subscribe(await as(w.staff));
    const citizenDevice = await subscribe(await as(w.author));

    // Marks from more than a week ago are cleared by the hourly run.
    await t.db.pushDailyMark.create({ data: { key: "overdue:old", day: new Date("2026-11-20T00:00:00.000Z") } });
    t.clock.set("2026-12-01T05:30:00.000Z"); // 06:30 in Sarajevo
    expect(await t.push.overdueDigest()).toEqual({ users: 0, sent: 0 });
    expect(await t.db.pushDailyMark.count({ where: { key: "overdue:old" } })).toBe(0);
    t.clock.set("2026-12-01T06:10:00.000Z"); // 07:10
    expect(await t.push.overdueDigest()).toEqual({ users: 1, sent: 1 });
    expect(inbox(device)).toEqual([
      {
        title: "Jutarnji pregled: prijave koje kasne",
        body: "1 prijava tvoje institucije kasni s rješavanjem.",
        path: `/radni-prostor/prijave?grad=${w.sarajevo.slug}&dodjela=my_institution&kasni=1&sort=due`,
        tag: "kasne-prijave",
      },
    ]);
    expect(inbox(citizenDevice)).toEqual([]);
    t.clock.set("2026-12-01T09:00:00.000Z");
    expect(await t.push.overdueDigest()).toEqual({ users: 0, sent: 0 });
    // Saturday morning: nothing.
    t.clock.set("2026-12-05T07:00:00.000Z");
    expect(await t.push.overdueDigest()).toEqual({ users: 0, sent: 0 });
  });
});

describe("test push and signing out", () => {
  it("T-PUSH-15: a test push goes to this device only; a device the service forgot is removed", async () => {
    const author = await as(w.author);
    const device = await subscribe(author);
    const other = await subscribe(author);
    const res = await call(author).post("/push/test", { endpoint: device.endpoint });
    expect(pushTestResultSchema.parse(res.body.data)).toEqual({ result: "sent" });
    expect(inbox(device)).toEqual([{ title: "Probno obavještenje", body: "Obavještenja na ovom uređaju rade.", path: "/postavke#obavjestenja", tag: "probno" }]);
    expect(received[0]!.headers.urgency).toBe("high");
    expect(inbox(other)).toEqual([]);

    answer.set(device.path, 404);
    expect((await call(author).post("/push/test", { endpoint: device.endpoint })).body.data).toEqual({ result: "gone" });
    // A newer message with the same tag may replace an undelivered one: the same opaque topic.
    expect(received[1]!.headers.topic).toBe(received[0]!.headers.topic);
    expectProblem(await call(author).post("/push/test", { endpoint: device.endpoint }), 404, "NOT_FOUND");
    // Someone else's device is not found either.
    expectProblem(await call(await as(w.neighbour)).post("/push/test", { endpoint: other.endpoint }), 404, "NOT_FOUND");
  });

  it("T-PUSH-16: signing out, „Odjavi uređaj“, signing out everywhere else and deleting the account stop pushes", async () => {
    const phone = await session(w.author);
    t.clock.advance(1000);
    const laptop = await session(w.author, "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
    t.clock.advance(1000);
    const tablet = await session(w.author);
    const phoneDevice = await subscribe(phone);
    await subscribe(laptop);
    const tabletDevice = await subscribe(tablet);
    expect(await t.db.pushSubscription.count({ where: { userId: w.author.id } })).toBe(3);

    expect((await call(phone).post("/auth/logout")).status).toBe(204);
    expect(await t.db.pushSubscription.count({ where: { endpointHash: sha256Hex(phoneDevice.endpoint) } })).toBe(0);

    const laptopSession = await t.db.pushSubscription.findFirstOrThrow({ where: { device: "Chrome · Windows" }, select: { sessionId: true } });
    expect((await call(tablet).del(`/users/me/sessions/${laptopSession.sessionId}`)).status).toBe(204);
    expect(await t.db.pushSubscription.findMany({ where: { userId: w.author.id }, select: { endpointHash: true } })).toEqual([{ endpointHash: sha256Hex(tabletDevice.endpoint) }]);

    const another = await session(w.author);
    await subscribe(another);
    expect((await call(tablet).del("/users/me/sessions")).status).toBe(204);
    expect(await t.db.pushSubscription.findMany({ where: { userId: w.author.id }, select: { endpointHash: true } })).toEqual([{ endpointHash: sha256Hex(tabletDevice.endpoint) }]);

    // A new staff role (sessions revoked so the person signs in again) keeps the devices.
    const neighbour = await as(w.neighbour);
    await subscribe(neighbour);
    const admin = await as(w.admin);
    expect((await call(admin).post(`/institutions/${w.inst.slug}/members`, { userEmail: w.neighbour.email, role: "OFFICER" })).status).toBe(201);
    expect(await t.db.pushSubscription.count({ where: { userId: w.neighbour.id } })).toBe(1);

    await call(tablet).put("/push/preferences", { reports: true, work: true, air: true, announcements: true });
    expect((await call(tablet).del("/users/me", { password: w.author.password, confirm: "OBRIŠI" })).status).toBe(202);
    expect(await t.db.pushSubscription.count({ where: { userId: w.author.id } })).toBe(0);
    expect(await t.db.pushPreference.count({ where: { userId: w.author.id } })).toBe(0);
  });
});

describe("without VAPID keys", () => {
  it("T-PUSH-17: push is off, the outbox only clears its flags", async () => {
    const agent = browser(off.app);
    const s = await signIn(agent, w.neighbour);
    expect((await agent.get(`${API}/push/config`)).body.data).toEqual({ enabled: false, publicKey: null });
    const device = newDevice();
    const res = await agent
      .post(`${API}/push/subscriptions`)
      .set("X-CSRF-Token", s.csrfToken)
      .send({ endpoint: device.endpoint, keys: { p256dh: device.keys.p256dh, auth: device.keys.auth } });
    expectProblem(res, 404, "NOT_FOUND");
    await t.db.notification.create({ data: { userId: w.neighbour.id, type: "REPORT_STATUS_CHANGED", dedupeKey: `off:${randomUUID()}`, data: {} } });
    expect(await off.push.drainOutbox()).toEqual({ notifications: 1, announcements: 0, sent: 0, failed: 0, removed: 0 });
    expect(await t.db.notification.count({ where: { pushPending: true } })).toBe(0);
    expect(received).toHaveLength(0);
  });
});
