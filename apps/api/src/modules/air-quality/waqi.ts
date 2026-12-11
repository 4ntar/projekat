// The World Air Quality Index API (aqicn.org/json-api/doc; the shapes below were checked against real
// answers on 2026-12-11, ARCHITECTURE §11.5):
// - GET /map/bounds?latlng=minLat,minLng,maxLat,maxLng&networks=official lists the official stations in a box;
// - GET /feed/@{uid}/ returns one station: aqi, the index per pollutant (iaqi), the measurement time,
//   the station's name, position and page, and the attributions.
// Errors come back with HTTP 200: {"status":"error","data":"Invalid key"} (or "Over quota"), and for an
// unknown station {"status":"ok","data":{"status":"error","msg":"Unknown ID"}}. "-" means no value.
// `time.v` is the local time written as if it were UTC, so only `time.iso` (with its offset) is used.
// The token travels in the query string (WAQI's scheme): URLs are never logged.
import { AIR_POLLUTANTS, type AirPollutant } from "@mojgrad/shared";
import { z } from "zod";
import type { Bbox } from "../../core/geo/geo.ts";

export type WaqiErrorCode = "invalid_key" | "over_quota" | "unknown_station" | "error_answer" | "bad_answer" | "http_status" | "timeout" | "network";

export class WaqiError extends Error {
  constructor(
    readonly code: WaqiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "WaqiError";
  }
}

export interface WaqiStationRef {
  uid: number;
  lat: number;
  lng: number;
}

export interface WaqiAttribution {
  name: string;
  url: string | null;
}

export interface WaqiStation {
  uid: number;
  name: string;
  url: string | null;
  lat: number;
  lng: number;
  /** Null when WAQI has no current index ("-"). */
  aqi: number | null;
  dominantPollutant: AirPollutant | null;
  /** Measured pollutants only. */
  pollutants: Partial<Record<AirPollutant, number>>;
  measuredAt: Date | null;
  attributions: WaqiAttribution[];
}

export interface WaqiClient {
  /** Official stations whose position lies inside the box. */
  stationsInBox(box: Bbox): Promise<WaqiStationRef[]>;
  station(uid: number): Promise<WaqiStation>;
}

const boundsItem = z.looseObject({ uid: z.number().int().positive(), lat: z.number(), lon: z.number() });
const feedData = z.looseObject({
  aqi: z.unknown().optional(),
  idx: z.number().int().positive(),
  dominentpol: z.unknown().optional(),
  iaqi: z.record(z.string(), z.looseObject({ v: z.unknown().optional() })).optional(),
  time: z.looseObject({ iso: z.string().optional(), s: z.string().optional(), tz: z.string().optional() }).optional(),
  city: z.looseObject({ name: z.string().min(1), url: z.string().optional(), geo: z.tuple([z.number(), z.number()]).optional() }),
  attributions: z.array(z.looseObject({ name: z.unknown().optional(), url: z.unknown().optional() })).optional(),
});

/** A number, a numeric string, or null for "-", empty or anything else. */
export function waqiNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v.trim());
  return null;
}

