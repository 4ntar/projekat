// Public reference data: cities, administrative units, institutions, categories and platform
// metadata (docs/API_DESIGN.md §5.4–5.5). Fixtures are created here; the test DB starts empty.
import { categorySchema, cityDetailSchema, citySummarySchema } from "@mojgrad/shared";
import request from "supertest";
import { z } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { truncateAllTables } from "./helpers/db-reset.ts";
import {
  createAdminUnit,
  createCategory,
  createCity,
  createInstitution,
  createReport,
  createUser,
} from "./helpers/fixtures.ts";
import { API, expectProblem } from "./helpers/http.ts";
import { createTestApp } from "./helpers/test-app.ts";

const t = createTestApp();
const media = (key: string, file: string) => `${t.config.MEDIA_PUBLIC_PATH}/${key}/${file}`;

const fixtures = {} as {
  centar: { id: string };
  lighting: { id: string };
};

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  const { db } = t;

  const tuzla = await createCity(db, { slug: "tuzla-test", name: "Tuzla", sortOrder: 2 });
  const sarajevo = await createCity(db, {
    slug: "sarajevo-test",
    name: "Sarajevo",
    sortOrder: 1,
    grammar: { nom: "Sarajevo", gen: "Sarajeva", acc: "Sarajevo", loc: "Sarajevu", gender: "n" },
    extraNames: { "sr-Cyrl": { nom: "Сарајево" } },
    coverImageKey: "cities/sarajevo/cover",
    coverAttribution: { author: "Ana Anić", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
  });
  await createCity(db, { slug: "ugaseni-grad", name: "Ugašeni grad", isActive: false, sortOrder: 0 });

  const centar = await createAdminUnit(db, { cityId: sarajevo.id, name: "Centar", slug: "centar", sortOrder: 1 });
  await createAdminUnit(db, { cityId: sarajevo.id, name: "Stari Grad", slug: "stari-grad", sortOrder: 0 });
  await createAdminUnit(db, { cityId: sarajevo.id, name: "Koševo", slug: "kosevo", type: "LOCAL_COMMUNITY", parentId: centar.id, sortOrder: 2 });
  await createAdminUnit(db, { cityId: sarajevo.id, name: "Bivša općina", slug: "bivsa", isActive: false });
  await createAdminUnit(db, { cityId: tuzla.id, name: "Tuzla", slug: "tuzla" });

  await createInstitution(db, { cityId: sarajevo.id, slug: "vodovod-test", name: "KJKP Vodovod i kanalizacija", logoKey: "institutions/vodovod/logo" });
  await createInstitution(db, { cityId: sarajevo.id, slug: "gradska-uprava-test", name: "Gradska uprava" });
  await createInstitution(db, { cityId: sarajevo.id, slug: "ugasena-test", name: "Ugašena služba", isActive: false });

  const potholes = await createCategory(db, { slug: "rupe-test", name: "Rupe na cesti", sortOrder: 2 });
  const lighting = await createCategory(db, { slug: "rasvjeta-test", name: "Javna rasvjeta", group: "LIGHTING", iconKey: "lamp", sortOrder: 1 });
  await createCategory(db, { slug: "stara-test", name: "Stara kategorija", isActive: false, sortOrder: 0 });

  // Active = non-terminal status and visible content (ARCHITECTURE §10.3).
  const author = await createUser(db);
  const report = { cityId: sarajevo.id, categoryId: potholes.id, authorId: author.id };
  await createReport(db, report);
  await createReport(db, { ...report, status: "IN_PROGRESS" });
  await createReport(db, { ...report, status: "RESOLVED" });
  await createReport(db, { ...report, contentState: "HIDDEN" });

  Object.assign(fixtures, { centar, lighting });
});
afterAll(() => t.close());

