// Geocoding behind one interface (docs/ARCHITECTURE.md §11.2, docs/SECURITY.md §15). The Nominatim
// adapter respects the public usage policy: one request per second for the whole process (a queue
// that answers 503 GEOCODER_BUSY after 3 s of waiting), an identifying User-Agent from config,
// results restricted to the city, a persistent cache, and no autocomplete (submit-only endpoint).
import { createHash } from "node:crypto";
import { LIMITS, normalizeForSearch } from "@mojgrad/shared";
import { z } from "zod";
import type { DbClient } from "../../core/db/database.ts";
import type { Prisma } from "../../generated/prisma/client.ts";
import { serviceUnavailable } from "../../core/errors/app-error.ts";
import { type Bbox, inBbox, type LatLng } from "../../core/geo/geo.ts";
import type { Logger } from "../../core/logging/logger.ts";
import { DAY_MS, type Clock } from "../../core/time/clock.ts";

export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

export interface GeocodeHit {
  label: string;
  lat: number;
  lng: number;
}

export interface Geocoder {
  readonly provider: string;
  /** False for the `none` provider: search is unavailable and reverse lookups return null. */
  readonly enabled: boolean;
  readonly attribution: string | null;
  search(q: string, scope: { cityId: string; bbox: Bbox }): Promise<GeocodeHit[]>;
  reverse(point: LatLng, scope: { cityId: string }): Promise<string | null>;
}

export const geocoderUnavailable = () =>
  serviceUnavailable("GEOCODER_UNAVAILABLE", "Pretraga adresa trenutno nije dostupna. Označi lokaciju na mapi.");

export const noneGeocoder: Geocoder = {
  provider: "none",
  enabled: false,
  attribution: null,
  search: async () => {
    throw geocoderUnavailable();
  },
  reverse: async () => null,
};

/** Serialises outbound calls to at most one per `intervalMs`; callers that would wait longer than `maxWaitMs` get 503. */
export function createRateGate(options: { intervalMs: number; maxWaitMs: number; now?: () => number; sleep?: (ms: number) => Promise<void> }) {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let nextSlot = 0;
  return async function acquire(): Promise<void> {
    const t = now();
    const slot = Math.max(t, nextSlot);
    if (slot - t > options.maxWaitMs) {
      throw serviceUnavailable("GEOCODER_BUSY", "Pretraga adresa je trenutno zauzeta. Pokušaj ponovo za nekoliko sekundi.");
    }
    nextSlot = slot + options.intervalMs;
    if (slot > t) await sleep(slot - t);
  };
}

// Nominatim jsonv2 shapes, reduced to what we use. Unknown fields are ignored.
const addressSchema = z
  .object({
    road: z.string(),
    pedestrian: z.string(),
    footway: z.string(),
    path: z.string(),
    square: z.string(),
    house_number: z.string(),
    neighbourhood: z.string(),
    quarter: z.string(),
    suburb: z.string(),
    city_district: z.string(),
    village: z.string(),
    town: z.string(),
    city: z.string(),
    municipality: z.string(),
  })
  .partial();
const placeSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  display_name: z.string().max(1000),
  name: z.string().max(300).optional(),
  address: addressSchema.optional(),
});
const searchResponseSchema = z.array(placeSchema).max(50);
const reverseResponseSchema = z.union([z.object({ error: z.string() }), placeSchema]);

/** Provider text is untrusted: strip tags and control characters, collapse whitespace, cap length. */
export function cleanText(value: string, max: number): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ") // control, zero-width and bidi override characters
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

function streetLine(a: z.infer<typeof addressSchema>): string | undefined {
  const street = a.road ?? a.pedestrian ?? a.footway ?? a.square ?? a.path;
  if (!street) return undefined;
  return a.house_number ? `${street} ${a.house_number}` : street;
}

/** "Titova 12, Centar" style text from address parts, falling back to the display name. */
export function formatAddress(place: z.infer<typeof placeSchema>, includeLocality: boolean): string {
  const a = place.address ?? {};
  const street = streetLine(a);
  const area = a.neighbourhood ?? a.quarter ?? a.suburb ?? a.city_district;
  const locality = a.city ?? a.town ?? a.village ?? a.municipality;
  const parts = [street ?? place.name, area, includeLocality ? locality : undefined].filter((p): p is string => !!p && p.length > 0);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  const text = unique.length ? unique.join(", ") : place.display_name;
  return cleanText(text, LIMITS.addressText.max);
}

export interface NominatimOptions {
  baseUrl: string;
  userAgent: string;
  db: DbClient;
  clock: Clock;
  logger: Logger;
  fetch?: typeof fetch;
  intervalMs?: number;
  maxWaitMs?: number;
  timeoutMs?: number;
  /** Cache lifetimes (docs/DATABASE_DESIGN.md §4.8). */
  searchTtlMs?: number;
  reverseTtlMs?: number;
}

