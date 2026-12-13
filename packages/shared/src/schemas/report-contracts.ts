// Phase 3 contracts: reports, uploads, feed, similar reports, map points, geocoding
// (docs/API_DESIGN.md §5.7, §5.9, §6). Used by API validation/OpenAPI and by web forms/types.
import { z } from "zod";
import { LIMITS } from "../constants";
import { CATEGORY_GROUPS, CONTENT_STATES, IMAGE_KINDS, REPORT_STATUSES } from "../enums";
import { imageRefSchema, institutionRefSchema, isoDateTime } from "./common";
import { reportCardSchema } from "./reports";

const csvList = <T extends z.ZodType<unknown, string>>(item: T) =>
  z
    .string()
    .transform((s) =>
      s
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    )
    .pipe(z.array(item).max(20));

export const REPORT_SORTS = ["newest", "most_supported", "nearby", "recently_resolved"] as const;
export type ReportSort = (typeof REPORT_SORTS)[number];

/** `POST /uploads/images` response. The image stays PENDING until a report attaches it. */
export const uploadedImageSchema = z
  .strictObject({
    imageId: z.uuid(),
    kind: z.enum(IMAGE_KINDS),
    urls: imageRefSchema.shape.urls,
    width: z.int().positive(),
    height: z.int().positive(),
    placeholder: z.string(),
    expiresAt: isoDateTime.nullable(),
  })
  .meta({ id: "UploadedImage" });
export type UploadedImage = z.infer<typeof uploadedImageSchema>;

export const uploadQuerySchema = z.strictObject({ kind: z.enum(IMAGE_KINDS).default("EVIDENCE") });

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const reportTitle = z.string().trim().min(LIMITS.reportTitle.min).max(LIMITS.reportTitle.max);
const reportDescription = z.string().trim().min(LIMITS.reportDescription.min).max(LIMITS.reportDescription.max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => (s === "" ? null : s))
    .nullable()
    .optional();

export const createReportBodySchema = z.strictObject({
  clientSubmissionId: z.uuid(),
  citySlug: z.string().min(1).max(60),
  categoryId: z.uuid(),
  title: reportTitle,
  description: reportDescription,
  latitude,
  longitude,
  addressText: optionalText(LIMITS.addressText.max),
  locationNote: optionalText(LIMITS.locationNote.max),
  imageIds: z.array(z.uuid()).max(LIMITS.citizenImagesPerReport).default([]),
  isAnonymousPublic: z.boolean().default(false),
});
export type CreateReportBody = z.input<typeof createReportBodySchema>;

export const updateReportBodySchema = z
  .strictObject({
    title: reportTitle.optional(),
    description: reportDescription.optional(),
    categoryId: z.uuid().optional(),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
    addressText: optionalText(LIMITS.addressText.max),
    locationNote: optionalText(LIMITS.locationNote.max),
    isAnonymousPublic: z.boolean().optional(),
  })
  .refine((v) => (v.latitude === undefined) === (v.longitude === undefined), {
    message: "Pošalji obje koordinate.",
    path: ["latitude"],
  });
export type UpdateReportBody = z.input<typeof updateReportBodySchema>;

export const attachImagesBodySchema = z.strictObject({ imageIds: z.array(z.uuid()).min(1).max(LIMITS.citizenImagesPerReport) });

/** `GET /reports` query. `near` is "lat,lng" and is required for sort=nearby. */
export const reportFeedQuerySchema = z.strictObject({
  city: z.string().min(1).max(60),
  status: csvList(z.enum(REPORT_STATUSES)).optional(),
  category: csvList(z.string().min(1).max(60)).optional(),
  group: csvList(z.enum(CATEGORY_GROUPS)).optional(),
  q: z.string().trim().min(LIMITS.searchQuery.min).max(LIMITS.searchQuery.max).optional(),
  sort: z.enum(REPORT_SORTS).default("newest"),
  near: z
    .string()
    .regex(/^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/)
    .optional(),
  radius: z.coerce.number().int().min(100).max(LIMITS.nearbyRadiusMeters.max).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.feedPageSize.max).default(LIMITS.feedPageSize.default),
});
export type ReportFeedQuery = z.input<typeof reportFeedQuerySchema>;

export const reportImageSchema = imageRefSchema.extend({ kind: z.enum(IMAGE_KINDS) }).meta({ id: "ReportImage" });

export const statusHistoryEntrySchema = z
  .strictObject({
    id: z.uuid(),
    fromStatus: z.enum(REPORT_STATUSES).nullable(),
    toStatus: z.enum(REPORT_STATUSES),
    reason: z.string().nullable(),
    isPublic: z.boolean(),
    createdAt: isoDateTime,
    actor: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("citizen") }),
      z.strictObject({ kind: z.literal("institution"), institution: institutionRefSchema, officerName: z.string().nullable() }),
      z.strictObject({ kind: z.literal("system") }),
    ]),
    evidence: z.array(imageRefSchema),
    triggeredByFeedback: z.boolean(),
  })
  .meta({ id: "StatusHistoryEntry" });
