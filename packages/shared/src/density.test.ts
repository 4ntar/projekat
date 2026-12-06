import { describe, expect, it } from "vitest";
import { DENSITY_CELL_METERS, DENSITY_SHADES, densityBreaks, densityClassOf, densityGrid, densityShade } from "./density";

const repeat = (pairs: [count: number, cells: number][]) => pairs.flatMap(([count, cells]) => Array.from({ length: cells }, () => count));

// Small deterministic PRNG (mulberry32) so the property test is reproducible.
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("densityGrid (T-HEAT-01)", () => {
  it("makes cells of about 300 × 300 m at the city's latitude", () => {
    const sarajevo = 43.8563;
    const { latStep, lngStep } = densityGrid(sarajevo);
    expect(latStep * 111_320).toBeCloseTo(DENSITY_CELL_METERS, 6);
    expect(lngStep * 111_320 * Math.cos((sarajevo * Math.PI) / 180)).toBeCloseTo(DENSITY_CELL_METERS, 6);
    expect(lngStep).toBeGreaterThan(latStep);
    const equator = densityGrid(0);
    expect(equator.lngStep).toBeCloseTo(equator.latStep, 12);
  });
});

describe("densityBreaks (T-HEAT-02)", () => {
  it("returns no classes without cells and ignores counts that are not positive integers", () => {
    expect(densityBreaks([])).toEqual([]);
    expect(densityBreaks([0, -2, 1.5, Number.NaN])).toEqual([]);
    expect(densityBreaks([3, 0, 3])).toEqual([{ min: 3, max: 3 }]);
  });

  it("gives every count its own class when there are few distinct counts", () => {
    // The Sarajevo demo seed: 31 cells with one report, 17 with two, 7 with three, 1 with eleven.
    const seed = repeat([
      [1, 31],
      [2, 17],
      [3, 7],
      [11, 1],
    ]);
    expect(densityBreaks(seed)).toEqual([
      { min: 1, max: 1 },
      { min: 2, max: 2 },
      { min: 3, max: 3 },
      { min: 4, max: 11 },
    ]);
  });

  it("splits a long tail without letting single reports swallow the classes above them", () => {
    const tail = repeat([
      [1, 100],
      [2, 30],
      [3, 15],
      [4, 8],
      [5, 5],
      [7, 3],
      [9, 2],
      [14, 1],
      [30, 1],
    ]);
    expect(densityBreaks(tail)).toEqual([
      { min: 1, max: 1 },
      { min: 2, max: 2 },
      { min: 3, max: 3 },
      { min: 4, max: 5 },
      { min: 6, max: 30 },
    ]);
    expect(densityBreaks(tail, 3)).toEqual([
      { min: 1, max: 1 },
      { min: 2, max: 3 },
      { min: 4, max: 30 },
    ]);
  });

  it("always yields contiguous, non-empty classes that cover every count exactly once", () => {
    const rand = prng(12);
    for (let run = 0; run < 300; run++) {
      const size = 1 + Math.floor(rand() * 80);
      // Skewed like real counts: mostly small, sometimes large.
      const counts = Array.from({ length: size }, () => 1 + Math.floor(rand() ** 3 * 60));
      const maxClasses = 1 + Math.floor(rand() * DENSITY_SHADES);
      const classes = densityBreaks(counts, maxClasses);
      expect(classes.length).toBeGreaterThan(0);
      expect(classes.length).toBeLessThanOrEqual(maxClasses);
      expect(classes[0]!.min).toBe(Math.min(...counts));
      expect(classes.at(-1)!.max).toBe(Math.max(...counts));
      classes.forEach((c, i) => {
        expect(c.min).toBeLessThanOrEqual(c.max);
        if (i > 0) expect(c.min).toBe(classes[i - 1]!.max + 1);
        expect(counts.some((n) => n >= c.min && n <= c.max)).toBe(true);
      });
      for (const n of counts) expect(classes.filter((c) => n >= c.min && n <= c.max)).toHaveLength(1);
    }
  });
});

describe("densityClassOf and densityShade (T-HEAT-02)", () => {
  const classes = [
    { min: 1, max: 1 },
    { min: 2, max: 3 },
    { min: 4, max: 11 },
  ];

  it("finds the class of a count, including both bounds", () => {
    expect([1, 2, 3, 4, 11].map((n) => densityClassOf(n, classes))).toEqual([0, 1, 1, 2, 2]);
    expect(densityClassOf(12, classes)).toBe(-1);
    expect(densityClassOf(0, classes)).toBe(-1);
  });

  it("spreads the classes over the ramp: the busiest is always the darkest shade", () => {
    const shades = (n: number) => Array.from({ length: n }, (_, i) => densityShade(i, n));
    expect(shades(1)).toEqual([2]);
    expect(shades(2)).toEqual([0, 4]);
    expect(shades(3)).toEqual([0, 2, 4]);
    expect(shades(4)).toEqual([0, 1, 3, 4]);
    expect(shades(5)).toEqual([0, 1, 2, 3, 4]);
  });
});
