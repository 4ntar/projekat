// Phase 9: local news feed (demo articles + official announcements) and institution announcements.
// External feed ingestion (T-NEWS-01..07) is deferred by owner decision Q4; these cover what ships:
// display rules (T-NEWS-08..10) and announcement visibility, authorization and publishing (T-ANN-*).
import { announcementSchema, newsItemSchema, newsSourceSchema, type NewsItem } from "@mojgrad/shared";
import { createHash } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn, type SignedIn } from "./helpers/http.ts";
import { createCityAt, SARAJEVO, TUZLA } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp();
const NOW = new Date("2026-11-29T12:00:00.000Z");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(NOW.getTime() + ms);

const feedSchema = z.strictObject({ data: z.array(newsItemSchema), meta: z.strictObject({ nextCursor: z.string().nullable(), hasMore: z.boolean() }) });
const listSchema = z.strictObject({ data: z.array(announcementSchema) });

const w = {} as {
  sa: { id: string; slug: string };
  tz: { id: string; slug: string };
  instA: { id: string; slug: string };
  instB: { id: string; slug: string };
  instOff: { id: string; slug: string };
  instTz: { id: string; slug: string };
  admin: TestUser;
  staffA: TestUser;
  staffB: TestUser;
  citizen: TestUser;
};

async function client(user: TestUser) {
  const agent = browser(t.app);
  const s: SignedIn = await signIn(agent, user);
  const h = <T extends { set: (k: string, v: string) => T }>(req: T) => req.set("X-CSRF-Token", s.csrfToken);
  return {
    get: (p: string) => agent.get(`${API}${p}`),
    post: (p: string, body: object) => h(agent.post(`${API}${p}`)).send(body),
    patch: (p: string, body: object) => h(agent.patch(`${API}${p}`)).send(body),
  };
}

async function feed(query: Record<string, string | number>) {
  const res = await request(t.app).get(`${API}/news`).query(query);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return feedSchema.parse(res.body);
}
const titleOf = (it: NewsItem) => (it.kind === "official" ? it.announcement.title : it.article.title);
const idOf = (it: NewsItem) => (it.kind === "official" ? it.announcement.id : it.article.id);

