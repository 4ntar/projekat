// Point → administrative unit suggestion (docs/DATABASE_DESIGN.md §11). Units have no boundaries
// yet (licensing), so the suggestion is the nearest active unit centre within 1.5 km, else none.
// Citizens and staff can correct it later.
import type { DbClient } from "../../core/db/database.ts";
import { haversineMeters, type LatLng } from "../../core/geo/geo.ts";

export const UNIT_SUGGESTION_MAX_METERS = 1500;

export interface UnitSuggestion {
  id: string;
  name: string;
  distanceMeters: number;
}

export async function suggestAdminUnit(db: DbClient, cityId: string, point: LatLng): Promise<UnitSuggestion | null> {
  const units = await db.administrativeUnit.findMany({
    where: { cityId, isActive: true, centerLat: { not: null }, centerLng: { not: null } },
    select: { id: true, name: true, centerLat: true, centerLng: true },
  });
  let best: UnitSuggestion | null = null;
  for (const u of units) {
    const distanceMeters = haversineMeters(point, { lat: u.centerLat!, lng: u.centerLng! });
    if (distanceMeters <= UNIT_SUGGESTION_MAX_METERS && (!best || distanceMeters < best.distanceMeters)) {
      best = { id: u.id, name: u.name, distanceMeters };
    }
  }
  return best;
}
