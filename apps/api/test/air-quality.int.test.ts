// City air quality (Phase 14.2, ARCHITECTURE §11.5, TESTING.md T-AIR-04..09). WAQI is a local fake HTTP
// server: the real api.waqi.info is never called, and the developer's token is dropped (test/env.ts).
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { airQualitySchema } from "@mojgrad/shared";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { envelope } from "../src/core/http/responses.ts";
import { MINUTE_MS } from "../src/core/time/clock.ts";
import { createAirQualityService } from "../src/modules/air-quality/air-quality.service.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { API } from "./helpers/http.ts";
import { createCityAt, SARAJEVO } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const TOKEN = "test-waqi-token-not-real";
const response = envelope(airQualitySchema);

// ---- the fake WAQI -------------------------------------------------------------------------------
interface FakeStation {
  uid: number;
  lat: number;
  lon: number;
  feed: Record<string, unknown>;
}
const iaqi = (values: Record<string, number | string>) => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { v }]));
const attributions = [
  { url: "http://www.fhmzbih.gov.ba/", name: "Federalni Hidrometeorološki Zavod", logo: "fhmz.png" },
  { url: "https://waqi.info/", name: "World Air Quality Index Project" },
];
const STATIONS: FakeStation[] = [
  {
    uid: 9272,
    lat: 43.848324,
    lon: 18.363396,
    feed: {
      aqi: 96,
      dominentpol: "pm25",
      // Weather comes along in iaqi (dew, h, p, t, w) and must be dropped.
      iaqi: iaqi({ co: 1.6, dew: 2, h: 100, no2: 17.3, o3: 11, p: 1004, pm10: 33, pm25: 96, so2: 14.2, t: 2, w: 1.5 }),
      time: { s: "2026-11-29 12:00:00", tz: "+01:00", v: 1796986800, iso: "2026-11-29T12:00:00+01:00" },
      city: { geo: [43.848324, 18.363396], name: "Sarajevo Otoka, Bosnia Herzegovina", url: "https://aqicn.org/city/bosnia-herzegovina/sarajevo/otoka" },
      attributions,
    },
  },
  {
    uid: 9318,
    lat: 43.830051,
    lon: 18.311017,
    feed: {
      aqi: 163,
      dominentpol: "pm25",
      iaqi: iaqi({ pm25: 163, pm10: 65 }),
      // 07:00 UTC: five hours before START, so the reading is old.
      time: { s: "2026-11-29 08:00:00", tz: "+01:00", iso: "2026-11-29T08:00:00+01:00" },
      city: { geo: [43.830051, 18.311017], name: "Sarajevo Ilidža, Bosnia Herzegovina", url: "https://aqicn.org/city/bosnia-herzegovina/sarajevo/ilidza" },
      attributions,
    },
  },
  {
    uid: 9321,
    lat: 43.86,
    lon: 18.4,
    feed: {
      aqi: "-",
      dominentpol: "so2",
      iaqi: iaqi({ pm25: "-", pm10: 41 }),
      time: { s: "2026-11-29 12:00:00", tz: "+01:00", iso: "2026-11-29T12:00:00+01:00" },
      city: { geo: [43.86, 18.4], name: "Bez indeksa, Bosnia Herzegovina" },
      attributions,
    },
  },
  // WAQI's box search is loose: this one comes back for Sarajevo's box but lies outside it.
  { uid: 12656, lat: 44.199167, lon: 17.912778, feed: { aqi: 230, city: { geo: [44.199167, 17.912778], name: "Izvan okvira" }, attributions } },
];