const hash = (s: string) => createHash("sha256").update(s).digest("hex");
async function source(data: { name: string; type?: "RSS" | "DEMO"; displayMode?: "HEADLINE_ONLY" | "HEADLINE_EXCERPT"; permissionStatus?: "NOT_REQUESTED" | "REQUESTED" | "GRANTED" | "DENIED" | "NOT_REQUIRED"; reuseProhibited?: boolean; isActive?: boolean; isDemo?: boolean }) {
  return t.db.newsSource.create({
    data: { type: "RSS", isActive: true, homepageUrl: "https://example.com", ...data },
    select: { id: true },
  });
}
async function article(sourceId: string, data: { title: string; cityId: string | null; publishedAt: Date; url?: string; isDemo?: boolean; contentState?: "VISIBLE" | "HIDDEN" }) {
  const url = data.url ?? `https://example.com/vijesti/${encodeURIComponent(data.title)}`;
  return t.db.newsArticle.create({
    data: {
      sourceId,
      url,
      urlHash: hash(url),
      title: data.title,
      cityId: data.cityId,
      publishedAt: data.publishedAt,
      excerpt: "Kratak sažetak vijesti.",
      isDemo: data.isDemo ?? false,
      contentState: data.contentState ?? "VISIBLE",
    },
    select: { id: true },
  });
}
async function announcement(data: { institutionId: string; cityId: string; title: string; publishedAt: Date | null; validFrom?: Date | null; validUntil?: Date | null; contentState?: "VISIBLE" | "HIDDEN" }) {
  return t.db.officialAnnouncement.create({
    data: { authorId: w.admin.id, type: "ROAD_CLOSURE", body: "Tekst službenog obavještenja za građane.", ...data },
    select: { id: true },
  });
}

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  w.sa = await createCityAt(t.db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tz = await createCityAt(t.db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.instA = await createInstitution(t.db, { cityId: w.sa.id, name: "Gradska uprava" });
  w.instB = await createInstitution(t.db, { cityId: w.sa.id, name: "Komunalna služba" });
  w.instOff = await createInstitution(t.db, { cityId: w.sa.id, name: "Ugašena služba", isActive: false });
  w.instTz = await createInstitution(t.db, { cityId: w.tz.id, name: "Grad Tuzla" });
  w.admin = await createUser(t.db, { role: "SUPER_ADMIN", displayName: "Admin" });
  w.staffA = await createUser(t.db, { displayName: "Službenica A" });
  w.staffB = await createUser(t.db, { displayName: "Službenik B" });
  w.citizen = await createUser(t.db, { displayName: "Građanin" });
  await createMembership(t.db, { userId: w.staffA.id, institutionId: w.instA.id, grantedById: w.admin.id });
  await createMembership(t.db, { userId: w.staffB.id, institutionId: w.instB.id, grantedById: w.admin.id });

  // Sarajevo display-rule fixtures.
  const demo = await source({ name: "Demo izvor", type: "DEMO", displayMode: "HEADLINE_EXCERPT", permissionStatus: "NOT_REQUIRED", isDemo: true });
  const headlineOnly = await source({ name: "Samo naslovi", displayMode: "HEADLINE_ONLY", permissionStatus: "NOT_REQUESTED" });
  const prohibitedGranted = await source({ name: "Zabrana uz zabilježenu dozvolu", reuseProhibited: true, permissionStatus: "GRANTED" });
  const permitted = await source({ name: "Sažetak s dozvolom", displayMode: "HEADLINE_EXCERPT", permissionStatus: "GRANTED" });
  const prohibited = await source({ name: "Zabranjeno preuzimanje", reuseProhibited: true, isActive: false });
  const inactive = await source({ name: "Isključen izvor", isActive: false });
  await article(demo.id, { title: "Demo vijest", cityId: w.sa.id, publishedAt: at(-1 * HOUR), url: "demo://mojgrad.ba/vijesti/x", isDemo: true });
  await article(headlineOnly.id, { title: "Vijest samo naslov", cityId: w.sa.id, publishedAt: at(-2 * HOUR) });
  await article(prohibitedGranted.id, { title: "Vijest uz dozvolu za preuzimanje", cityId: w.sa.id, publishedAt: at(-3 * HOUR) });
  await article(permitted.id, { title: "Vijest sa sažetkom", cityId: w.sa.id, publishedAt: at(-4 * HOUR) });
  await article(prohibited.id, { title: "Vijest zabranjenog izvora", cityId: w.sa.id, publishedAt: at(-5 * HOUR) });
  await article(inactive.id, { title: "Vijest isključenog izvora", cityId: w.sa.id, publishedAt: at(-6 * HOUR) });
  await article(permitted.id, { title: "Opća vijest", cityId: null, publishedAt: at(-7 * HOUR) });
  await article(permitted.id, { title: "Skrivena vijest", cityId: w.sa.id, publishedAt: at(-8 * HOUR), contentState: "HIDDEN" });
  await article(permitted.id, { title: "Buduća vijest", cityId: w.sa.id, publishedAt: at(2 * HOUR) });
  await article(permitted.id, { title: "Tuzlanska vijest", cityId: w.tz.id, publishedAt: at(-1 * HOUR) });

  await announcement({ institutionId: w.instA.id, cityId: w.sa.id, title: "Aktivno obavještenje", publishedAt: at(-30 * 60_000), validFrom: at(-DAY), validUntil: at(DAY) });
  await announcement({ institutionId: w.instA.id, cityId: w.sa.id, title: "Nacrt obavještenja", publishedAt: null });
  await announcement({ institutionId: w.instA.id, cityId: w.sa.id, title: "Nedavno završeno", publishedAt: at(-10 * DAY), validUntil: at(-3 * DAY) });
  await announcement({ institutionId: w.instA.id, cityId: w.sa.id, title: "Davno završeno", publishedAt: at(-25 * DAY), validUntil: at(-20 * DAY) });
  await announcement({ institutionId: w.instA.id, cityId: w.sa.id, title: "Skriveno obavještenje", publishedAt: at(-2 * DAY), contentState: "HIDDEN" });
  await announcement({ institutionId: w.instOff.id, cityId: w.sa.id, title: "Obavještenje ugašene službe", publishedAt: at(-2 * DAY) });
});
beforeEach(() => t.clock.set(NOW.toISOString()));
afterAll(async () => {
  await t.close();
});

