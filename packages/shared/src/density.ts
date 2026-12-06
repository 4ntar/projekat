// Problem heat map (Phase 12.2, ARCHITECTURE §10.3 "Geographic concentration"): a fixed grid of
// cells of about 300 × 300 m and the class breaks of its legend. Pure functions, used by the API
// (grid) and the web (legend and shades).

/** Side of a grid cell in metres. */
export const DENSITY_CELL_METERS = 300;
/** At most this many cells are returned, busiest first (the response says when more exist). */
export const DENSITY_CELL_CAP = 2000;
/** The sequential ramp has this many shades; a legend never has more classes. */
export const DENSITY_SHADES = 5;

const METERS_PER_DEGREE_LAT = 111_320;

/**
 * Grid steps in degrees for a city. Cells are `floor(lat / latStep)` × `floor(lng / lngStep)`; the
 * longitude step is widened by 1 / cos(latitude of the city centre) so cells are about square there.
 */
export function densityGrid(centerLat: number): { latStep: number; lngStep: number } {
  const latStep = DENSITY_CELL_METERS / METERS_PER_DEGREE_LAT;
  return { latStep, lngStep: latStep / Math.cos((centerLat * Math.PI) / 180) };
}

/** One legend class: cells with `min ≤ count ≤ max` reports. */
export interface DensityClass {
  min: number;
  max: number;
}

/**
 * Legend classes for cell counts, at most `maxClasses`, contiguous and ending at the largest count.
 * With few distinct counts every count gets its own class. Otherwise each class takes about an equal
 * share of the cells that are left, and equal counts always stay in one class, so a long tail of
 * single reports cannot swallow the classes above it.
 */
export function densityBreaks(counts: readonly number[], maxClasses: number = DENSITY_SHADES): DensityClass[] {
  const sorted = counts.filter((n) => Number.isInteger(n) && n > 0).sort((a, b) => a - b);
  if (!sorted.length || maxClasses < 1) return [];
  let rest = sorted;
  const uppers: number[] = [];
  while (rest.length) {
    const left = maxClasses - uppers.length;
    const distinct = [...new Set(rest)];
    if (distinct.length <= left) {
      uppers.push(...distinct);
      break;
    }
    const upper = rest[Math.ceil(rest.length / left) - 1]!;
    uppers.push(upper);
    rest = rest.filter((n) => n > upper);
  }
  return uppers.map((max, i) => ({ min: i === 0 ? sorted[0]! : uppers[i - 1]! + 1, max }));
}

/** Index of the class a count falls in, or -1 when it falls in none. */
export function densityClassOf(count: number, classes: readonly DensityClass[]): number {
  return classes.findIndex((c) => count >= c.min && count <= c.max);
}

/**
 * Shade (0 = lightest … DENSITY_SHADES − 1 = darkest) for a class. The classes spread evenly over the
 * ramp, so the busiest class is always the darkest shade and a single class takes the middle one.
 */
export function densityShade(classIndex: number, classCount: number): number {
  if (classCount <= 1) return Math.floor(DENSITY_SHADES / 2);
  return Math.round((classIndex * (DENSITY_SHADES - 1)) / (classCount - 1));
}
