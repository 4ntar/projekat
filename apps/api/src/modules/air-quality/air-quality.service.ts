// City air quality (Phase 14.2, ARCHITECTURE §11.5). Reads the cached latest reading of each official
// WAQI station in a city's box and refreshes the cache:
// - from a job every 30 minutes, while the API runs;
// - on demand, when a page finds the city's cache older than 30 minutes. One refresh per city at a time
//   (concurrent callers share it), and none for 5 minutes after a failed one.
// WAQI's terms allow no archive: a refresh replaces the city's rows and deletes stations that left the box.
// A cache older than 3 hours that cannot be refreshed is not shown at all ("unreachable").
import { AIR_POLLUTANTS, AIR_READING_STALE_HOURS, aqiCategory, type AirPollutant, type AirQuality, type AirStation } from "@mojgrad/shared";
import type { AppConfig } from "../../config/env.ts";
import type { Db } from "../../core/db/database.ts";
import { notFound } from "../../core/errors/app-error.ts";
import type { Bbox } from "../../core/geo/geo.ts";
import type { Logger } from "../../core/logging/logger.ts";
import { HOUR_MS, MINUTE_MS, type Clock } from "../../core/time/clock.ts";
import { createWaqiClient, WaqiError, type WaqiClient, type WaqiStation } from "./waqi.ts";

/** A refresh younger than this is served as it is. The job runs on the same interval. */
export const AIR_CACHE_FRESH_MS = 30 * MINUTE_MS;
/** A cache older than this is never served: the page waits for a refresh, or says the data is unavailable. */
export const AIR_CACHE_MAX_AGE_MS = 3 * HOUR_MS;
/** After a failed refresh, pages do not ask WAQI again for this long. */
export const AIR_RETRY_AFTER_FAILURE_MS = 5 * MINUTE_MS;
/** A page waits at most this long for an on-demand refresh, then answers from what the cache has. */
export const AIR_ON_DEMAND_WAIT_MS = 8000;
/** A guard against a runaway answer; the busiest city box had 5 official stations on 2026-12-11. */
export const AIR_MAX_STATIONS_PER_CITY = 12;
const STALE_MS = AIR_READING_STALE_HOURS * HOUR_MS;

type RefreshOutcome = "refreshed" | "fresh" | "failed";

interface CityRef {
  id: string;
  box: Bbox;
}

export interface AirQualityService {
  readonly enabled: boolean;
  /** The answer of GET /air-quality/cities/{citySlug}; refreshes first when the cache is old. */
  forCity(citySlug: string): Promise<AirQuality>;
  /** The job: every active city, one after another (a city refreshed in the last 30 minutes is skipped). */
  refreshAll(): Promise<{ cities: number; refreshed: number; failed: number }>;
  /** Resolves once no refresh is running (tests and shutdown). */
  idle(): Promise<void>;
}

/** WAQI's station names end with the country ("Sarajevo Otoka, Bosnia Herzegovina"); every city is in it. */
export const stationDisplayName = (name: string) => name.replace(/,\s*(Bosnia( and)? Herzegovina|Bosna i Hercegovina)\s*$/i, "").trim() || name;

const asPollutant = (v: unknown): AirPollutant | null => ((AIR_POLLUTANTS as readonly unknown[]).includes(v) ? (v as AirPollutant) : null);

