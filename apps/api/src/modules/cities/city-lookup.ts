// City lookups shared by modules that take a public city slug (reports, geocoding).
import type { DbClient } from "../../core/db/database.ts";
import type { Bbox } from "../../core/geo/geo.ts";

export interface CityContext {
  id: string;
  slug: string;
  name: string;
  code: string;
  timezone: string;
  bbox: Bbox;
}

const citySelect = {
  id: true,
  slug: true,
  name: true,
  code: true,
  timezone: true,
  bboxMinLat: true,
  bboxMinLng: true,
  bboxMaxLat: true,
  bboxMaxLng: true,
} as const;

type CityRow = { id: string; slug: string; name: string; code: string; timezone: string; bboxMinLat: number; bboxMinLng: number; bboxMaxLat: number; bboxMaxLng: number };

const toContext = (c: CityRow): CityContext => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  code: c.code,
  timezone: c.timezone,
  bbox: { minLat: c.bboxMinLat, minLng: c.bboxMinLng, maxLat: c.bboxMaxLat, maxLng: c.bboxMaxLng },
});

export async function findActiveCity(db: DbClient, slug: string): Promise<CityContext | null> {
  const city = await db.city.findFirst({ where: { slug, isActive: true }, select: citySelect });
  return city ? toContext(city) : null;
}

export async function findCityById(db: DbClient, id: string): Promise<CityContext | null> {
  const city = await db.city.findUnique({ where: { id }, select: citySelect });
  return city ? toContext(city) : null;
}

export async function listActiveCities(db: DbClient): Promise<CityContext[]> {
  const cities = await db.city.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: citySelect });
  return cities.map(toContext);
}
