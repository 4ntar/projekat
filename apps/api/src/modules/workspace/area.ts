// A staff member's area in a city (Phase 15.2, docs/ARCHITECTURE.md §10.6): the jurisdiction units of their
// institutions there and every unit below them. Reports carry their unit (`admin_unit_id`), so "in the area" is a
// plain `IN` list; the units have no boundaries.
import type { Actor } from "../../core/auth/actor.ts";
import type { DbClient } from "../../core/db/database.ts";
import { topUnits, unitSubtree } from "../admin-units/areas.ts";

export interface StaffArea {
  /** The area's top units, by the city's unit order: „Centar", not also its local communities. */
  units: { id: string; name: string }[];
  /** Every unit inside the area. */
  unitIds: string[];
  /** The actor's institutions in the city: their assigned reports count as theirs wherever they are. */
  institutionIds: string[];
}

/**
 * Null when the actor has no staff membership in the city, or when one of their institutions there has no
 * jurisdiction: a city-wide body's area is the whole city.
 */
export async function staffArea(db: DbClient, actor: Actor, cityId: string): Promise<StaffArea | null> {
  const institutionIds = [...new Set(actor.memberships.filter((m) => m.cityId === cityId).map((m) => m.institutionId))];
  if (!institutionIds.length) return null;
  const [units, jurisdictions] = await Promise.all([
    db.administrativeUnit.findMany({
      where: { cityId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, parentId: true },
    }),
    db.institutionJurisdiction.findMany({
      where: { institutionId: { in: institutionIds }, adminUnit: { cityId, isActive: true } },
      select: { institutionId: true, adminUnitId: true },
    }),
  ]);
  const covered = new Set(jurisdictions.map((j) => j.institutionId));
  if (institutionIds.some((id) => !covered.has(id))) return null;
  const rootIds = jurisdictions.map((j) => j.adminUnitId);
  return {
    units: topUnits(units, rootIds).map((u) => ({ id: u.id, name: u.name })),
    unitIds: unitSubtree(units, rootIds),
    institutionIds,
  };
}

/** Prisma filter: in the area, or assigned to one of the actor's institutions. */
export const inAreaOrAssigned = (area: StaffArea) => ({
  OR: [{ adminUnitId: { in: area.unitIds } }, { assignments: { some: { endedAt: null, institutionId: { in: area.institutionIds } } } }],
});