export function createNominatimGeocoder(options: NominatimOptions): Geocoder {
  const { db, clock, logger } = options;
  const fetchImpl = options.fetch ?? fetch;
  const base = options.baseUrl.replace(/\/+$/, "");
  const acquire = createRateGate({ intervalMs: options.intervalMs ?? 1000, maxWaitMs: options.maxWaitMs ?? 3000 });
  const timeoutMs = options.timeoutMs ?? 5000;
  const searchTtl = options.searchTtlMs ?? 30 * DAY_MS;
  const reverseTtl = options.reverseTtlMs ?? 90 * DAY_MS;
  const provider = "nominatim";

  const cacheKey = (op: string, subject: string, cityId: string) => createHash("sha256").update(`${provider}|${op}|${subject}|${cityId}|bs`).digest("hex");

  async function cached<T>(key: string, op: "search" | "reverse", ttlMs: number, schema: z.ZodType<T>, load: () => Promise<T>): Promise<T> {
    const now = clock.now();
    const hit = await db.geocodeCache.findUnique({ where: { key }, select: { response: true, expiresAt: true } });
    if (hit && hit.expiresAt > now) {
      const parsed = schema.safeParse(hit.response);
      if (parsed.success) return parsed.data;
    }
    const value = await load();
    const expiresAt = new Date(now.getTime() + ttlMs);
    const row = { provider, op, response: value as Prisma.InputJsonValue, attribution: OSM_ATTRIBUTION, expiresAt };
    await db.geocodeCache
      .upsert({ where: { key }, create: { key, ...row }, update: { ...row, createdAt: now } })
      .catch((err: unknown) => logger.warn({ err, op }, "geocode cache write failed"));
    return value;
  }

  async function call(path: string, params: Record<string, string>): Promise<unknown> {
    await acquire();
    const url = `${base}${path}?${new URLSearchParams({ ...params, format: "jsonv2", "accept-language": "bs" }).toString()}`;
    let res: Response;
    try {
      res = await fetchImpl(url, {
        headers: { "User-Agent": options.userAgent, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
      });
    } catch (err) {
      logger.warn({ err: (err as Error)?.name ?? "error", path }, "geocoder request failed");
      throw geocoderUnavailable();
    }
    if (!res.ok) {
      logger.warn({ status: res.status, path }, "geocoder answered with an error status");
      throw geocoderUnavailable();
    }
    try {
      return await res.json();
    } catch {
      throw geocoderUnavailable();
    }
  }

  const hitsSchema = z.array(z.strictObject({ label: z.string(), lat: z.number(), lng: z.number() }));
  const reverseSchema = z.strictObject({ addressText: z.string().nullable() });

  return {
    provider,
    enabled: true,
    attribution: OSM_ATTRIBUTION,

    async search(q, scope) {
      const query = q.trim();
      const key = cacheKey("search", normalizeForSearch(query), scope.cityId);
      return cached(key, "search", searchTtl, hitsSchema, async () => {
        const { minLat, minLng, maxLat, maxLng } = scope.bbox;
        const body = await call("/search", {
          q: query,
          addressdetails: "1",
          limit: "5",
          countrycodes: "ba",
          viewbox: `${minLng},${maxLat},${maxLng},${minLat}`,
          bounded: "1",
        });
        const parsed = searchResponseSchema.safeParse(body);
        if (!parsed.success) throw geocoderUnavailable();
        const hits: GeocodeHit[] = [];
        for (const place of parsed.data) {
          const point = { lat: place.lat, lng: place.lon };
          if (!inBbox(point, scope.bbox)) continue;
          const label = formatAddress(place, true);
          if (label && !hits.some((h) => h.label === label)) hits.push({ label, ...point });
        }
        return hits.slice(0, 5);
      });
    },

    async reverse(point, scope) {
      const key = cacheKey("reverse", `${point.lat.toFixed(4)},${point.lng.toFixed(4)}`, scope.cityId);
      const result = await cached(key, "reverse", reverseTtl, reverseSchema, async () => {
        const body = await call("/reverse", { lat: point.lat.toFixed(6), lon: point.lng.toFixed(6), zoom: "18", addressdetails: "1" });
        const parsed = reverseResponseSchema.safeParse(body);
        if (!parsed.success) throw geocoderUnavailable();
        if ("error" in parsed.data) return { addressText: null };
        return { addressText: formatAddress(parsed.data, false) || null };
      });
      return result.addressText;
    },
  };
}

export function createGeocoder(
  config: { GEOCODER_PROVIDER: "nominatim" | "none"; GEOCODER_BASE_URL: string; GEOCODER_USER_AGENT: string },
  deps: { db: DbClient; clock: Clock; logger: Logger },
): Geocoder {
  if (config.GEOCODER_PROVIDER === "none") return noneGeocoder;
  return createNominatimGeocoder({ baseUrl: config.GEOCODER_BASE_URL, userAgent: config.GEOCODER_USER_AGENT, ...deps });
}
