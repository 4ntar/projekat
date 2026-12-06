// Citizen initiatives and volunteering (docs/API_DESIGN.md §5.17, Phase 12.1). Participants are public
// only as a count; the organiser sees display names, never e-mail addresses (ARCHITECTURE Q13).
import { z } from "zod";
import { LIMITS } from "../constants";
import { CONTENT_STATES, INITIATIVE_CATEGORIES, INITIATIVE_STATUSES } from "../enums";
import { authorRefSchema, imageRefSchema, institutionRefSchema, isoDateTime } from "./common";
import { uploadedImageSchema } from "./report-contracts";

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const text = (limits: { min: number; max: number }) => z.string().trim().min(limits.min).max(limits.max);
const optionalLine = (max: number) => z.string().trim().max(max).nullable().optional();

// ───────────────────────── read models ─────────────────────────

export const initiativeEndorsementSchema = z
  .strictObject({ institution: institutionRefSchema, endorsedAt: isoDateTime })
  .meta({ id: "InitiativeEndorsement" });

export const initiativeViewerSchema = z.strictObject({ supported: z.boolean(), participating: z.boolean() });

export const initiativeCardSchema = z
  .strictObject({
    id: z.uuid(),
    title: z.string(),
    goal: z.string(),
    category: z.enum(INITIATIVE_CATEGORIES),
    status: z.enum(INITIATIVE_STATUSES),
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    addressText: z.string().nullable(),
    eventStartAt: isoDateTime.nullable(),
    eventEndAt: isoDateTime.nullable(),
    supportCount: z.int().min(0),
    participantCount: z.int().min(0),
    organizer: authorRefSchema,
    endorsement: initiativeEndorsementSchema.nullable(),
    coverImage: imageRefSchema.nullable(),
    isDemo: z.boolean(),
    createdAt: isoDateTime,
    /** Null for guests. */
    viewer: initiativeViewerSchema.nullable(),
  })
  .meta({ id: "InitiativeCard" });
export type InitiativeCard = z.infer<typeof initiativeCardSchema>;

export const initiativeUpdateSchema = z
  .strictObject({ id: z.uuid(), body: z.string(), isImportant: z.boolean(), createdAt: isoDateTime })
  .meta({ id: "InitiativeUpdate" });
export type InitiativeUpdateItem = z.infer<typeof initiativeUpdateSchema>;

export const initiativeParticipantSchema = z
  .strictObject({ displayName: z.string(), joinedAt: isoDateTime })
  .meta({ id: "InitiativeParticipant" });

export const initiativeDetailSchema = initiativeCardSchema
  .extend({
    description: z.string(),
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    images: z.array(imageRefSchema),
    updates: z.array(initiativeUpdateSchema),
    contentState: z.enum(CONTENT_STATES),
    /** Only for the organiser and moderators while the initiative is hidden. */
    hiddenReason: z.string().nullable(),
    /** Only for the organiser (display names, never e-mail addresses); null for everyone else. */
    participants: z.array(initiativeParticipantSchema).nullable(),
    permissions: z.strictObject({
      /** Organiser, initiative active and visible: edit, change status, post updates. */
      manage: z.boolean(),
      /** Staff of an institution in the city or a Super Admin, not cancelled, visible, and not endorsed by another institution. */
      endorse: z.boolean(),
      /** Staff of the endorsing institution or a Super Admin, while an endorsement exists. */
      withdrawEndorsement: z.boolean(),
      /** Signed-in verified user who is not the organiser. */
      flag: z.boolean(),
    }),
    /** Institutions the viewer may endorse with (empty unless permissions.endorse). */
    endorsableInstitutions: z.array(z.strictObject({ id: z.uuid(), slug: z.string(), name: z.string() })),
  })
  .meta({ id: "InitiativeDetail" });
export type InitiativeDetail = z.infer<typeof initiativeDetailSchema>;

export const initiativeEngagementSchema = z
  .strictObject({
    supported: z.boolean(),
    participating: z.boolean(),
    supportCount: z.int().min(0),
    participantCount: z.int().min(0),
  })
  .meta({ id: "InitiativeEngagement" });
export type InitiativeEngagement = z.infer<typeof initiativeEngagementSchema>;

export const uploadedInitiativeImageSchema = uploadedImageSchema.omit({ kind: true }).meta({ id: "UploadedInitiativeImage" });
export type UploadedInitiativeImage = z.infer<typeof uploadedInitiativeImageSchema>;

