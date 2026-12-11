// Phase 14.3: the city notice board (ARCHITECTURE §10.5, API_DESIGN §5.12). It reads the same announcements
// as /news and groups them by validity; the boundaries themselves are T-BOARD-01 (packages/shared).
import { BOARD_ARCHIVE_DAYS, boardGroup, boardSchema, type Announcement, type Board, type BoardGroup } from "@mojgrad/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createInstitution, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, expectProblem } from "./helpers/http.ts";
import { createCityAt, SARAJEVO, TUZLA } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp();
// 13:00 in Sarajevo.
const NOW = new Date("2026-11-29T12:00:00.000Z");
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const responseSchema = z.strictObject({ data: boardSchema });

type Ref = { id: string; slug: string };
const w = {} as { sa: Ref; tz: Ref; empty: Ref; gradska: Ref; komunalna: Ref; ugasena: Ref; tuzla: Ref; admin: TestUser };

type Fixture = {
  title: string;
  institutionId?: string;
  cityId?: string;
  type?: Announcement["type"];
  publishedAt?: Date | null;
  validFrom?: Date | null;
  validUntil?: Date | null;
  contentState?: "VISIBLE" | "HIDDEN";
  isDemo?: boolean;
};
async function announcement(f: Fixture) {
  return t.db.officialAnnouncement.create({
    data: {
      authorId: w.admin.id,
      institutionId: f.institutionId ?? w.gradska.id,
      cityId: f.cityId ?? w.sa.id,
      type: f.type ?? "GENERAL",
      title: f.title,
      body: "Tekst službenog obavještenja za građane.",
      publishedAt: f.publishedAt === undefined ? at(-2 * DAY) : f.publishedAt,
      validFrom: f.validFrom ?? null,
      validUntil: f.validUntil ?? null,
      contentState: f.contentState ?? "VISIBLE",
      isDemo: f.isDemo ?? false,
    },
    select: { id: true },
  });
}

async function board(citySlug: string, query: Record<string, string> = {}): Promise<Board> {
  const res = await request(t.app).get(`${API}/cities/${citySlug}/board`).query(query);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return responseSchema.parse(res.body).data;
}
const titles = (list: Announcement[]) => list.map((a) => a.title);

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  w.sa = await createCityAt(t.db, { name: "Sarajevo", code: "SA", ...SARAJEVO });
  w.tz = await createCityAt(t.db, { name: "Tuzla", code: "TZ", ...TUZLA });
  w.empty = await createCityAt(t.db, { name: "Prazan grad", code: "PG", ...TUZLA });
  w.gradska = await createInstitution(t.db, { cityId: w.sa.id, name: "Gradska uprava", slug: "gradska-uprava" });
  w.komunalna = await createInstitution(t.db, { cityId: w.sa.id, name: "Čistoća", slug: "cistoca" });
  w.ugasena = await createInstitution(t.db, { cityId: w.sa.id, name: "Ugašena služba", slug: "ugasena-sluzba", isActive: false });
  w.tuzla = await createInstitution(t.db, { cityId: w.tz.id, name: "Grad Tuzla", slug: "grad-tuzla" });
  await t.db.institution.update({ where: { id: w.gradska.id }, data: { verification: "VERIFIED" } });
  w.admin = await createUser(t.db, { role: "SUPER_ADMIN", displayName: "Admin" });

  // Boundaries around NOW and the order inside each group.
  await announcement({ title: "Počelo upravo sada", type: "ROAD_CLOSURE", validFrom: NOW, validUntil: at(DAY), publishedAt: at(-3 * HOUR) });
  await announcement({ title: "Završava upravo sada", type: "UTILITY_OUTAGE", validFrom: at(-DAY), validUntil: NOW, publishedAt: at(-2 * HOUR), institutionId: w.komunalna.id });
  await announcement({ title: "Samo kraj, kasnije", type: "PLANNED_WORKS", validUntil: at(2 * DAY), publishedAt: at(-1 * HOUR), isDemo: true });
  await announcement({ title: "Počinje za minut", type: "ROAD_CLOSURE", validFrom: at(MINUTE), validUntil: at(DAY), institutionId: w.komunalna.id });
  await announcement({ title: "Počinje za pet dana", type: "COMMUNITY_EVENT", validFrom: at(5 * DAY), validUntil: at(5 * DAY + 4 * HOUR) });
  await announcement({ title: "Samo početak, sutra", type: "PLANNED_WORKS", validFrom: at(DAY) });
  await announcement({ title: "Bez datuma, starije", publishedAt: at(-10 * DAY) });
  await announcement({ title: "Bez datuma, novije", publishedAt: at(-1 * DAY), institutionId: w.komunalna.id });
  await announcement({ title: "Završilo prije minut", type: "ROAD_CLOSURE", validFrom: at(-DAY), validUntil: at(-MINUTE) });
  await announcement({ title: "Završilo prije 29 dana", validUntil: at(-29 * DAY), publishedAt: at(-40 * DAY) });
  await announcement({ title: "Završilo prije 31 dan", validUntil: at(-31 * DAY), publishedAt: at(-40 * DAY) });

  // Never on the board.
  await announcement({ title: "Nacrt", publishedAt: null, validFrom: at(-HOUR), validUntil: at(DAY) });
  await announcement({ title: "Zakazana objava", publishedAt: at(HOUR), validFrom: at(-HOUR), validUntil: at(DAY) });
  await announcement({ title: "Povučeno", contentState: "HIDDEN", validFrom: at(-HOUR), validUntil: at(DAY) });
  await announcement({ title: "Ugašena služba", institutionId: w.ugasena.id, validFrom: at(-HOUR), validUntil: at(DAY) });
  await announcement({ title: "Tuzlansko obavještenje", institutionId: w.tuzla.id, cityId: w.tz.id, validFrom: at(-HOUR), validUntil: at(DAY) });

  // More ended announcements than the archive shows.
  for (let i = 1; i <= 21; i++) await announcement({ title: `Tuzla završeno ${i}`, institutionId: w.tuzla.id, cityId: w.tz.id, validUntil: at(-i * HOUR) });
});
beforeEach(() => t.clock.set(NOW.toISOString()));
afterAll(async () => {
  await t.close();
});

