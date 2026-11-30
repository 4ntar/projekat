// Report list queries in SQL (docs/DATABASE_DESIGN.md §6.1): feed with keyset pagination, similar
// reports and map points. Only tagged templates (Prisma.sql), never string-built SQL. They return
// ids and sort keys; the card read model then loads the page in a fixed number of queries.
import { ACTIVE_STATUSES, FEEDBACK_WINDOW_DAYS, LIMITS, type CategoryGroup, type ReportSort, type ReportStatus } from "@mojgrad/shared";
import type { DbClient } from "../../core/db/database.ts";
import { bboxAround, distanceSql, type Bbox, type LatLng } from "../../core/geo/geo.ts";
import { DAY_MS } from "../../core/time/clock.ts";
import { Prisma } from "../../generated/prisma/client.ts";
import type { CursorKey } from "./reports.cursor.ts";

/** Fuzzy fallback for search: trigram word similarity between the query and the text. */
const WORD_SIMILARITY_MIN = 0.6;

export interface ListFilters {
  cityId: string;
  timezone: string;
  statuses: ReportStatus[] | null;
  categoryIds: string[] | null;
  groups: CategoryGroup[] | null;
  /** YYYY-MM-DD, inclusive, in the city's time zone. */
  from: string | null;
  to: string | null;
}

export interface FeedInput extends ListFilters {
  /** Normalised query (normalizeForSearch) and its terms. */
  search: { normalized: string; terms: string[] } | null;
  near: LatLng | null;
  radiusMeters: number;
  sort: ReportSort;
  after: { key: CursorKey<ReportSort>; id: string } | null;
  limit: number;
}

export interface FeedRow {
  id: string;
  created_at: Date;
  resolved_at: Date | null;
  upvote_count: number;
  downvote_count: number;
  dist: number | null;
}

const col = {
  lat: Prisma.sql`r.latitude`,
  lng: Prisma.sql`r.longitude`,
};

function filterConditions(f: ListFilters): Prisma.Sql[] {
  const where: Prisma.Sql[] = [Prisma.sql`r.city_id = ${f.cityId}::uuid`, Prisma.sql`r.content_state = 'VISIBLE'`];
  if (f.statuses) where.push(Prisma.sql`r.status = ANY(${f.statuses}::"ReportStatus"[])`);
  if (f.categoryIds) where.push(Prisma.sql`r.category_id = ANY(${f.categoryIds}::uuid[])`);
  if (f.groups) where.push(Prisma.sql`r.category_id IN (SELECT c.id FROM categories c WHERE c."group" = ANY(${f.groups}::"CategoryGroup"[]))`);
  if (f.from) where.push(Prisma.sql`r.created_at >= ((${f.from}::date)::timestamp AT TIME ZONE ${f.timezone})`);
  if (f.to) where.push(Prisma.sql`r.created_at < (((${f.to}::date) + 1)::timestamp AT TIME ZONE ${f.timezone})`);
  return where;
}

function withinRadius(center: LatLng, radiusMeters: number): Prisma.Sql[] {
  const box = bboxAround(center, radiusMeters);
  return [
    Prisma.sql`r.latitude BETWEEN ${box.minLat} AND ${box.maxLat}`,
    Prisma.sql`r.longitude BETWEEN ${box.minLng} AND ${box.maxLng}`,
    Prisma.sql`${distanceSql(col.lat, col.lng, center)} <= ${radiusMeters}`,
  ];
}

const and = (parts: Prisma.Sql[]) => Prisma.join(parts, " AND ");

