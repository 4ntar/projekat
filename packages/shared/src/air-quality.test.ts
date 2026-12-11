import { describe, expect, it } from "vitest";
import { AQI_BANDS, AQI_CATEGORIES, aqiCategory } from "./air-quality";

describe("air quality categories (Phase 14.2)", () => {
  it("T-AIR-01 puts every boundary in the right band (US EPA bands, as aqicn.org shows them)", () => {
    const cases: [number, string][] = [
      [0, "good"],
      [50, "good"],
      [51, "moderate"],
      [100, "moderate"],
      [101, "sensitive"],
      [150, "sensitive"],
      [151, "unhealthy"],
      [200, "unhealthy"],
      [201, "very_unhealthy"],
      [300, "very_unhealthy"],
      [301, "hazardous"],
      [999, "hazardous"],
      // A fraction counts as its rounded value.
      [50.4, "good"],
      [50.5, "moderate"],
    ];
    for (const [aqi, category] of cases) expect(aqiCategory(aqi), String(aqi)).toBe(category);
    expect(() => aqiCategory(-1)).toThrow(RangeError);
    expect(() => aqiCategory(Number.NaN)).toThrow(RangeError);
  });

  it("T-AIR-01 has one band per category, contiguous and in order", () => {
    expect(AQI_BANDS.map((b) => b.category)).toEqual([...AQI_CATEGORIES]);
    AQI_BANDS.forEach((b, i) => {
      if (i > 0) expect(b.min).toBe(AQI_BANDS[i - 1]!.max! + 1);
    });
    expect(AQI_BANDS.at(-1)!.max).toBeNull();
  });
});