describe("news feed", () => {
  it("T-NEWS-08 merges announcements and articles newest first, and filters by type", async () => {
    const all = await feed({ city: w.sa.slug });
    const times = all.data.map((i) => i.publishedAt);
    expect(times).toEqual([...times].sort().reverse());
    expect(all.data.map(titleOf)).toEqual([
      "Aktivno obavještenje",
      "Demo vijest",
      "Vijest samo naslov",
      "Vijest uz dozvolu za preuzimanje",
      "Vijest sa sažetkom",
      "Opća vijest",
      "Nedavno završeno",
    ]);
    expect((await feed({ city: w.sa.slug, type: "official" })).data.every((i) => i.kind === "official")).toBe(true);
    expect((await feed({ city: w.sa.slug, type: "news" })).data.map(titleOf)).toEqual(["Demo vijest", "Vijest samo naslov", "Vijest uz dozvolu za preuzimanje", "Vijest sa sažetkom", "Opća vijest"]);
    expectProblem(await request(t.app).get(`${API}/news`).query({ city: "nepostojeci-grad" }), 404, "NOT_FOUND");
  });

  it("T-NEWS-09 excerpt only with display mode and recorded permission; demo items link nowhere; prohibited, inactive, hidden and future items never appear", async () => {
    // The database refuses an excerpt without permission and an active reuse-prohibited source without a grant.
    await expect(source({ name: "Sažetak bez dozvole", displayMode: "HEADLINE_EXCERPT", permissionStatus: "REQUESTED" })).rejects.toThrow(/news_sources_excerpt_ck/);
    await expect(source({ name: "Zabranjeno bez dozvole", reuseProhibited: true, permissionStatus: "DENIED" })).rejects.toThrow(/news_sources_prohibited_ck/);

    const byTitle = new Map((await feed({ city: w.sa.slug, type: "news" })).data.map((i) => [titleOf(i), i]));
    const art = (title: string) => {
      const it = byTitle.get(title);
      if (it?.kind !== "news") throw new Error(`missing ${title}`);
      return it.article;
    };
    expect(art("Demo vijest")).toMatchObject({ isDemo: true, url: null, excerpt: "Kratak sažetak vijesti." });
    expect(art("Vijest samo naslov")).toMatchObject({ excerpt: null, url: expect.stringMatching(/^https:\/\/example\.com\//) });
    expect(art("Vijest uz dozvolu za preuzimanje")).toMatchObject({ excerpt: null, isDemo: false });
    expect(art("Vijest sa sažetkom").excerpt).toBe("Kratak sažetak vijesti.");
    for (const absent of ["Vijest zabranjenog izvora", "Vijest isključenog izvora", "Skrivena vijest", "Buduća vijest", "Tuzlanska vijest"]) {
      expect(byTitle.has(absent), absent).toBe(false);
    }
    const sources = z.strictObject({ data: z.array(newsSourceSchema) }).parse((await request(t.app).get(`${API}/news/sources`)).body).data;
    expect(sources.find((s) => s.name === "Demo izvor")).toMatchObject({ isDemo: true, isActive: true, permissionStatus: "NOT_REQUIRED" });
  });

  it("T-NEWS-10 keyset cursor pages through equal timestamps without gaps or duplicates; a forged cursor is rejected", async () => {
    const src = await source({ name: "Izvor za stranice", displayMode: "HEADLINE_ONLY" });
    const same = at(-2 * DAY);
    for (let i = 0; i < 5; i += 1) await article(src.id, { title: `Ista minuta ${i}`, cityId: w.tz.id, publishedAt: same });
    for (let i = 0; i < 3; i += 1) await announcement({ institutionId: w.instTz.id, cityId: w.tz.id, title: `Isto vrijeme obavještenje ${i}`, publishedAt: same });
    const full = (await feed({ city: w.tz.slug, limit: 50 })).data.map(idOf);
    expect(full).toHaveLength(10); // the 8 above + "Tuzlanska vijest" + the city-less "Opća vijest"
    const paged: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = await feed({ city: w.tz.slug, limit: 2, ...(cursor ? { cursor } : {}) });
      paged.push(...page.data.map(idOf));
      cursor = page.meta.nextCursor;
      expect(page.meta.hasMore).toBe(cursor !== null);
      if (!cursor) break;
    }
    expect(paged).toEqual(full);
    expectProblem(await request(t.app).get(`${API}/news`).query({ city: w.tz.slug, cursor: Buffer.from("2026-11-27T12:00:00.000Z").toString("base64url") }), 400, "VALIDATION_FAILED");
    expectProblem(await request(t.app).get(`${API}/news`).query({ city: w.tz.slug, cursor: "%%%" }), 400, "VALIDATION_FAILED");
  });
});

describe("official announcements", () => {
  it("T-ANN-01 drafts, hidden items, inactive institutions and items ended over 14 days ago are not public", async () => {
    const official = (await feed({ city: w.sa.slug, type: "official" })).data.map(titleOf);
    expect(official).toEqual(["Aktivno obavještenje", "Nedavno završeno"]);
    const profile = listSchema.parse((await request(t.app).get(`${API}/institutions/${w.instA.slug}/announcements`)).body).data;
    expect(profile.map((a) => a.title)).toEqual(["Aktivno obavještenje", "Nedavno završeno"]);
    expectProblem(await request(t.app).get(`${API}/institutions/${w.instOff.slug}/announcements`), 404, "NOT_FOUND");
  });

  it("T-ANN-02 only staff of the institution create or edit; nobody else, the Super Admin included without a membership", async () => {
    const body = { type: "UTILITY_OUTAGE", title: "Prekid vode u ulici Titova", body: "Radovi na mreži od 9 do 14 sati." };
    expectProblem(await browser(t.app).post(`${API}/institutions/${w.instA.slug}/announcements`).send(body), 401, "UNAUTHENTICATED");
    expectProblem(await (await client(w.citizen)).post(`/institutions/${w.instA.slug}/announcements`, body), 403, "FORBIDDEN");
    expectProblem(await (await client(w.staffB)).post(`/institutions/${w.instA.slug}/announcements`, body), 403, "FORBIDDEN");
    expectProblem(await (await client(w.admin)).post(`/institutions/${w.instA.slug}/announcements`, body), 403, "FORBIDDEN");

    const a = await client(w.staffA);
    const created = await a.post(`/institutions/${w.instA.slug}/announcements`, body);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = announcementSchema.parse(created.body.data).id;
    // Another institution's member cannot edit it, and it cannot be reached through another institution's path.
    expectProblem(await (await client(w.staffB)).patch(`/institutions/${w.instA.slug}/announcements/${id}`, { title: "Preuzeto obavještenje" }), 403, "FORBIDDEN");
    const instBAnn = await announcement({ institutionId: w.instB.id, cityId: w.sa.id, title: "Obavještenje službe B", publishedAt: null });
    expectProblem(await a.patch(`/institutions/${w.instA.slug}/announcements/${instBAnn.id}`, { published: true }), 404, "NOT_FOUND");
    // Unknown keys are rejected (mass-assignment defence).
    expectProblem(await a.post(`/institutions/${w.instA.slug}/announcements`, { ...body, isDemo: true }), 400, "VALIDATION_FAILED");
  });

  it("T-ANN-03 drafts stay internal until published; publishing is audited; taking down hides it again", async () => {
    const a = await client(w.staffA);
    const created = await a.post(`/institutions/${w.instA.slug}/announcements`, {
      type: "PLANNED_WORKS",
      title: "  Orezivanje stabala u parku  ",
      body: "Planirano orezivanje suhih grana.",
      validFrom: at(DAY).toISOString(),
      validUntil: at(2 * DAY).toISOString(),
    });
    expect(created.status).toBe(201);
    const draft = announcementSchema.parse(created.body.data);
    expect(draft).toMatchObject({ title: "Orezivanje stabala u parku", publishedAt: null, isDemo: false });
    const publicTitles = async () => (await feed({ city: w.sa.slug, type: "official" })).data.map(titleOf);
    expect(await publicTitles()).not.toContain(draft.title);
    // The workspace list shows drafts of my institutions only.
    expect(listSchema.parse((await a.get("/workspace/announcements")).body).data.map((x) => x.id)).toContain(draft.id);
    expect(listSchema.parse((await (await client(w.staffB)).get("/workspace/announcements")).body).data.map((x) => x.id)).not.toContain(draft.id);

    t.clock.set(at(HOUR).toISOString());
    const published = await a.patch(`/institutions/${w.instA.slug}/announcements/${draft.id}`, { published: true });
    expect(published.status).toBe(200);
    expect(announcementSchema.parse(published.body.data).publishedAt).toBe(at(HOUR).toISOString());
    expect(await publicTitles()).toContain(draft.title);
    expect(await t.db.auditLog.count({ where: { action: "announcement.published", entityId: draft.id, actorId: w.staffA.id, institutionId: w.instA.id } })).toBe(1);

    expectProblem(await a.patch(`/institutions/${w.instA.slug}/announcements/${draft.id}`, { validUntil: at(-DAY).toISOString() }), 400, "VALIDATION_FAILED");

    const down = await a.patch(`/institutions/${w.instA.slug}/announcements/${draft.id}`, { published: false });
    expect(announcementSchema.parse(down.body.data).publishedAt).toBeNull();
    expect(await publicTitles()).not.toContain(draft.title);
  });
});