describe("city notice board", () => {
  it("T-BOARD-02 groups by validity exactly as boardGroup() does, each group in its own order", async () => {
    const b = await board(w.sa.slug);
    expect(b.now).toBe(NOW.toISOString());
    expect(b.archiveDays).toBe(BOARD_ARCHIVE_DAYS);
    expect(titles(b.groups.active)).toEqual(["Samo kraj, kasnije", "Završava upravo sada", "Počelo upravo sada"]);
    expect(titles(b.groups.upcoming)).toEqual(["Počinje za minut", "Samo početak, sutra", "Počinje za pet dana"]);
    expect(titles(b.groups.undated)).toEqual(["Bez datuma, novije", "Bez datuma, starije"]);
    expect(titles(b.groups.archive)).toEqual(["Završilo prije minut", "Završilo prije 29 dana"]);
    for (const [group, list] of Object.entries(b.groups) as [BoardGroup, Announcement[]][]) {
      for (const a of list) expect(boardGroup(a, NOW.getTime()), a.title).toBe(group);
    }

    // A minute later the edges move: the one that ended "now" is archived, the one starting in a minute is in force.
    t.clock.advance(MINUTE);
    const later = await board(w.sa.slug);
    expect(titles(later.groups.active)).toContain("Počinje za minut");
    expect(titles(later.groups.archive)).toContain("Završava upravo sada");

    // The archive keeps BOARD_ARCHIVE_DAYS and at most 20, most recently ended first.
    const tz = await board(w.tz.slug);
    expect(titles(tz.groups.archive)).toEqual(Array.from({ length: 20 }, (_, i) => `Tuzla završeno ${i + 1}`));
  });

  it("T-BOARD-03 drafts, scheduled, withdrawn items, inactive institutions and other cities never appear", async () => {
    const b = await board(w.sa.slug);
    const all = Object.values(b.groups).flat();
    for (const hidden of ["Nacrt", "Zakazana objava", "Povučeno", "Ugašena služba", "Tuzlansko obavještenje", "Završilo prije 31 dan"]) {
      expect(titles(all), hidden).not.toContain(hidden);
    }
    expect(all.every((a) => a.city.slug === w.sa.slug)).toBe(true);
    // The filter lists the institutions with something on this board, sorted the Bosnian way (Č before G).
    expect(b.institutions).toEqual([
      { slug: "cistoca", name: "Čistoća" },
      { slug: "gradska-uprava", name: "Gradska uprava" },
    ]);

    const empty = await board(w.empty.slug);
    expect(empty.groups).toEqual({ active: [], upcoming: [], undated: [], archive: [] });
    expect(empty.institutions).toEqual([]);
    expectProblem(await request(t.app).get(`${API}/cities/nepostojeci-grad/board`), 404, "NOT_FOUND");
  });

  it("T-BOARD-04 filters by type and by institution; the institution list ignores the filters", async () => {
    const roads = await board(w.sa.slug, { type: "ROAD_CLOSURE" });
    expect(titles(roads.groups.active)).toEqual(["Počelo upravo sada"]);
    expect(titles(roads.groups.upcoming)).toEqual(["Počinje za minut"]);
    expect(titles(roads.groups.archive)).toEqual(["Završilo prije minut"]);
    expect(roads.groups.undated).toEqual([]);
    expect(roads.institutions).toHaveLength(2);

    const cistoca = await board(w.sa.slug, { institution: "cistoca" });
    expect(Object.values(cistoca.groups).flat().every((a) => a.institution.slug === "cistoca")).toBe(true);
    expect(titles(cistoca.groups.active)).toEqual(["Završava upravo sada"]);

    const both = await board(w.sa.slug, { institution: "cistoca", type: "ROAD_CLOSURE" });
    expect(titles(Object.values(both.groups).flat())).toEqual(["Počinje za minut"]);

    // Another city's institution, or one that does not exist: nothing, not an error.
    const foreign = await board(w.sa.slug, { institution: "grad-tuzla" });
    expect(Object.values(foreign.groups).flat()).toEqual([]);
    expectProblem(await request(t.app).get(`${API}/cities/${w.sa.slug}/board`).query({ type: "POTRES" }), 400, "VALIDATION_FAILED");
    expectProblem(await request(t.app).get(`${API}/cities/${w.sa.slug}/board`).query({ grad: "x" }), 400, "VALIDATION_FAILED");
  });

  it("T-BOARD-05 carries what the labels need (Demo, Simulacija, type) and caches briefly", async () => {
    const res = await request(t.app).get(`${API}/cities/${w.sa.slug}/board`);
    expect(res.headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=60");
    const b = responseSchema.parse(res.body).data;
    const byTitle = new Map(Object.values(b.groups).flat().map((a) => [a.title, a]));
    expect(byTitle.get("Samo kraj, kasnije")).toMatchObject({ isDemo: true, type: "PLANNED_WORKS", institution: { slug: "gradska-uprava", verification: "VERIFIED" } });
    expect(byTitle.get("Završava upravo sada")).toMatchObject({ isDemo: false, type: "UTILITY_OUTAGE", institution: { slug: "cistoca", verification: "SIMULATED" } });
  });
});
