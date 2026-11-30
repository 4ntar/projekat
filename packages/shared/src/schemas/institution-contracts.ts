// Institution profiles (docs/API_DESIGN.md §5.6, PROJECT_SPEC Addendum A).
import { z } from "zod";
import { ADMIN_UNIT_TYPES, INSTITUTION_TYPES, INSTITUTION_VERIFICATIONS } from "../enums";
import { categoryRefSchema } from "./reports";

export const institutionsQuerySchema = z.strictObject({
  city: z.string().min(1).max(60).optional(),
  type: z.enum(INSTITUTION_TYPES).optional(),
});

export const institutionListItemSchema = z
  .strictObject({
    slug: z.string(),
    name: z.string(),
    shortName: z.string().nullable(),
    type: z.enum(INSTITUTION_TYPES),
    verification: z.enum(INSTITUTION_VERIFICATIONS),
    logoUrl: z.string().nullable(),
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    isCoordinator: z.boolean(),
    assignedOpen: z.int().min(0),
  })
  .meta({ id: "InstitutionListItem" });
export type InstitutionListItem = z.infer<typeof institutionListItemSchema>;

export const institutionStatsSchema = z.strictObject({
  assignedOpen: z.int().min(0),
  resolvedTotal: z.int().min(0),
  medianFirstResponseHours: z.number().nullable(),
  medianResolutionHours: z.number().nullable(),
  reopenRate: z.number().min(0).max(1).nullable(),
  /** Resolved reports the medians are based on; medians are null when n < 5. */
  n: z.int().min(0),
});

export const institutionProfileSchema = z
  .strictObject({
    slug: z.string(),
    name: z.string(),
    shortName: z.string().nullable(),
    type: z.enum(INSTITUTION_TYPES),
    verification: z.enum(INSTITUTION_VERIFICATIONS),
    description: z.string().nullable(),
    logoUrl: z.string().nullable(),
    websiteUrl: z.string().nullable(),
    publicEmail: z.string().nullable(),
    publicPhone: z.string().nullable(),
    emergencyPhone: z.string().nullable(),
    address: z.string().nullable(),
    workingHours: z.string().nullable(),
    isCoordinator: z.boolean(),
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    /** Empty means the whole city. */
    jurisdiction: z.array(z.strictObject({ id: z.uuid(), name: z.string(), type: z.enum(ADMIN_UNIT_TYPES) })),
    categories: z.array(categoryRefSchema),
    departments: z.array(z.strictObject({ id: z.uuid(), name: z.string(), description: z.string().nullable() })),
    stats: institutionStatsSchema,
  })
  .meta({ id: "InstitutionProfile" });
export type InstitutionProfile = z.infer<typeof institutionProfileSchema>;
