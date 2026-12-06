// Phase 12.2 problem heat map (TESTING.md T-HEAT-03..06): reports per grid cell of about 300 m,
// checked against direct DB counts, with the map's filters, the period, the cell cap and validation.
import { DENSITY_CELL_CAP, densityGrid, densitySchema, normalizeForSearch, type AnalyticsDensity } from "@mojgrad/shared";
import request from "supertest";
import { z } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DAY_MS } from "../src/core/time/clock.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, expectProblem } from "./helpers/http.ts";
import { createCategoryIn, createCityAt, createUnitAt, insertReport, SARAJEVO, TUZLA } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp();
const NOW = Date.parse("2026-11-29T12:00:00.000Z"); // the test app's fixed clock
const response = z.strictObject({ data: densitySchema });

// The grid of a city centred where SARAJEVO is (createCityAt stores that centre).
const { latStep, lngStep } = densityGrid(SARAJEVO.center.lat);
const ROW = Math.floor(SARAJEVO.center.lat / latStep);
const COL = Math.floor(SARAJEVO.center.lng / lngStep);
/** A point inside cell (row, col), away from its edges: `shift` in [-0.3, 0.3] of a cell. */
const inCell = (row: number, col: number, shift = 0) => ({ lat: (row + 0.5 + shift) * latStep, lng: (col + 0.5 - shift) * lngStep });

const w = {} as {
  city: { id: string; slug: string };
  other: { id: string; slug: string };
  centar: { id: string; name: string };
  stariGrad: { id: string; name: string };
  potholes: { id: string; slug: string; name: string; group: string };
  lighting: { id: string; slug: string; name: string; group: string };
  author: TestUser;
};

async function density(query: Record<string, string> = {}, slug = w.city.slug): Promise<AnalyticsDensity> {
  const res = await request(t.app).get(`${API}/analytics/cities/${slug}/density`).query(query);
  expect(res.status).toBe(200);
  return response.parse(res.body).data;
}

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const db = t.db;
  w.city = await createCityAt(db, { name: "Toplograd", ...SARAJEVO });
  w.other = await createCityAt(db, { name: "Drugigrad", ...TUZLA });
  w.centar = await createUnitAt(db, { cityId: w.city.id, name: "Centar", ...SARAJEVO.center });
  w.stariGrad = await createUnitAt(db, { cityId: w.city.id, name: "Stari Grad", ...SARAJEVO.center });
  w.potholes = await createCategoryIn(db, { name: "Udarne rupe", group: "ROADS_TRAFFIC" });
  w.lighting = await createCategoryIn(db, { name: "Javna rasvjeta", group: "LIGHTING" });
  w.author = await createUser(db);

  const base = { cityId: w.city.id, authorId: w.author.id };
  const pothole = { ...base, categoryId: w.potholes.id };
  const light = { ...base, categoryId: w.lighting.id };
  // Cell A (ROW, COL): three counted reports, two of them potholes in Centar on Ferhadija.
  const original = await insertReport(db, { ...pothole, ...inCell(ROW, COL, -0.2), adminUnitId: w.centar.id, addressText: "Ferhadija" });
  await insertReport(db, { ...pothole, ...inCell(ROW, COL, 0.1), adminUnitId: w.centar.id, addressText: " Ferhadija " });
  await insertReport(db, { ...light, ...inCell(ROW, COL, 0.25), status: "VERIFIED", adminUnitId: w.stariGrad.id, addressText: "Zelenih beretki" });
  // …and three that never count, not even for the address: moderated, deleted, a duplicate.
  const hidden = { ...pothole, ...inCell(ROW, COL), addressText: "Skrivena ulica" };
  await insertReport(db, { ...hidden, contentState: "HIDDEN", hiddenReason: "Spam" });
  const deleted = await insertReport(db, hidden);
  await db.report.update({ where: { id: deleted.id }, data: { contentState: "DELETED", deletedAt: new Date(NOW) } });
  const duplicate = await insertReport(db, hidden);
  await db.report.update({ where: { id: duplicate.id }, data: { status: "DUPLICATE", duplicateOfId: original.id } });
  // Cell C (ROW + 2, COL - 1): two resolved lighting reports in Stari Grad, one with a blank address.
  await insertReport(db, { ...light, ...inCell(ROW + 2, COL - 1, -0.1), status: "RESOLVED", adminUnitId: w.stariGrad.id, addressText: "  " });
  await insertReport(db, { ...light, ...inCell(ROW + 2, COL - 1, 0.2), status: "RESOLVED", adminUnitId: w.stariGrad.id, addressText: "Obala Kulina bana" });
  // Cell B (ROW, COL + 1): one old lighting report without an administrative unit.
  await insertReport(db, { ...light, ...inCell(ROW, COL + 1), createdAt: new Date(NOW - 60 * DAY_MS) });
  // Another city's report at cell A's coordinates.
  await insertReport(db, { cityId: w.other.id, authorId: w.author.id, categoryId: w.potholes.id, ...inCell(ROW, COL) });
});