export async function queryFeed(db: DbClient, input: FeedInput): Promise<FeedRow[]> {
  const where = filterConditions(input);
  if (input.search) {
    const all = and(input.search.terms.map((t) => Prisma.sql`r.search_text ILIKE ${`%${t}%`}`));
    // `<%` is the indexable form of word_similarity (GIN trigram index, BitmapOr with the ILIKE branch);
    // the explicit >= check keeps our threshold exact whatever pg_trgm.word_similarity_threshold says.
    // At 100k reports this took a city-wide search from ~600 ms to ~65 ms (docs/PERFORMANCE.md).
    const normalized = input.search.normalized;
    where.push(
      Prisma.sql`((${all}) OR (${normalized} <% r.search_text AND word_similarity(${normalized}, r.search_text) >= ${WORD_SIMILARITY_MIN}))`,
    );
  }
  const dist = input.near ? distanceSql(col.lat, col.lng, input.near) : Prisma.sql`NULL::float8`;
  if (input.near) where.push(...withinRadius(input.near, input.radiusMeters));

  let order: Prisma.Sql;
  const after = input.after;
  switch (input.sort) {
    case "newest": {
      order = Prisma.sql`r.created_at DESC, r.id DESC`;
      if (after) where.push(Prisma.sql`(r.created_at, r.id) < (${new Date((after.key as CursorKey<"newest">)[0])}::timestamptz, ${after.id}::uuid)`);
      break;
    }
    case "recently_resolved": {
      where.push(Prisma.sql`r.resolved_at IS NOT NULL`);
      order = Prisma.sql`r.resolved_at DESC, r.id DESC`;
      if (after) where.push(Prisma.sql`(r.resolved_at, r.id) < (${new Date((after.key as CursorKey<"recently_resolved">)[0])}::timestamptz, ${after.id}::uuid)`);
      break;
    }
    case "most_supported": {
      order = Prisma.sql`(r.upvote_count - r.downvote_count) DESC, r.upvote_count DESC, r.created_at DESC, r.id DESC`;
      if (after) {
        const [net, up, ts] = after.key as CursorKey<"most_supported">;
        where.push(
          Prisma.sql`((r.upvote_count - r.downvote_count), r.upvote_count, r.created_at, r.id) < (${net}::int, ${up}::int, ${new Date(ts)}::timestamptz, ${after.id}::uuid)`,
        );
      }
      break;
    }
    case "nearby": {
      order = Prisma.sql`dist ASC, r.id ASC`;
      if (after) where.push(Prisma.sql`(${dist}, r.id) > (${(after.key as CursorKey<"nearby">)[0]}::float8, ${after.id}::uuid)`);
      break;
    }
  }

  return db.$queryRaw<FeedRow[]>`
    SELECT r.id, r.created_at, r.resolved_at, r.upvote_count, r.downvote_count, ${dist} AS dist
    FROM reports r
    WHERE ${and(where)}
    ORDER BY ${order}
    LIMIT ${input.limit + 1}`;
}

export interface SimilarCandidate {
  id: string;
  dist: number;
  sim: number;
  same_category: boolean;
}

/** Open or recently resolved reports of the same category family within the similarity radius. */
export async function querySimilarCandidates(
  db: DbClient,
  input: { cityId: string; categoryId: string; group: CategoryGroup; point: LatLng; text: string | null; now: Date },
): Promise<SimilarCandidate[]> {
  const radius = LIMITS.similarRadiusMeters;
  const dist = distanceSql(col.lat, col.lng, input.point);
  const sim = input.text ? Prisma.sql`similarity(r.search_text, ${input.text})` : Prisma.sql`0::real`;
  const resolvedSince = new Date(input.now.getTime() - FEEDBACK_WINDOW_DAYS * DAY_MS);
  const where = [
    Prisma.sql`r.city_id = ${input.cityId}::uuid`,
    Prisma.sql`r.content_state = 'VISIBLE'`,
    Prisma.sql`r.category_id IN (SELECT c.id FROM categories c WHERE c."group" = ${input.group}::"CategoryGroup")`,
    Prisma.sql`(r.status = ANY(${[...ACTIVE_STATUSES]}::"ReportStatus"[]) OR (r.status = 'RESOLVED' AND r.resolved_at >= ${resolvedSince}))`,
    ...withinRadius(input.point, radius),
  ];
  return db.$queryRaw<SimilarCandidate[]>`
    SELECT r.id, ${dist} AS dist, ${sim}::float8 AS sim, (r.category_id = ${input.categoryId}::uuid) AS same_category
    FROM reports r
    WHERE ${and(where)}
    ORDER BY dist ASC, r.id ASC
    LIMIT 50`;
}

export interface MapRow {
  id: string;
  number: number;
  latitude: number;
  longitude: number;
  status: ReportStatus;
  category_id: string;
  net: number;
  title: string;
}

/** Newest first, so a truncated answer keeps the most recent reports. */
export async function queryMapPoints(db: DbClient, filters: ListFilters, bbox: Bbox, cap: number): Promise<{ rows: MapRow[]; total: number }> {
  const where = and([
    ...filterConditions(filters),
    Prisma.sql`r.latitude BETWEEN ${bbox.minLat} AND ${bbox.maxLat}`,
    Prisma.sql`r.longitude BETWEEN ${bbox.minLng} AND ${bbox.maxLng}`,
  ]);
  const rows = await db.$queryRaw<MapRow[]>`
    SELECT r.id, r.number, r.latitude, r.longitude, r.status::text AS status, r.category_id,
           (r.upvote_count - r.downvote_count) AS net, r.title
    FROM reports r
    WHERE ${where}
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT ${cap + 1}`;
  if (rows.length <= cap) return { rows, total: rows.length };
  const [count] = await db.$queryRaw<{ total: bigint }[]>`SELECT count(*) AS total FROM reports r WHERE ${where}`;
  return { rows: rows.slice(0, cap), total: Number(count?.total ?? rows.length) };
}
