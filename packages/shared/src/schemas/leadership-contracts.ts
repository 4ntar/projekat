// The city overview for city and municipal leadership (Phase 14.5, docs/API_DESIGN.md §5.20, ADR 027). Read-only,
// with the KPI definitions of ARCHITECTURE §10.3; every number comes from a DB query.
import { z } from "zod";
import { LEADERSHIP_RANGES } from "../constants";
import { INITIATIVE_STATUSES, INSTITUTION_TYPES } from "../enums";
import { ANALYTICS_INTERVALS } from "./analytics-contracts";
import { isoDateTime } from "./common";
import { categoryRefSchema } from "./reports";

export const leadershipOverviewQuerySchema = z.strictObject({
  range: z.enum(LEADERSHIP_RANGES).default("30d"),
  /** A municipality of the city (an administrative unit of type MUNICIPALITY); the whole city when left out. */
  unit: z.uuid().optional(),
  /** "city" asks for the whole city even when the leader belongs to a municipality (whose own municipality is the default). */
  scope: z.enum(["city"]).optional(),
});
export type LeadershipOverviewQuery = z.input<typeof leadershipOverviewQuerySchema>;

/** A median in hours with its N; the value is null below KPI_MIN_N. */
const median = z.strictObject({ value: z.number().nullable(), n: z.int().min(0) });
const unitRef = z.strictObject({ id: z.uuid(), name: z.string() });

export const leadershipOverviewSchema = z
  .strictObject({
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    period: z.strictObject({ from: isoDateTime, to: isoDateTime, preset: z.enum(LEADERSHIP_RANGES) }),
    timezone: z.string(),
    /** The municipality the numbers are limited to; null for the whole city. */
    unit: unitRef.nullable(),
    /** The city's municipalities, for the filter (empty when the city has none). */
    units: z.array(unitRef),
    kpis: z.strictObject({
      /** Snapshots now. */
      open: z.int().min(0),
      overdue: z.int().min(0),
      unassigned: z.int().min(0),
      /** In the period. */
      created: z.int().min(0),
      resolved: z.int().min(0),
      medianFirstResponseHours: median,
      medianResolutionHours: median,
      /** Of the resolutions recorded in the period, the share later reopened; null below KPI_MIN_N resolutions. */
      reopenRate: z.strictObject({ value: z.number().min(0).max(1).nullable(), resolutions: z.int().min(0), reopened: z.int().min(0) }),
      /** Of the answers to „Je li riješeno?" given in the period, the share confirming; null below KPI_MIN_N answers. */
      satisfaction: z.strictObject({ value: z.number().min(0).max(1).nullable(), confirmed: z.int().min(0), answers: z.int().min(0) }),
    }),
    /** Every active institution of the city, by name (never ranked). */
    institutions: z.array(
      z.strictObject({
        slug: z.string(),
        name: z.string(),
        type: z.enum(INSTITUTION_TYPES),
        open: z.int().min(0),
        overdue: z.int().min(0),
        resolved: z.int().min(0),
        medianResolutionHours: median,
      }),
    ),
    /** Reports by area: the municipalities (or top-level areas), or the chosen municipality's own areas. */
    areas: z.array(z.strictObject({ unit: unitRef.nullable(), created: z.int().min(0), open: z.int().min(0) })),
    /** The categories with the most reports created in the period (at most eight). */
    categories: z.array(z.strictObject({ category: categoryRefSchema, created: z.int().min(0) })),
    trend: z.strictObject({
      interval: z.enum(ANALYTICS_INTERVALS),
      points: z.array(z.strictObject({ bucket: z.iso.date(), created: z.int().min(0), resolved: z.int().min(0) })),
    }),
    /** Citizen initiatives an institution of the city endorsed, newest endorsement first (at most six, whole city). */
    endorsedInitiatives: z.array(
      z.strictObject({
        id: z.uuid(),
        title: z.string(),
        status: z.enum(INITIATIVE_STATUSES),
        endorsedBy: z.strictObject({ slug: z.string(), name: z.string() }),
        endorsedAt: isoDateTime,
      }),
    ),
  })
  .meta({ id: "LeadershipOverview" });
export type LeadershipOverview = z.infer<typeof leadershipOverviewSchema>;
