import { z } from "zod";
import { CATEGORY_GROUPS, REPORT_SEVERITIES, REPORT_STATUSES } from "../enums";
import { authorRefSchema, imageRefSchema, institutionRefSchema, isoDateTime } from "./common";

export const categoryRefSchema = z
  .strictObject({
    id: z.uuid(),
    slug: z.string(),
    name: z.string(),
    iconKey: z.string(),
    group: z.enum(CATEGORY_GROUPS),
  })
  .meta({ id: "CategoryRef" });
export type CategoryRef = z.infer<typeof categoryRefSchema>;

export const reportCardSchema = z
  .strictObject({
    id: z.uuid(),
    number: z.int().positive(),
    ref: z.string(),
    title: z.string(),
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    category: categoryRefSchema,
    status: z.enum(REPORT_STATUSES),
    statusChangedAt: isoDateTime,
    severity: z.enum(REPORT_SEVERITIES),
    location: z.strictObject({
      lat: z.number(),
      lng: z.number(),
      addressText: z.string().nullable(),
      adminUnit: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(),
    }),
    coverImage: imageRefSchema.nullable(),
    imageCount: z.int().min(0),
    support: z.strictObject({ up: z.int().min(0), down: z.int().min(0), net: z.int() }),
    myVote: z.union([z.literal(1), z.literal(-1)]).nullable(),
    commentCount: z.int().min(0),
    followerCount: z.int().min(0),
    isSaved: z.boolean().nullable(),
    isFollowing: z.boolean().nullable(),
    author: authorRefSchema,
    assignment: z
      .strictObject({ institution: institutionRefSchema, department: z.strictObject({ name: z.string() }).nullable() })
      .nullable(),
    createdAt: isoDateTime,
    resolvedAt: isoDateTime.nullable(),
    isDemo: z.boolean(),
    distanceMeters: z.number().optional(),
  })
  .meta({ id: "ReportCard" });
export type ReportCard = z.infer<typeof reportCardSchema>;
