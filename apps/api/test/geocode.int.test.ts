// Geocoding (docs/API_DESIGN.md §5.15, docs/ARCHITECTURE.md §11.2, TESTING.md T-GEO-01..03). The real
// Nominatim is never called: the adapter runs against an in-process fake `fetch`.
import { geocodeResultSchema, reverseGeocodeSchema } from "@mojgrad/shared";
import request from "supertest";
import { z } from "zod";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DAY_MS } from "../src/core/time/clock.ts";
import { createNominatimGeocoder, OSM_ATTRIBUTION, type Geocoder } from "../src/modules/geocoding/geocoder.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { API, browser, expectProblem } from "./helpers/http.ts";
import { createCityAt, createUnitAt, offset, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const t = createTestApp({ TRUST_PROXY: "1" }); // GEOCODER_PROVIDER=none in tests
const apps: { close(): Promise<void> }[] = [];

let city: { id: string; slug: string };
let centar: { id: string; name: string };

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  city = await createCityAt(t.db, { name: "Sarajevo", ...SARAJEVO });
  centar = await createUnitAt(t.db, { cityId: city.id, name: "Centar", ...offset(SARAJEVO.center, 300, 0) });
  await createUnitAt(t.db, { cityId: city.id, name: "Ilidža", ...offset(SARAJEVO.center, -2000, -9000) });
  await createUnitAt(t.db, { cityId: city.id, name: "Ugašena zajednica", ...offset(SARAJEVO.center, 50, 0), isActive: false });
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await Promise.all(apps.map((a) => a.close()));
  await t.close();
});

type FakeHandler = (url: URL, init: RequestInit | undefined) => Response | Promise<Response>;

function fakeFetch(handler: FakeHandler) {
  const calls: { url: URL; headers: Headers }[] = [];
  const fn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    calls.push({ url, headers: new Headers(init?.headers) });
    return handler(url, init);
  }) as typeof fetch;
  return { fn, calls };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** An app whose geocoder is the real Nominatim adapter talking to a fake fetch. */
function appWithNominatim(handler: FakeHandler, options: { intervalMs?: number; maxWaitMs?: number; timeoutMs?: number } = {}) {
  const fake = fakeFetch(handler);
  const geocoder: Geocoder = createNominatimGeocoder({
    baseUrl: "https://nominatim.test.invalid",
    userAgent: t.config.GEOCODER_USER_AGENT,
    db: t.db,
    clock: t.clock,
    logger: t.logger,
    fetch: fake.fn,
    intervalMs: options.intervalMs ?? 0,
    maxWaitMs: options.maxWaitMs ?? 3000,
    timeoutMs: options.timeoutMs ?? 5000,
  });
  const app = createTestApp({ TRUST_PROXY: "1" }, { geocoder });
  apps.push(app);
  return { ...app, fake };
}

const TITOVA = {
  lat: "43.8590",
  lon: "18.4190",
  display_name: "12, Titova, Centar, Sarajevo, Kanton Sarajevo, Bosna i Hercegovina",
  address: { house_number: "12", road: "<b>Titova</b>", suburb: "Centar", city: "Sarajevo", country: "Bosna i Hercegovina" },
};
const TUZLA_TITOVA = { lat: "44.5384", lon: "18.6671", display_name: "Titova, Tuzla", address: { road: "Titova", city: "Tuzla" } };