/** http(s) links only: the data comes from a third party and ends up in an href. */
export function safeHttpUrl(v: unknown): string | null {
  if (typeof v !== "string" || v.length > 500) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function measuredAt(time: z.infer<typeof feedData>["time"]): Date | null {
  const candidates = [time?.iso, time?.s && time.tz ? `${time.s.replace(" ", "T")}${time.tz}` : undefined];
  for (const c of candidates) {
    if (!c || !/[+-]\d{2}:\d{2}$|Z$/.test(c)) continue; // without an offset the time would be guessed
    const d = new Date(c);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}

function errorFrom(text: unknown): WaqiError {
  const msg = typeof text === "string" ? text.slice(0, 80) : "error";
  if (/invalid key/i.test(msg)) return new WaqiError("invalid_key", "WAQI refused the token");
  if (/over quota/i.test(msg)) return new WaqiError("over_quota", "WAQI quota exceeded");
  if (/unknown (id|station)/i.test(msg)) return new WaqiError("unknown_station", "WAQI does not know the station");
  return new WaqiError("error_answer", `WAQI answered with an error: ${msg}`);
}

export function parseStationsInBox(body: unknown, box: Bbox): WaqiStationRef[] {
  const outer = z.looseObject({ status: z.string(), data: z.unknown() }).safeParse(body);
  if (!outer.success) throw new WaqiError("bad_answer", "WAQI answer has no status");
  if (outer.data.status !== "ok") throw errorFrom(outer.data.data);
  if (!Array.isArray(outer.data.data)) throw errorFrom((outer.data.data as { msg?: unknown } | null)?.msg);
  const refs: WaqiStationRef[] = [];
  for (const raw of outer.data.data) {
    const item = boundsItem.safeParse(raw);
    if (!item.success) continue;
    const { uid, lat, lon } = item.data;
    // WAQI's box search is approximate: keep only stations whose position is really inside.
    if (lat < box.minLat || lat > box.maxLat || lon < box.minLng || lon > box.maxLng) continue;
    if (!refs.some((r) => r.uid === uid)) refs.push({ uid, lat, lng: lon });
  }
  return refs;
}

export function parseStation(body: unknown): WaqiStation {
  const outer = z.looseObject({ status: z.string(), data: z.unknown() }).safeParse(body);
  if (!outer.success) throw new WaqiError("bad_answer", "WAQI answer has no status");
  if (outer.data.status !== "ok") throw errorFrom(outer.data.data);
  const inner = outer.data.data as { status?: unknown; msg?: unknown } | null;
  if (inner && typeof inner === "object" && inner.status === "error") throw errorFrom(inner.msg);
  const parsed = feedData.safeParse(outer.data.data);
  if (!parsed.success) throw new WaqiError("bad_answer", "WAQI station answer has an unexpected shape");
  const d = parsed.data;
  const aqi = waqiNumber(d.aqi);
  const pollutants: Partial<Record<AirPollutant, number>> = {};
  for (const key of AIR_POLLUTANTS) {
    const v = waqiNumber(d.iaqi?.[key]?.v);
    if (v !== null) pollutants[key] = v;
  }
  const dominant = typeof d.dominentpol === "string" ? d.dominentpol : null;
  const [lat, lng] = d.city.geo ?? [Number.NaN, Number.NaN];
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new WaqiError("bad_answer", "WAQI station has no position");
  return {
    uid: d.idx,
    name: d.city.name.slice(0, 200),
    url: safeHttpUrl(d.city.url),
    lat,
    lng,
    aqi: aqi === null ? null : Math.round(aqi),
    dominantPollutant: (AIR_POLLUTANTS as readonly string[]).includes(dominant ?? "") ? (dominant as AirPollutant) : null,
    pollutants,
    measuredAt: measuredAt(d.time),
    attributions: (d.attributions ?? []).flatMap((a) =>
      typeof a.name === "string" && a.name.trim() ? [{ name: a.name.trim().slice(0, 200), url: safeHttpUrl(a.url) }] : [],
    ),
  };
}

export function createWaqiClient(options: { baseUrl: string; token: string; fetch?: typeof fetch; timeoutMs?: number }): WaqiClient {
  const fetchImpl = options.fetch ?? fetch;
  const base = options.baseUrl.replace(/\/+$/, "");
  const timeoutMs = options.timeoutMs ?? 5000;

  async function get(path: string, query: Record<string, string>): Promise<unknown> {
    const url = new URL(`${base}${path}`);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    url.searchParams.set("token", options.token);
    let res: Response;
    try {
      res = await fetchImpl(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      const name = (err as Error)?.name;
      throw new WaqiError(name === "TimeoutError" || name === "AbortError" ? "timeout" : "network", `WAQI request failed (${name ?? "error"})`);
    }
    if (!res.ok) throw new WaqiError("http_status", `WAQI answered HTTP ${res.status}`);
    try {
      return await res.json();
    } catch {
      throw new WaqiError("bad_answer", "WAQI answer is not JSON");
    }
  }

  return {
    async stationsInBox(box) {
      const latlng = [box.minLat, box.minLng, box.maxLat, box.maxLng].join(",");
      return parseStationsInBox(await get("/map/bounds", { latlng, networks: "official" }), box);
    },
    async station(uid) {
      return parseStation(await get(`/feed/@${uid}/`, {}));
    },
  };
}
