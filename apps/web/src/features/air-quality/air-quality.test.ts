import type { AirStation } from "@mojgrad/shared";
import { describe, expect, it } from "vitest";
import { headlineStation } from "./air-api";
import { meterPosition } from "./air-ui";

const station = (id: number, aqi: number | null, stale = false): AirStation => ({
  id,
  name: `Stanica ${id}`,
  url: null,
  lat: 43.85,
  lng: 18.4,
  aqi,
  category: aqi === null ? null : "moderate",
  dominantPollutant: null,
  pollutants: [],
  measuredAt: null,
  stale,
  attributions: [],
});

describe("City air quality on the web (Phase 14.2)", () => {
  it("T-AIR-10 the home card shows the highest current index; old readings and stations without one do not count", () => {
    expect(headlineStation([station(1, 42), station(2, 163), station(3, 96)])?.id).toBe(2);
    expect(headlineStation([station(1, 42), station(2, 210, true), station(3, null)])?.id).toBe(1);
    expect(headlineStation([station(1, 210, true), station(2, null)])).toBeNull();
    expect(headlineStation([])).toBeNull();
  });

  it("T-AIR-11 the meter puts an index inside its own category's segment, and clamps beyond the scale", () => {
    // Six equal segments: good 0–50, moderate 51–100, sensitive 101–150, unhealthy 151–200, very unhealthy 201–300, hazardous 301+.
    const segment = (aqi: number) => Math.floor(meterPosition(aqi) * 6);
    expect([0, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301, 500].map(segment)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(meterPosition(51)).toBeGreaterThan(meterPosition(50));
    expect(meterPosition(0)).toBeGreaterThan(0);
    expect(meterPosition(500)).toBeLessThan(1);
    expect(meterPosition(900)).toBe(meterPosition(500));
    expect(meterPosition(-5)).toBe(meterPosition(0));
  });
});
