// Small spherical helpers (docs/ARCHITECTURE.md §12): bbox checks and haversine distances on
// plain latitude/longitude columns. Good enough for city-sized areas; PostGIS is the upgrade path.
import { Prisma } from "../../generated/prisma/client.ts";

export const EARTH_RADIUS_M = 6_371_008.8;
const RAD = Math.PI / 180;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Bbox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * RAD;
  const dLng = (b.lng - a.lng) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const inBbox = (p: LatLng, b: Bbox): boolean =>
  p.lat >= b.minLat && p.lat <= b.maxLat && p.lng >= b.minLng && p.lng <= b.maxLng;

/** A bbox that contains the circle of `radiusM` around `center` (prefilter for indexed range scans). */
export function bboxAround(center: LatLng, radiusM: number): Bbox {
  const dLat = (radiusM / EARTH_RADIUS_M) / RAD;
  const cos = Math.max(0.01, Math.cos(center.lat * RAD));
  const dLng = dLat / cos;
  return { minLat: center.lat - dLat, maxLat: center.lat + dLat, minLng: center.lng - dLng, maxLng: center.lng + dLng };
}

/** SQL expression for the haversine distance in metres between a row's columns and a point. */
export function distanceSql(latColumn: Prisma.Sql, lngColumn: Prisma.Sql, p: LatLng): Prisma.Sql {
  return Prisma.sql`(2 * ${EARTH_RADIUS_M}::float8 * asin(least(1, sqrt(
    power(sin(radians(${latColumn} - ${p.lat}::float8) / 2), 2) +
    cos(radians(${p.lat}::float8)) * cos(radians(${latColumn})) * power(sin(radians(${lngColumn} - ${p.lng}::float8) / 2), 2)
  ))))`;
}