describe("GET /cities", () => {
  it("lists active cities in display order with their active report counts", async () => {
    const res = await request(t.app).get(`${API}/cities`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=300");
    const cities = z.array(citySummarySchema).parse(res.body.data);
    expect(cities.map((c) => [c.slug, c.activeReports])).toEqual([
      ["sarajevo-test", 2],
      ["tuzla-test", 0],
    ]);
    expect(cities[0]).toEqual({
      slug: "sarajevo-test",
      code: expect.any(String),
      kind: "CITY",
      name: "Sarajevo",
      localizedNames: { bs: { nom: "Sarajevo", gen: "Sarajeva", acc: "Sarajevo", loc: "Sarajevu", gender: "n" }, "sr-Cyrl": { nom: "Сарајево" } },
      description: "Sarajevo je grad za testiranje.",
      center: { lat: 44.54, lng: 18.67 },
      defaultZoom: 13,
      bbox: { minLat: 44.49, minLng: 18.6, maxLat: 44.59, maxLng: 18.74 },
      coverImage: {
        url: media("cities/sarajevo/cover", "1600.webp"),
        srcSet: `${media("cities/sarajevo/cover", "800.webp")} 800w, ${media("cities/sarajevo/cover", "1600.webp")} 1600w`,
      },
      coverAttribution: { author: "Ana Anić", license: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/" },
      activeReports: 2,
    });
    expect(cities[1]).toMatchObject({ coverImage: null, coverAttribution: null });
  });
});

describe("GET /cities/{citySlug}", () => {
  it("returns the city with its active administrative units and institutions", async () => {
    const res = await request(t.app).get(`${API}/cities/sarajevo-test`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=60, stale-while-revalidate=300");
    const city = cityDetailSchema.parse(res.body.data);
    expect(city).toMatchObject({ slug: "sarajevo-test", name: "Sarajevo", activeReports: 2 });
    expect(city.units.map((u) => [u.slug, u.type, u.parentId])).toEqual([
      ["stari-grad", "MUNICIPALITY", null],
      ["centar", "MUNICIPALITY", null],
      ["kosevo", "LOCAL_COMMUNITY", fixtures.centar.id],
    ]);
    expect(city.institutions).toEqual([
      { slug: "gradska-uprava-test", name: "Gradska uprava", type: "CITY_ADMINISTRATION", verification: "SIMULATED", logoUrl: null },
      {
        slug: "vodovod-test",
        name: "KJKP Vodovod i kanalizacija",
        type: "CITY_ADMINISTRATION",
        verification: "SIMULATED",
        logoUrl: media("institutions/vodovod/logo", "256.webp"),
      },
    ]);
  });

  it("answers 404 for unknown and inactive cities", async () => {
    for (const slug of ["atlantida", "ugaseni-grad"]) {
      const res = await request(t.app).get(`${API}/cities/${slug}`);
      expectProblem(res, 404, "NOT_FOUND");
      expect(res.body.detail).toBe("Grad nije pronađen.");
    }
  });
});

describe("GET /categories", () => {
  it("lists active categories in sort order", async () => {
    const res = await request(t.app).get(`${API}/categories`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=3600");
    const categories = z.array(categorySchema).parse(res.body.data);
    expect(categories.map((c) => c.slug)).toEqual(["rasvjeta-test", "rupe-test"]);
    expect(categories[0]).toEqual({
      id: fixtures.lighting.id,
      slug: "rasvjeta-test",
      group: "LIGHTING",
      name: "Javna rasvjeta",
      description: "Oštećenja kolovoza i trotoara.",
      examples: "Rupe, ulegnuća, oštećeni rubnjaci",
      iconKey: "lamp",
      defaultSeverity: "MEDIUM",
      safetyHint: null,
    });
  });
});

describe("GET /meta", () => {
  it("reports the API version and feature flags", async () => {
    const res = await request(t.app).get(`${API}/meta`);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
    expect(res.body).toEqual({ data: { apiVersion: "1", demoMode: false, mailEnabled: true, googleSignIn: false, airQuality: false } });
  });

  it("follows the mail driver and demo-mode configuration", async () => {
    const other = createTestApp({ MAIL_DRIVER: "none", DEMO_MODE: "true" });
    try {
      const res = await request(other.app).get(`${API}/meta`);
      expect(res.body).toEqual({ data: { apiVersion: "1", demoMode: true, mailEnabled: false, googleSignIn: false, airQuality: false } });
    } finally {
      await other.close();
    }
  });
});
