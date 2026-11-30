// Public city analytics (docs/API_DESIGN.md §5.11, §6.7; KPI definitions in ARCHITECTURE.md §10.3).
import { z } from "zod";
import { categoryRefSchema } from "./reports";

export const ANALYTICS_RANGES = ["7d", "30d", "90d", "365d", "custom"] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];
export const ANALYTICS_INTERVALS = ["day", "week", "month"] as const;
export type AnalyticsInterval = (typeof ANALYTICS_INTERVALS)[number];

export const analyticsQuerySchema = z
  .strictObject({
    range: z.enum(ANALYTICS_RANGES).default("30d"),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
  })
  .refine((q) => q.range !== "custom" || (q.from && q.to && q.from <= q.to), { message: "Za prilagođeni period pošalji ispravne datume od i do.", path: ["from"] });
export type AnalyticsQuery = z.input<typeof analyticsQuerySchema>;

export const timeseriesQuerySchema = z
  .strictObject({
    range: z.enum(ANALYTICS_RANGES).default("30d"),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    interval: z.enum(ANALYTICS_INTERVALS).optional(),
  })
  .refine((q) => q.range !== "custom" || (q.from && q.to && q.from <= q.to), { message: "Za prilagođeni period pošalji ispravne datume od i do.", path: ["from"] });

const period = z.strictObject({ from: z.string(), to: z.string(), preset: z.enum(ANALYTICS_RANGES) });
const trend = z.strictObject({ value: z.int().min(0), previous: z.int().min(0).nullable(), deltaPct: z.number().nullable() });

export const analyticsSummarySchema = z
  .strictObject({
    period,
    timezone: z.string(),
    methodologyVersion: z.string(),
    kpis: z.strictObject({
      totalReported: trend,
      active: z.strictObject({ value: z.int().min(0) }),
      inProgress: z.strictObject({ value: z.int().min(0) }),
      resolvedInPeriod: trend,
      resolutionRate: z.strictObject({
        value: z.number().min(0).max(1).nullable(),
        resolved: z.int().min(0),
        valid: z.int().min(0),
        rejected: z.int().min(0),
        duplicate: z.int().min(0),
      }),
      avgResolutionHours: z.strictObject({ value: z.number().nullable(), n: z.int().min(0) }),
      medianResolutionHours: z.strictObject({ value: z.number().nullable(), n: z.int().min(0) }),
    }),
    sufficiency: z.strictObject({ cohortSize: z.int().min(0), sufficient: z.boolean() }),
  })
  .meta({ id: "AnalyticsSummary" });
export type AnalyticsSummary = z.infer<typeof analyticsSummarySchema>;

export const timeseriesSchema = z
  .strictObject({
    period,
    interval: z.enum(ANALYTICS_INTERVALS),
    points: z.array(z.strictObject({ bucket: z.iso.date(), created: z.int().min(0), resolved: z.int().min(0) })),
  })
  .meta({ id: "AnalyticsTimeseries" });
export type AnalyticsTimeseries = z.infer<typeof timeseriesSchema>;

export const categoryBreakdownSchema = z
  .strictObject({
    period,
    total: z.int().min(0),
    items: z.array(z.strictObject({ category: categoryRefSchema, count: z.int().min(0), share: z.number().min(0).max(1) })),
  })
  .meta({ id: "AnalyticsCategories" });
export type CategoryBreakdown = z.infer<typeof categoryBreakdownSchema>;

export const areaBreakdownSchema = z
  .strictObject({
    period,
    total: z.int().min(0),
    items: z.array(
      z.strictObject({ unit: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(), count: z.int().min(0), share: z.number().min(0).max(1) }),
    ),
  })
  .meta({ id: "AnalyticsAreas" });
export type AreaBreakdown = z.infer<typeof areaBreakdownSchema>;

/** Status mix of the cohort in four public groups (donut). */
export const STATUS_GROUP_KEYS = ["open", "resolved", "progress", "closed"] as const;
export const statusMixSchema = z
  .strictObject({
    period,
    total: z.int().min(0),
    items: z.array(z.strictObject({ group: z.enum(STATUS_GROUP_KEYS), count: z.int().min(0), share: z.number().min(0).max(1) })),
  })
  .meta({ id: "AnalyticsStatusMix" });
export type StatusMix = z.infer<typeof statusMixSchema>;