describe("GET /geocode/reverse without a provider", () => {
  it("returns no address but still suggests the nearest active administrative unit", async () => {
    const at = offset(SARAJEVO.center, 100, 50);
    const res = await request(t.app).get(`${API}/geocode/reverse`).query({ lat: at.lat, lng: at.lng, city: city.slug });
    expect(res.status).toBe(200);
    expect(reverseGeocodeSchema.parse(res.body.data)).toEqual({ addressText: null, adminUnit: { id: centar.id, name: "Centar" }, attribution: null });
  });

  it("suggests no unit when every unit centre is farther than 1.5 km", async () => {
    const at = offset(SARAJEVO.center, 3000, 6000);
    const res = await request(t.app).get(`${API}/geocode/reverse`).query({ lat: at.lat, lng: at.lng, city: city.slug });
    expect(res.status).toBe(200);
    expect(res.body.data.adminUnit).toBeNull();
  });

  it("refuses points outside the city and unknown cities", async () => {
    expectProblem(await request(t.app).get(`${API}/geocode/reverse`).query({ lat: 44.54, lng: 18.67, city: city.slug }), 422, "LOCATION_OUT_OF_COVERAGE");
    expectProblem(await request(t.app).get(`${API}/geocode/reverse`).query({ lat: 43.86, lng: 18.41, city: "nema-grada" }), 404, "NOT_FOUND");
    expectProblem(await request(t.app).get(`${API}/geocode/reverse`).query({ lat: 91, lng: 18.41, city: city.slug }), 400, "VALIDATION_FAILED");
  });
});

describe("GET /geocode/search without a provider", () => {
  it("answers 503 GEOCODER_UNAVAILABLE", async () => {
    const res = await request(t.app).get(`${API}/geocode/search`).query({ q: "Titova", city: city.slug });
    expectProblem(res, 503, "GEOCODER_UNAVAILABLE");
  });

  it("validates the query (at least 3 characters)", async () => {
    const res = await request(t.app).get(`${API}/geocode/search`).query({ q: "Ti", city: city.slug });
    expectProblem(res, 400, "VALIDATION_FAILED");
    expect(res.body.errors[0]).toMatchObject({ path: "query.q", message: "Unesi najmanje 3 znaka." });
  });

  it("is rate limited per client (20 per minute)", async () => {
    const client = browser(t.app);
    for (let i = 0; i < 20; i += 1) {
      const ok = await client.get(`${API}/geocode/reverse`).query({ lat: SARAJEVO.center.lat, lng: SARAJEVO.center.lng, city: city.slug });
      expect(ok.status).toBe(200);
    }
    const limited = await client.get(`${API}/geocode/reverse`).query({ lat: SARAJEVO.center.lat, lng: SARAJEVO.center.lng, city: city.slug });
    expectProblem(limited, 429, "RATE_LIMITED");
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  });
});