let mode: "ok" | "invalid_key" | "over_quota" | "slow" = "ok";
let gone = new Set<number>();
let calls: URL[] = [];
const server: Server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  calls.push(url);
  const send = (body: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
  const answer = () => {
    if (url.searchParams.get("token") !== TOKEN || mode === "invalid_key") return send({ status: "error", data: "Invalid key" });
    if (mode === "over_quota") return send({ status: "error", data: "Over quota" });
    if (url.pathname === "/map/bounds") {
      const [minLat, minLng, maxLat, maxLng] = (url.searchParams.get("latlng") ?? "").split(",").map(Number) as [number, number, number, number];
      const near = STATIONS.filter((s) => !gone.has(s.uid) && s.lat > minLat - 0.5 && s.lat < maxLat + 0.5 && s.lon > minLng - 0.5 && s.lon < maxLng + 0.5);
      return send({ status: "ok", data: near.map((s) => ({ lat: s.lat, lon: s.lon, uid: s.uid, aqi: String(s.feed.aqi), station: { name: "x", time: "2026-11-29T20:00:00+09:00" } })) });
    }
    const uid = Number(/^\/feed\/@(\d+)\/$/.exec(url.pathname)?.[1]);
    const station = STATIONS.find((s) => s.uid === uid && !gone.has(uid));
    if (!station) return send({ status: "ok", data: { status: "error", msg: "Unknown ID" } });
    return send({ status: "ok", data: { idx: uid, ...station.feed, debug: { sync: "2026-11-29T20:07:57+09:00" } } });
  };
  if (mode === "slow") setTimeout(answer, 1000);
  else answer();
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const WAQI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const t = createTestApp({ WAQI_TOKEN: TOKEN, WAQI_BASE_URL });
const off = createTestApp(); // test/env.ts drops any WAQI token

const boundsCalls = () => calls.filter((c) => c.pathname === "/map/bounds");
const feedCalls = () => calls.filter((c) => c.pathname.startsWith("/feed/"));
const get = (slug: string, app = t.app) => request(app).get(`${API}/air-quality/cities/${slug}`);
let n = 0;
const newSarajevo = () => createCityAt(t.db, { name: "Sarajevo", slug: `zrak-sarajevo-${++n}`, ...SARAJEVO });

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
});
beforeEach(async () => {
  await t.airQuality.idle();
  t.clock.set(START);
  mode = "ok";
  gone = new Set();
  calls = [];
});
afterAll(async () => {
  await t.airQuality.idle();
  await Promise.all([t.close(), off.close()]);
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("city air quality (Phase 14.2)", () => {
  it("T-AIR-04 is off without a token: /meta says so, the endpoint answers off, WAQI is never asked", async () => {
    const city = await newSarajevo();
    const meta = await request(off.app).get(`${API}/meta`).expect(200);
    expect(meta.body.data.airQuality).toBe(false);
    expect((await request(t.app).get(`${API}/meta`).expect(200)).body.data.airQuality).toBe(true);
    const res = await get(city.slug, off.app).expect(200);
    expect(response.parse(res.body)).toEqual({ data: { available: false, reason: "off", fetchedAt: null } });
    expect(calls).toHaveLength(0);
    await get("nema-tog-grada").expect(404);
  });

  it("T-AIR-05 serves the latest official readings: categories, pollutants, old readings, attributions", async () => {
    const city = await newSarajevo();
    const res = await get(city.slug).expect(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=300");
    const body = response.parse(res.body).data;
    if (!body.available) throw new Error("expected stations");
    expect(body.fetchedAt).toBe(START);
    // In name order (no ranking), without the country, and only the three inside the box.
    expect(body.stations.map((s) => s.name)).toEqual(["Bez indeksa", "Sarajevo Ilidža", "Sarajevo Otoka"]);
    const [none, ilidza, otoka] = body.stations;
    expect(otoka).toEqual({
      id: 9272,
      name: "Sarajevo Otoka",
      url: "https://aqicn.org/city/bosnia-herzegovina/sarajevo/otoka",
      lat: 43.848324,
      lng: 18.363396,
      aqi: 96,
      category: "moderate",
      dominantPollutant: "pm25",
      pollutants: [
        { key: "pm25", aqi: 96 },
        { key: "pm10", aqi: 33 },
        { key: "no2", aqi: 17.3 },
        { key: "o3", aqi: 11 },
        { key: "so2", aqi: 14.2 },
        { key: "co", aqi: 1.6 },
      ],
      measuredAt: "2026-11-29T11:00:00.000Z",
      stale: false,
      attributions: [
        { name: "Federalni Hidrometeorološki Zavod", url: "http://www.fhmzbih.gov.ba/" },
        { name: "World Air Quality Index Project", url: "https://waqi.info/" },
      ],
    });
    expect(ilidza).toMatchObject({ aqi: 163, category: "unhealthy", stale: true, measuredAt: "2026-11-29T07:00:00.000Z" });
    // No current index: no category and no per-pollutant values that might be left over from earlier.
    expect(none).toMatchObject({ aqi: null, category: null, dominantPollutant: null, pollutants: [], stale: false });
    for (const s of body.stations) expect(s.attributions.length).toBeGreaterThan(0);

    // One box query for official stations with the city's box, then one feed per station inside it.
    expect(boundsCalls()).toHaveLength(1);
    const [bounds] = boundsCalls();
    expect(bounds!.searchParams.get("networks")).toBe("official");
    expect(bounds!.searchParams.get("latlng")).toBe("43.78,18.2,43.93,18.5");
    expect(feedCalls().map((c) => c.pathname).sort()).toEqual(["/feed/@9272/", "/feed/@9318/", "/feed/@9321/"]);
    // The token goes to WAQI and nowhere else; no visitor location is ever sent.
    expect(JSON.stringify(res.body)).not.toContain(TOKEN);
    expect(calls.every((c) => [...c.searchParams.keys()].every((k) => ["latlng", "networks", "token"].includes(k)))).toBe(true);
  });

  it("T-AIR-06 asks WAQI once per city at a time and at most every 30 minutes", async () => {
    const city = await newSarajevo();
    const answers = await Promise.all(Array.from({ length: 5 }, () => get(city.slug).expect(200)));
    expect(boundsCalls()).toHaveLength(1);
    expect(new Set(answers.map((a) => JSON.stringify(a.body))).size).toBe(1);

    t.clock.advance(29 * MINUTE_MS);
    await get(city.slug).expect(200);
    expect(boundsCalls()).toHaveLength(1);

    // Older than 30 minutes: answered from the cache at once, refreshed behind it.
    t.clock.advance(2 * MINUTE_MS);
    const cached = response.parse((await get(city.slug).expect(200)).body).data;
    expect(cached.fetchedAt).toBe(START);
    await t.airQuality.idle();
    expect(boundsCalls()).toHaveLength(2);
    const fresh = response.parse((await get(city.slug).expect(200)).body).data;
    expect(fresh.fetchedAt).toBe("2026-11-29T12:31:00.000Z");
  });

  it("T-AIR-07 handles WAQI's errors (sent with HTTP 200): backs off, keeps a recent cache, never shows an old one", async () => {
    const city = await newSarajevo();
    mode = "invalid_key";
    expect(response.parse((await get(city.slug).expect(200)).body).data).toEqual({ available: false, reason: "unreachable", fetchedAt: null });
    expect(await t.db.airQualityCityState.findFirst({ where: { cityId: city.id } })).toMatchObject({ checkedAt: null, failure: "invalid_key" });

    // No new request for 5 minutes after a failure.
    calls = [];
    await get(city.slug).expect(200);
    expect(calls).toHaveLength(0);
    t.clock.advance(5 * MINUTE_MS);
    mode = "ok";
    expect(response.parse((await get(city.slug).expect(200)).body).data.available).toBe(true);
    const checkedAt = "2026-11-29T12:05:00.000Z";

    // A failed refresh keeps the cache while it is younger than 3 hours...
    mode = "over_quota";
    t.clock.advance(31 * MINUTE_MS);
    const kept = response.parse((await get(city.slug).expect(200)).body).data;
    expect(kept).toMatchObject({ available: true, fetchedAt: checkedAt });
    await t.airQuality.idle();
    expect(await t.db.airQualityCityState.findFirst({ where: { cityId: city.id } })).toMatchObject({ checkedAt: new Date(checkedAt), failure: "over_quota" });

    // ...and an older one is never shown.
    t.clock.advance(3 * 60 * MINUTE_MS);
    expect(response.parse((await get(city.slug).expect(200)).body).data).toEqual({ available: false, reason: "unreachable", fetchedAt: checkedAt });
  });

  it("T-AIR-08 keeps no archive: a station that leaves the box is deleted; a box without stations says so", async () => {
    const city = await newSarajevo();
    await get(city.slug).expect(200);
    expect(await t.db.airQualityStation.count({ where: { cityId: city.id } })).toBe(3);
    gone = new Set([9321]);
    t.clock.advance(31 * MINUTE_MS);
    await get(city.slug).expect(200);
    await t.airQuality.idle();
    expect((await t.db.airQualityStation.findMany({ where: { cityId: city.id }, select: { waqiId: true } })).map((r) => r.waqiId).sort()).toEqual([9272, 9318]);
    // Replaced, not added to: one row per station.
    expect(await t.db.airQualityStation.count({ where: { cityId: city.id } })).toBe(2);

    const empty = await createCityAt(t.db, {
      name: "Trebinje",
      slug: "zrak-trebinje",
      center: { lat: 42.711, lng: 18.3436 },
      bbox: { minLat: 42.68, minLng: 18.3, maxLat: 42.74, maxLng: 18.39 },
    });
    expect(response.parse((await get(empty.slug).expect(200)).body).data).toEqual({ available: false, reason: "no_station", fetchedAt: "2026-11-29T12:31:00.000Z" });
  });

  it("T-AIR-09 answers within its wait limit when WAQI is slow, and the job refreshes every active city", async () => {
    const service = createAirQualityService({ config: { WAQI_TOKEN: TOKEN, WAQI_BASE_URL }, db: t.db, clock: t.clock, logger: t.logger, onDemandWaitMs: 150 });
    const city = await newSarajevo();
    mode = "slow";
    const started = Date.now();
    expect(await service.forCity(city.slug)).toEqual({ available: false, reason: "unreachable", fetchedAt: null });
    expect(Date.now() - started).toBeLessThan(900);
    await service.idle();
    expect((await service.forCity(city.slug)).available).toBe(true);

    // The job, a day later: every active city is refreshed once; one refreshed a minute ago is skipped.
    mode = "ok";
    t.clock.set("2026-11-30T12:00:00.000Z");
    await service.forCity(city.slug);
    t.clock.advance(MINUTE_MS);
    const active = await t.db.city.count({ where: { isActive: true } });
    expect(await service.refreshAll()).toEqual({ cities: active, refreshed: active - 1, failed: 0 });
    mode = "over_quota";
    t.clock.advance(31 * MINUTE_MS);
    expect(await service.refreshAll()).toEqual({ cities: active, refreshed: 0, failed: active });
  });
});