afterAll(() => t.close());

describe("GET /analytics/cities/:citySlug/density", () => {
  it("T-HEAT-03 counts visible non-duplicate reports per cell, equal to a direct DB count", async () => {
    const d = await density({ range: "all" });
    expect(d).toMatchObject({ period: { from: null, to: null, preset: "all" }, cellMeters: 300, total: 6, cellCount: 3, truncated: false });
    expect(d.cells.map((c) => [c.id, c.count])).toEqual([
      [`${ROW}:${COL}`, 3],
      [`${ROW + 2}:${COL - 1}`, 2],
      [`${ROW}:${COL + 1}`, 1],
    ]);
    // Every count is what the database holds inside the cell's bounds under the same rules.
    for (const c of d.cells) {
      const direct = await t.db.report.count({
        where: {
          cityId: w.city.id,
          contentState: "VISIBLE",
          deletedAt: null,
          status: { not: "DUPLICATE" },
          latitude: { gte: c.south, lt: c.north },
          longitude: { gte: c.west, lt: c.east },
        },
      });
      expect(c.count).toBe(direct);
    }
    expect(d.cells.reduce((s, c) => s + c.count, 0)).toBe(d.total);
    // About 300 m on each side.
    const [a, c, b] = d.cells;
    expect((a!.north - a!.south) * 111_320).toBeCloseTo(300, 0);
    expect((a!.east - a!.west) * 111_320 * Math.cos((SARAJEVO.center.lat * Math.PI) / 180)).toBeCloseTo(300, 0);
    // Main category with its count, the unit most of the cell's reports belong to and the address
    // given most often (trimmed; blank, hidden, deleted and duplicate reports never decide it).
    expect(a!.topCategory).toEqual({ category: { id: w.potholes.id, slug: w.potholes.slug, name: "Udarne rupe", iconKey: "pothole", group: "ROADS_TRAFFIC" }, count: 2 });
    expect(a!.unit).toEqual({ id: w.centar.id, name: "Centar" });
    expect(a!.address).toBe("Ferhadija");
    expect(c!.address).toBe("Obala Kulina bana");
    expect(b!.topCategory.category.id).toBe(w.lighting.id);
    expect(b!.unit).toBeNull();
    expect(b!.address).toBeNull();
  });

  it("T-HEAT-04 applies the map's status and category filters and the period", async () => {
    const resolved = await density({ range: "all", status: "RESOLVED" });
    expect(resolved).toMatchObject({ total: 2, cellCount: 1 });
    expect(resolved.cells[0]).toMatchObject({ id: `${ROW + 2}:${COL - 1}`, count: 2 });

    const open = await density({ range: "all", status: "SUBMITTED,VERIFIED" });
    expect(open.cells.map((c) => [c.id, c.count])).toEqual([
      [`${ROW}:${COL}`, 3],
      [`${ROW}:${COL + 1}`, 1],
    ]);

    // Ties keep a stable order (row, then column).
    const lighting = await density({ range: "all", category: w.lighting.slug });
    expect(lighting.cells.map((c) => [c.id, c.count])).toEqual([
      [`${ROW + 2}:${COL - 1}`, 2],
      [`${ROW}:${COL}`, 1],
      [`${ROW}:${COL + 1}`, 1],
    ]);
    expect(lighting.cells[1]!.topCategory.count).toBe(1);
    expect((await density({ range: "all", category: w.lighting.id })).total).toBe(4);
    expect(await density({ range: "all", category: "nepostojeca-kategorija" })).toMatchObject({ total: 0, cellCount: 0, truncated: false, cells: [] });

    // The analytics default is the last 30 days: the 60-day-old report drops out.
    const recent = await density();
    expect(recent).toMatchObject({ total: 5, cellCount: 2, period: { preset: "30d" } });
    expect(recent.period.from).toEqual(expect.any(String));
    expect(recent.cells.map((c) => c.id)).not.toContain(`${ROW}:${COL + 1}`);
    const custom = await density({ range: "custom", from: "2026-09-25", to: "2026-10-05" });
    expect(custom).toMatchObject({ total: 1, cellCount: 1, period: { preset: "custom" } });
    expect(custom.cells[0]!.id).toBe(`${ROW}:${COL + 1}`);
  });

  it("T-HEAT-05 returns at most 2000 cells, busiest first, and says when more exist", async () => {
    const city = await createCityAt(t.db, { name: "Gustograd", ...SARAJEVO });
    const cells = Array.from({ length: DENSITY_CELL_CAP + 1 }, (_, i) => inCell(ROW + Math.floor(i / 50), COL + (i % 50)));
    await t.db.report.createMany({
      data: [...cells, cells[0]!].map((p, i) => ({
        cityId: city.id,
        categoryId: w.potholes.id,
        authorId: w.author.id,
        title: `Masovna prijava ${i}`,
        description: "Generisana prijava za test ograničenja broja polja na toplotnoj mapi.",
        searchText: normalizeForSearch(`masovna prijava ${i}`),
        latitude: p.lat,
        longitude: p.lng,
        createdAt: new Date(NOW - DAY_MS),
      })),
    });
    const d = await density({ range: "all" }, city.slug);
    expect(d.cells).toHaveLength(DENSITY_CELL_CAP);
    expect(d).toMatchObject({ truncated: true, cellCount: DENSITY_CELL_CAP + 1, total: DENSITY_CELL_CAP + 2 });
    expect(d.cells[0]).toMatchObject({ id: `${ROW}:${COL}`, count: 2 });
  });

  it("T-HEAT-06 validates the query, 404s for unknown cities and is cacheable", async () => {
    const get = (query: Record<string, string>, slug = w.city.slug) => request(t.app).get(`${API}/analytics/cities/${slug}/density`).query(query);
    expectProblem(await get({}, "nema-ga"), 404, "NOT_FOUND");
    expectProblem(await get({ range: "zauvijek" }), 400, "VALIDATION_FAILED");
    expectProblem(await get({ range: "custom" }), 400, "VALIDATION_FAILED");
    expectProblem(await get({ range: "custom", from: "2026-11-10", to: "2026-11-01" }), 400, "VALIDATION_FAILED");
    expectProblem(await get({ status: "SKORO_RIJESENO" }), 400, "VALIDATION_FAILED");
    expectProblem(await get({ bbox: "18.3,43.8,18.4,43.9" }), 400, "VALIDATION_FAILED");
    const ok = await get({ range: "all" });
    expect(ok.headers["cache-control"]).toBe("public, max-age=120, stale-while-revalidate=600");
  });
});