describe("Nominatim adapter (fake fetch)", () => {
  it("searches inside the city bbox with the policy-required parameters and caches the answer", async () => {
    const app = appWithNominatim(() => json([TITOVA, TUZLA_TITOVA]));
    const res = await request(app.app).get(`${API}/geocode/search`).query({ q: "Titova 12", city: city.slug });
    expect(res.status).toBe(200);
    expect(z.array(geocodeResultSchema).parse(res.body.data)).toEqual([
      { label: "Titova 12, Centar, Sarajevo", lat: 43.859, lng: 18.419, attribution: OSM_ATTRIBUTION },
    ]);

    expect(app.fake.calls).toHaveLength(1);
    const { url, headers } = app.fake.calls[0]!;
    expect(url.origin + url.pathname).toBe("https://nominatim.test.invalid/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "Titova 12",
      addressdetails: "1",
      limit: "5",
      countrycodes: "ba",
      viewbox: `${SARAJEVO.bbox.minLng},${SARAJEVO.bbox.maxLat},${SARAJEVO.bbox.maxLng},${SARAJEVO.bbox.minLat}`,
      bounded: "1",
      format: "jsonv2",
      "accept-language": "bs",
    });
    expect(headers.get("user-agent")).toBe(app.config.GEOCODER_USER_AGENT);

    // Same query with other case and diacritics: answered from the persistent cache.
    const again = await request(app.app).get(`${API}/geocode/search`).query({ q: "  TITOVA 12 ", city: city.slug });
    expect(again.body.data).toEqual(res.body.data);
    expect(app.fake.calls).toHaveLength(1);

    const cached = await app.db.geocodeCache.findMany({ where: { op: "search" } });
    expect(cached).toHaveLength(1);
    expect(cached[0]).toMatchObject({ provider: "nominatim", attribution: OSM_ATTRIBUTION });
    expect(cached[0]!.expiresAt.getTime()).toBe(Date.parse(START) + 30 * DAY_MS);
  });

  it("reverse geocodes a point into short address text, cached by 4-decimal coordinates", async () => {
    const app = appWithNominatim((url) => {
      expect(url.pathname).toBe("/reverse");
      return json({
        lat: url.searchParams.get("lat"),
        lon: url.searchParams.get("lon"),
        display_name: "5, Ferhadija, Baščaršija, Stari Grad, Sarajevo",
        address: { house_number: "5", road: "Ferhadija", neighbourhood: "Baščaršija", suburb: "Stari Grad", city: "Sarajevo" },
      });
    });
    const res = await request(app.app).get(`${API}/geocode/reverse`).query({ lat: 43.85912, lng: 18.43101, city: city.slug });
    expect(res.status).toBe(200);
    // ~1.45 km from the Centar unit centre, so the unit is suggested alongside the address.
    expect(res.body.data).toEqual({ addressText: "Ferhadija 5, Baščaršija", adminUnit: { id: centar.id, name: "Centar" }, attribution: OSM_ATTRIBUTION });
    expect(Object.fromEntries(app.fake.calls[0]!.url.searchParams)).toMatchObject({ lat: "43.859120", lon: "18.431010", zoom: "18", format: "jsonv2", "accept-language": "bs" });

    // A pin nudge of a metre rounds to the same key: no second provider call.
    const nudged = await request(app.app).get(`${API}/geocode/reverse`).query({ lat: 43.85914, lng: 18.43104, city: city.slug });
    expect(nudged.body.data.addressText).toBe("Ferhadija 5, Baščaršija");
    expect(app.fake.calls).toHaveLength(1);
    const row = await app.db.geocodeCache.findFirstOrThrow({ where: { op: "reverse" } });
    expect(row.expiresAt.getTime()).toBe(Date.parse(START) + 90 * DAY_MS);
  });

  it("returns null address text when the provider finds nothing", async () => {
    const app = appWithNominatim(() => json({ error: "Unable to geocode" }));
    const res = await request(app.app).get(`${API}/geocode/reverse`).query({ lat: 43.8, lng: 18.3, city: city.slug });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ addressText: null, attribution: null });
  });

  it("T-GEO-01 maps a provider error to 503 GEOCODER_UNAVAILABLE and caches nothing", async () => {
    const app = appWithNominatim(() => json({ message: "boom" }, 500));
    const before = await app.db.geocodeCache.count();
    expectProblem(await request(app.app).get(`${API}/geocode/search`).query({ q: "Zmaja od Bosne", city: city.slug }), 503, "GEOCODER_UNAVAILABLE");
    expectProblem(await request(app.app).get(`${API}/geocode/reverse`).query({ lat: 43.85, lng: 18.4, city: city.slug }), 503, "GEOCODER_UNAVAILABLE");
    expect(await app.db.geocodeCache.count()).toBe(before);
  });

  it("T-GEO-02 gives up on a slow provider after the timeout", async () => {
    const app = appWithNominatim(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("timed out", "TimeoutError")));
        }),
      { timeoutMs: 50 },
    );
    expectProblem(await request(app.app).get(`${API}/geocode/search`).query({ q: "Obala Kulina bana", city: city.slug }), 503, "GEOCODER_UNAVAILABLE");
  });

  it("T-GEO-03 keeps one request per interval and answers 503 GEOCODER_BUSY instead of queueing too long", async () => {
    const app = appWithNominatim(() => json([]), { intervalMs: 200, maxWaitMs: 250 });
    const started = Date.now();
    const results = await Promise.all(
      ["Alipašina", "Branilaca Sarajeva", "Hamdije Kreševljakovića"].map((q) => request(app.app).get(`${API}/geocode/search`).query({ q, city: city.slug })),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 200, 503]);
    expect(results.find((r) => r.status === 503)!.body.code).toBe("GEOCODER_BUSY");
    expect(app.fake.calls).toHaveLength(2);
    expect(Date.now() - started).toBeGreaterThanOrEqual(190); // the second call waited for its slot
  });
});