function attributionsOf(json: unknown): AirStation["attributions"] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((a: unknown) => {
    const { name, url } = (a ?? {}) as { name?: unknown; url?: unknown };
    return typeof name === "string" && name ? [{ name, url: typeof url === "string" && /^https?:\/\//.test(url) ? url : null }] : [];
  });
}

function toStation(
  row: {
    waqiId: number;
    name: string;
    url: string | null;
    lat: number;
    lng: number;
    aqi: number | null;
    dominantPollutant: string | null;
    pollutants: unknown;
    attributions: unknown;
    measuredAt: Date | null;
  },
  now: Date,
): AirStation {
  const values = (row.pollutants ?? {}) as Record<string, unknown>;
  const current = row.aqi !== null;
  return {
    id: row.waqiId,
    name: stationDisplayName(row.name),
    url: row.url,
    lat: row.lat,
    lng: row.lng,
    aqi: row.aqi,
    category: current ? aqiCategory(row.aqi!) : null,
    // Without a current index the per-pollutant values may be left over from an earlier hour: not shown.
    dominantPollutant: current ? asPollutant(row.dominantPollutant) : null,
    pollutants: current
      ? AIR_POLLUTANTS.flatMap((key) => {
          const v = values[key];
          return typeof v === "number" && Number.isFinite(v) && v >= 0 ? [{ key, aqi: v }] : [];
        })
      : [],
    measuredAt: row.measuredAt?.toISOString() ?? null,
    stale: !row.measuredAt || now.getTime() - row.measuredAt.getTime() > STALE_MS,
    attributions: attributionsOf(row.attributions),
  };
}

const waitAtMost = (promise: Promise<unknown>, ms: number) =>
  Promise.race([promise, new Promise<void>((resolve) => setTimeout(resolve, ms).unref?.())]);

export function createAirQualityService(deps: {
  config: Pick<AppConfig, "WAQI_TOKEN" | "WAQI_BASE_URL">;
  db: Db;
  clock: Clock;
  logger: Logger;
  /** Tests inject a client; otherwise one is made from WAQI_TOKEN and WAQI_BASE_URL. */
  client?: WaqiClient | null;
  onDemandWaitMs?: number;
}): AirQualityService {
  const { db, clock, logger } = deps;
  const client =
    deps.client !== undefined ? deps.client : deps.config.WAQI_TOKEN ? createWaqiClient({ baseUrl: deps.config.WAQI_BASE_URL, token: deps.config.WAQI_TOKEN }) : null;
  const onDemandWaitMs = deps.onDemandWaitMs ?? AIR_ON_DEMAND_WAIT_MS;
  const inFlight = new Map<string, Promise<RefreshOutcome>>();
  const readState = (cityId: string) => db.airQualityCityState.findUnique({ where: { cityId } });

  async function fetchCity(city: CityRef, waqi: WaqiClient): Promise<WaqiStation[]> {
    const refs = (await waqi.stationsInBox(city.box)).slice(0, AIR_MAX_STATIONS_PER_CITY);
    const stations: WaqiStation[] = [];
    // One request at a time: a city has a handful of stations, and WAQI's quota is per token.
    for (const ref of refs) {
      try {
        stations.push(await waqi.station(ref.uid));
      } catch (err) {
        // A station that vanished between the two calls is skipped; anything else fails the refresh.
        if (err instanceof WaqiError && err.code === "unknown_station") continue;
        throw err;
      }
    }
    return stations;
  }

  async function refresh(city: CityRef, waqi: WaqiClient): Promise<RefreshOutcome> {
    const startedAt = clock.now();
    // Checked again here: a caller may have read the state just before another refresh finished.
    const current = await readState(city.id);
    if (current?.checkedAt && startedAt.getTime() - current.checkedAt.getTime() < AIR_CACHE_FRESH_MS) return "fresh";
    try {
      const stations = await fetchCity(city, waqi);
      const fetchedAt = clock.now();
      await db.$transaction(async (tx) => {
        await tx.airQualityStation.deleteMany({ where: { cityId: city.id, waqiId: { notIn: stations.map((s) => s.uid) } } });
        for (const s of stations) {
          const data = {
            name: s.name,
            url: s.url,
            lat: s.lat,
            lng: s.lng,
            aqi: s.aqi,
            dominantPollutant: s.dominantPollutant,
            pollutants: s.pollutants,
            attributions: s.attributions.map((a) => ({ name: a.name, url: a.url })),
            measuredAt: s.measuredAt,
            fetchedAt,
          };
          await tx.airQualityStation.upsert({
            where: { cityId_waqiId: { cityId: city.id, waqiId: s.uid } },
            create: { cityId: city.id, waqiId: s.uid, ...data },
            update: data,
          });
        }
        await tx.airQualityCityState.upsert({
          where: { cityId: city.id },
          create: { cityId: city.id, checkedAt: fetchedAt, failedAt: null, failure: null },
          update: { checkedAt: fetchedAt, failedAt: null, failure: null },
        });
      });
      return "refreshed";
    } catch (err) {
      const failure = err instanceof WaqiError ? err.code : "internal";
      logger.warn({ integration: "waqi", cityId: city.id, failure, err: err instanceof WaqiError ? undefined : err }, "air quality refresh failed");
      await db.airQualityCityState
        .upsert({
          where: { cityId: city.id },
          create: { cityId: city.id, checkedAt: null, failedAt: startedAt, failure },
          update: { failedAt: startedAt, failure },
        })
        .catch((e: unknown) => logger.error({ err: e }, "air quality state write failed"));
      return "failed";
    }
  }

  /** Shares a running refresh of the same city; never rejects. */
  function refreshOnce(city: CityRef, waqi: WaqiClient): Promise<RefreshOutcome> {
    const running = inFlight.get(city.id);
    if (running) return running;
    const started = refresh(city, waqi).finally(() => inFlight.delete(city.id));
    inFlight.set(city.id, started);
    return started;
  }

  async function cityBySlug(slug: string) {
    const city = await db.city.findFirst({
      where: { slug, isActive: true },
      select: { id: true, bboxMinLat: true, bboxMinLng: true, bboxMaxLat: true, bboxMaxLng: true },
    });
    if (!city) throw notFound("Grad nije pronađen.");
    return { id: city.id, box: { minLat: city.bboxMinLat, minLng: city.bboxMinLng, maxLat: city.bboxMaxLat, maxLng: city.bboxMaxLng } };
  }

  return {
    enabled: client !== null,

    async forCity(citySlug) {
      const city = await cityBySlug(citySlug);
      if (!client) return { available: false, reason: "off", fetchedAt: null };

      let state = await readState(city.id);
      const now = clock.now().getTime();
      const age = state?.checkedAt ? now - state.checkedAt.getTime() : Number.POSITIVE_INFINITY;
      const mayAsk = !state?.failedAt || now - state.failedAt.getTime() >= AIR_RETRY_AFTER_FAILURE_MS;
      if (age >= AIR_CACHE_FRESH_MS && mayAsk) {
        const refreshing = refreshOnce(city, client);
        // Young enough to show while the refresh runs; otherwise wait for it (up to a limit).
        if (age >= AIR_CACHE_MAX_AGE_MS) {
          await waitAtMost(refreshing, onDemandWaitMs);
          state = await readState(city.id);
        }
      }

      const checkedAt = state?.checkedAt ?? null;
      if (!checkedAt || clock.now().getTime() - checkedAt.getTime() >= AIR_CACHE_MAX_AGE_MS) {
        return { available: false, reason: "unreachable", fetchedAt: checkedAt?.toISOString() ?? null };
      }
      const rows = await db.airQualityStation.findMany({ where: { cityId: city.id } });
      if (rows.length === 0) return { available: false, reason: "no_station", fetchedAt: checkedAt.toISOString() };
      const at = clock.now();
      const stations = rows.map((r) => toStation(r, at)).sort((a, b) => a.name.localeCompare(b.name, "bs"));
      return { available: true, fetchedAt: checkedAt.toISOString(), stations };
    },

    async refreshAll() {
      if (!client) return { cities: 0, refreshed: 0, failed: 0 };
      const cities = await db.city.findMany({
        where: { isActive: true },
        select: { id: true, bboxMinLat: true, bboxMinLng: true, bboxMaxLat: true, bboxMaxLng: true },
        orderBy: { slug: "asc" },
      });
      const outcomes: RefreshOutcome[] = [];
      for (const c of cities) {
        outcomes.push(await refreshOnce({ id: c.id, box: { minLat: c.bboxMinLat, minLng: c.bboxMinLng, maxLat: c.bboxMaxLat, maxLng: c.bboxMaxLng } }, client));
      }
      return { cities: cities.length, refreshed: outcomes.filter((o) => o === "refreshed").length, failed: outcomes.filter((o) => o === "failed").length };
    },

    async idle() {
      while (inFlight.size > 0) await Promise.all([...inFlight.values()]);
    },
  };
}
