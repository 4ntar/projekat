// City air quality (Phase 14.2, ARCHITECTURE §11.5): the categories of the air quality index that WAQI
// publishes (the US EPA bands, as aqicn.org shows them), the pollutants we show, and when a reading
// counts as old. Pure data and functions: the API puts the category in its answer, the web labels it.

export const AQI_CATEGORIES = ["good", "moderate", "sensitive", "unhealthy", "very_unhealthy", "hazardous"] as const;
export type AqiCategory = (typeof AQI_CATEGORIES)[number];

/** Each category's range of index values, inclusive; the last one has no upper end. */
export const AQI_BANDS: readonly { category: AqiCategory; min: number; max: number | null }[] = [
  { category: "good", min: 0, max: 50 },
  { category: "moderate", min: 51, max: 100 },
  { category: "sensitive", min: 101, max: 150 },
  { category: "unhealthy", min: 151, max: 200 },
  { category: "very_unhealthy", min: 201, max: 300 },
  { category: "hazardous", min: 301, max: null },
];

/** The category of an index value. WAQI sends whole numbers; a fraction counts as its rounded value. */
export function aqiCategory(aqi: number): AqiCategory {
  if (!Number.isFinite(aqi) || aqi < 0) throw new RangeError(`not an air quality index: ${aqi}`);
  const value = Math.round(aqi);
  return AQI_BANDS.find((b) => b.max === null || value <= b.max)!.category;
}

/** The pollutants we show, in this order. WAQI's per-pollutant list also carries weather, which we drop. */
export const AIR_POLLUTANTS = ["pm25", "pm10", "no2", "o3", "so2", "co"] as const;
export type AirPollutant = (typeof AIR_POLLUTANTS)[number];

/** A reading measured longer ago than this is shown as old and is left out of the city's headline value. */
export const AIR_READING_STALE_HOURS = 3;