export type StatusHistoryEntry = z.infer<typeof statusHistoryEntrySchema>;

export const reportPermissionsSchema = z.strictObject({
  canEdit: z.boolean(),
  canDelete: z.boolean(),
  canAddImages: z.boolean(),
  canVote: z.boolean(),
  canComment: z.boolean(),
  canFlag: z.boolean(),
  canGiveFeedback: z.boolean(),
  canManage: z.boolean(),
  /** „Službeni odgovor" in the workspace (staff of the city); citizen comments are `canComment`. */
  canAnswerOfficially: z.boolean(),
});
export type ReportPermissions = z.infer<typeof reportPermissionsSchema>;

export const reportDetailSchema = reportCardSchema
  .extend({
    description: z.string(),
    locationNote: z.string().nullable(),
    images: z.array(reportImageSchema),
    estimatedResolutionAt: isoDateTime.nullable(),
    duplicateOf: z.strictObject({ id: z.uuid(), number: z.int().positive(), title: z.string() }).nullable(),
    duplicateCount: z.int().min(0),
    resolutionFeedback: z.strictObject({ confirmed: z.int().min(0), notResolved: z.int().min(0) }).nullable(),
    priority: z.strictObject({ score: z.number(), band: z.string(), agePoints: z.number(), supportPoints: z.number() }).optional(),
    history: z.array(statusHistoryEntrySchema),
    contentState: z.enum(CONTENT_STATES),
    hiddenReason: z.string().nullable(),
    editedAt: isoDateTime.nullable(),
    /** The author sees their own name on an anonymous report; this flag drives the "Objavljeno anonimno" hint and the edit form. */
    isAnonymousPublic: z.boolean(),
    permissions: reportPermissionsSchema,
  })
  .meta({ id: "ReportDetail" });
export type ReportDetail = z.infer<typeof reportDetailSchema>;

/** `GET /users/me/reports`: own reports, newest first, including HIDDEN ones with the moderation reason. */
export const myReportsQuerySchema = z.strictObject({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.feedPageSize.max).default(LIMITS.feedPageSize.default),
});
export const myReportCardSchema = reportCardSchema
  .extend({ contentState: z.enum(CONTENT_STATES), hiddenReason: z.string().nullable(), isAnonymousPublic: z.boolean() })
  .meta({ id: "MyReportCard" });
export type MyReportCard = z.infer<typeof myReportCardSchema>;

/** `GET /reports/similar` (duplicate prevention in the wizard). */
export const similarReportsQuerySchema = z.strictObject({
  city: z.string().min(1).max(60),
  category: z.uuid(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  text: z
    .string()
    .trim()
    .max(LIMITS.reportTitle.max + LIMITS.reportDescription.max)
    .optional(),
});
export const similarReportSchema = z
  .strictObject({ card: reportCardSchema, distanceMeters: z.number().min(0), textSimilarity: z.number().min(0).max(1), score: z.number() })
  .meta({ id: "SimilarReport" });
export type SimilarReport = z.infer<typeof similarReportSchema>;

/** `GET /reports/map` (Phase 4). bbox is "minLng,minLat,maxLng,maxLat". */
export const mapQuerySchema = reportFeedQuerySchema
  .pick({ city: true, status: true, category: true, group: true, from: true, to: true })
  .extend({ bbox: z.string().regex(/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){3}$/) });
export const mapPointSchema = z
  .strictObject({
    id: z.uuid(),
    number: z.int().positive(),
    lat: z.number(),
    lng: z.number(),
    status: z.enum(REPORT_STATUSES),
    categoryId: z.uuid(),
    net: z.int(),
    title: z.string(),
  })
  .meta({ id: "MapPoint" });
export type MapPoint = z.infer<typeof mapPointSchema>;

/** Geocoding: submit-only search and reverse lookup. The provider may be disabled (`none`). */
export const geocodeSearchQuerySchema = z.strictObject({ q: z.string().trim().min(3).max(120), city: z.string().min(1).max(60) });
export const geocodeReverseQuerySchema = z.strictObject({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  city: z.string().min(1).max(60),
});
export const geocodeResultSchema = z
  .strictObject({ label: z.string(), lat: z.number(), lng: z.number(), attribution: z.string() })
  .meta({ id: "GeocodeResult" });
export type GeocodeResult = z.infer<typeof geocodeResultSchema>;
export const reverseGeocodeSchema = z
  .strictObject({
    addressText: z.string().nullable(),
    adminUnit: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(),
    attribution: z.string().nullable(),
  })
  .meta({ id: "ReverseGeocode" });
export type ReverseGeocode = z.infer<typeof reverseGeocodeSchema>;
