// GET /air-quality/cities/{citySlug} (Phase 14.2, docs/API_DESIGN.md). Only the latest reading of each
// official WAQI station in the city's box; WAQI's terms allow no history (ARCHITECTURE §11.5).
import { z } from "zod";
import { AIR_POLLUTANTS, AQI_CATEGORIES } from "../air-quality";

export const AIR_UNAVAILABLE_REASONS = ["off", "no_station", "unreachable"] as const;
export type AirUnavailableReason = (typeof AIR_UNAVAILABLE_REASONS)[number];

export const airAttributionSchema = z.strictObject({
  name: z.string().min(1),
  /** http(s) only; null when WAQI gave none or something else. */
  url: z.string().nullable(),
});

export const airStationSchema = z.strictObject({
  /** WAQI's station id. */
  id: z.int().positive(),
  /** WAQI's name, without the country. */
  name: z.string().min(1),
  /** The station's page on aqicn.org (http(s) only). */
  url: z.string().nullable(),
  lat: z.number(),
  lng: z.number(),
  /** The station's index now; null when WAQI has no current value ("-"). */
  aqi: z.int().min(0).nullable(),
  category: z.enum(AQI_CATEGORIES).nullable(),
  /** The pollutant that sets the index. */
  dominantPollutant: z.enum(AIR_POLLUTANTS).nullable(),
  /** The index per pollutant (indices, not concentrations), measured ones only, in AIR_POLLUTANTS order. Empty when aqi is null. */
  pollutants: z.array(z.strictObject({ key: z.enum(AIR_POLLUTANTS), aqi: z.number().min(0) })),
  /** When the station measured (ISO 8601). */
  measuredAt: z.string().nullable(),
  /** Measured more than AIR_READING_STALE_HOURS ago, or no time given. */
  stale: z.boolean(),
  /** The agencies that measured the data and WAQI, as WAQI lists them. Every display names them. */
  attributions: z.array(airAttributionSchema),
});
export type AirStation = z.infer<typeof airStationSchema>;

export const airQualitySchema = z
  .discriminatedUnion("available", [
    z.strictObject({
      available: z.literal(true),
      /** When the stations were last fetched from WAQI. */
      fetchedAt: z.string(),
      stations: z.array(airStationSchema).min(1),
    }),
    z.strictObject({
      available: z.literal(false),
      /** off: no WAQI token on this server; no_station: no official station in the city's box; unreachable: WAQI did not answer and nothing recent is cached. */
      reason: z.enum(AIR_UNAVAILABLE_REASONS),
      fetchedAt: z.string().nullable(),
    }),
  ])
  .meta({ id: "AirQuality" });
export type AirQuality = z.infer<typeof airQualitySchema>;
