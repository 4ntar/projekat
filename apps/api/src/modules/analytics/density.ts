// Problem heat map (Phase 12.2): visible, non-duplicate reports counted per cell of a fixed grid of
// about 300 × 300 m (ARCHITECTURE §10.3 "Geographic concentration"). `floor(lat / step)` grouping
// keeps it PostGIS-ready (§12: ST_SnapToGrid later, same contract). Tagged templates only.
import { densityGrid, type ReportStatus } from "@mojgrad/shared";
import type { DbClient } from "../../core/db/database.ts";
import { Prisma } from "../../generated/prisma/client.ts";

export interface DensityInput {
  cityId: string;
  centerLat: number;
  /** Created in [from, to); null = no bound. */
  from: Date | null;
  to: Date | null;
  statuses: ReportStatus[] | null;
  categoryIds: string[] | null;
  cap: number;
}

export interface DensityRow {
  row: number;
  col: number;
  count: number;
  topCategoryId: string;
  topCategoryCount: number;
  unitId: string | null;
  address: string | null;
}

interface RawRow {
  gy: number;
  gx: number;
  n: number;
  top_category: string;
  top_category_n: number;
  top_unit: string | null;
  top_address: string | null;
  cell_count: bigint;
  total: bigint;
}

export async function queryDensity(db: DbClient, input: DensityInput): Promise<{ rows: DensityRow[]; cellCount: number; total: number }> {
  const { latStep, lngStep } = densityGrid(input.centerLat);
  const where: Prisma.Sql[] = [
    Prisma.sql`r.city_id = ${input.cityId}::uuid`,
    Prisma.sql`r.content_state = 'VISIBLE'`,
    Prisma.sql`r.deleted_at IS NULL`,
    // The same problem reported twice is one problem.
    Prisma.sql`r.status <> 'DUPLICATE'`,
  ];
  if (input.statuses) where.push(Prisma.sql`r.status = ANY(${input.statuses}::"ReportStatus"[])`);
  if (input.categoryIds) where.push(Prisma.sql`r.category_id = ANY(${input.categoryIds}::uuid[])`);
  if (input.from) where.push(Prisma.sql`r.created_at >= ${input.from}`);
  if (input.to) where.push(Prisma.sql`r.created_at < ${input.to}`);
  // Window totals are computed before LIMIT, so they cover the cells beyond the cap too.
  // Ties for the main category, unit or address go to the smallest value, so the answer is stable.
  // The address is the one reporters gave most often (public on their report cards): a hint where the cell is.
  const raw = await db.$queryRaw<RawRow[]>`
    WITH pts AS (
      SELECT floor(r.latitude / ${latStep}::float8)::int AS gy,
             floor(r.longitude / ${lngStep}::float8)::int AS gx,
             r.category_id, r.admin_unit_id, nullif(btrim(r.address_text), '') AS address
      FROM reports r
      WHERE ${Prisma.join(where, " AND ")}
    ),
    cells AS (SELECT gy, gx, count(*)::int AS n FROM pts GROUP BY gy, gx),
    top_category AS (
      SELECT DISTINCT ON (gy, gx) gy, gx, category_id, n
      FROM (SELECT gy, gx, category_id, count(*)::int AS n FROM pts GROUP BY gy, gx, category_id) x
      ORDER BY gy, gx, n DESC, category_id
    ),
    top_unit AS (
      SELECT DISTINCT ON (gy, gx) gy, gx, admin_unit_id
      FROM (SELECT gy, gx, admin_unit_id, count(*) AS n FROM pts WHERE admin_unit_id IS NOT NULL GROUP BY gy, gx, admin_unit_id) x
      ORDER BY gy, gx, n DESC, admin_unit_id
    ),
    top_address AS (
      SELECT DISTINCT ON (gy, gx) gy, gx, address
      FROM (SELECT gy, gx, address, count(*) AS n FROM pts WHERE address IS NOT NULL GROUP BY gy, gx, address) x
      ORDER BY gy, gx, n DESC, address
    )
    SELECT c.gy, c.gx, c.n, tc.category_id AS top_category, tc.n AS top_category_n, tu.admin_unit_id AS top_unit,
           ta.address AS top_address, count(*) OVER () AS cell_count, sum(c.n) OVER () AS total
    FROM cells c
    JOIN top_category tc USING (gy, gx)
    LEFT JOIN top_unit tu USING (gy, gx)
    LEFT JOIN top_address ta USING (gy, gx)
    ORDER BY c.n DESC, c.gy, c.gx
    LIMIT ${input.cap}`;
  return {
    rows: raw.map((r) => ({
      row: r.gy,
      col: r.gx,
      count: r.n,
      topCategoryId: r.top_category,
      topCategoryCount: r.top_category_n,
      unitId: r.top_unit,
      address: r.top_address,
    })),
    cellCount: Number(raw[0]?.cell_count ?? 0),
    total: Number(raw[0]?.total ?? 0),
  };
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Cell bounds in degrees, from the same grid steps the query used. */
export function cellBounds(row: number, col: number, centerLat: number) {
  const { latStep, lngStep } = densityGrid(centerLat);
  return { south: round6(row * latStep), west: round6(col * lngStep), north: round6((row + 1) * latStep), east: round6((col + 1) * lngStep) };
}