// ───────────────────────── requests ─────────────────────────

export const INITIATIVE_LIST_SCOPES = ["active", "past"] as const;
export type InitiativeListScope = (typeof INITIATIVE_LIST_SCOPES)[number];

export const initiativeListQuerySchema = z.strictObject({
  city: z.string().min(1).max(60),
  /** active = OPEN and SCHEDULED, past = COMPLETED and CANCELLED. */
  status: z.enum(INITIATIVE_LIST_SCOPES).default("active"),
  category: z.enum(INITIATIVE_CATEGORIES).optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(LIMITS.feedPageSize.max).default(LIMITS.feedPageSize.default),
});
export type InitiativeListQuery = z.infer<typeof initiativeListQuerySchema>;

const editableFields = {
  category: z.enum(INITIATIVE_CATEGORIES),
  title: text(LIMITS.initiativeTitle),
  description: text(LIMITS.initiativeDescription),
  goal: text(LIMITS.initiativeGoal),
  latitude: latitude.nullable().optional(),
  longitude: longitude.nullable().optional(),
  addressText: optionalLine(LIMITS.addressText.max),
  eventStartAt: isoDateTime.nullable().optional(),
  eventEndAt: isoDateTime.nullable().optional(),
};

type LocationAndTime = {
  latitude?: number | null | undefined;
  longitude?: number | null | undefined;
  eventStartAt?: string | null | undefined;
  eventEndAt?: string | null | undefined;
};

/** Latitude and longitude come together; an end time cannot precede the start time. */
function checkLocationAndTime(value: LocationAndTime, ctx: z.core.$RefinementCtx): void {
  const hasLat = value.latitude !== undefined && value.latitude !== null;
  const hasLng = value.longitude !== undefined && value.longitude !== null;
  if (hasLat !== hasLng) {
    ctx.addIssue({ code: "custom", path: [hasLat ? "longitude" : "latitude"], message: "Lokacija treba i geografsku širinu i dužinu." });
  }
  if (value.eventStartAt && value.eventEndAt && Date.parse(value.eventEndAt) < Date.parse(value.eventStartAt)) {
    ctx.addIssue({ code: "custom", path: ["eventEndAt"], message: "Kraj ne može biti prije početka." });
  }
}

export const createInitiativeBodySchema = z
  .strictObject({
    citySlug: z.string().min(1).max(60),
    ...editableFields,
    imageIds: z.array(z.uuid()).max(LIMITS.imagesPerInitiative).default([]),
  })
  .superRefine(checkLocationAndTime);
export type CreateInitiativeBody = z.infer<typeof createInitiativeBodySchema>;

export const updateInitiativeBodySchema = z
  .strictObject({
    category: editableFields.category.optional(),
    title: editableFields.title.optional(),
    description: editableFields.description.optional(),
    goal: editableFields.goal.optional(),
    latitude: editableFields.latitude,
    longitude: editableFields.longitude,
    addressText: editableFields.addressText,
    eventStartAt: editableFields.eventStartAt,
    eventEndAt: editableFields.eventEndAt,
    status: z.enum(["SCHEDULED", "COMPLETED", "CANCELLED"]).optional(),
    /** Optimistic concurrency for status changes (409 STATUS_CONFLICT on mismatch). */
    expectedStatus: z.enum(INITIATIVE_STATUSES).optional(),
  })
  .superRefine((value, ctx) => {
    checkLocationAndTime(value, ctx);
    const changes = Object.entries(value).filter(([k, v]) => k !== "expectedStatus" && v !== undefined);
    if (changes.length === 0) ctx.addIssue({ code: "custom", path: [], message: "Nema izmjena." });
  });
export type UpdateInitiativeBody = z.infer<typeof updateInitiativeBodySchema>;

export const createInitiativeUpdateBodySchema = z.strictObject({
  body: text(LIMITS.initiativeUpdate),
  /** Important updates notify supporters and participants (once per update). */
  isImportant: z.boolean().default(false),
});
export type CreateInitiativeUpdateBody = z.infer<typeof createInitiativeUpdateBodySchema>;

export const endorseInitiativeBodySchema = z.strictObject({ institutionId: z.uuid() });
export type EndorseInitiativeBody = z.infer<typeof endorseInitiativeBodySchema>;
