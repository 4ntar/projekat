// Local news and official announcements (docs/API_DESIGN.md §5.12, §5.6). Owner decision (Q4):
// only labelled demo news and official institution announcements; external feeds stay off.
import { z } from "zod";
import { ANNOUNCEMENT_TYPES, INSTITUTION_VERIFICATIONS, NEWS_DISPLAY_MODES, NEWS_PERMISSION_STATUSES, NEWS_SOURCE_TYPES } from "../enums";
import { isoDateTime } from "./common";

export const NEWS_FEED_TYPES = ["all", "official", "news"] as const;

export const newsQuerySchema = z.strictObject({
  city: z.string().min(1).max(60),
  type: z.enum(NEWS_FEED_TYPES).default("all"),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const institutionMini = z.strictObject({ slug: z.string(), name: z.string(), verification: z.enum(INSTITUTION_VERIFICATIONS) });

export const announcementSchema = z
  .strictObject({
    id: z.uuid(),
    type: z.enum(ANNOUNCEMENT_TYPES),
    title: z.string(),
    body: z.string(),
    affectedArea: z.string().nullable(),
    location: z.strictObject({ lat: z.number(), lng: z.number() }).nullable(),
    validFrom: isoDateTime.nullable(),
    validUntil: isoDateTime.nullable(),
    publishedAt: isoDateTime.nullable(),
    institution: institutionMini,
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    isDemo: z.boolean(),
  })
  .meta({ id: "Announcement" });
export type Announcement = z.infer<typeof announcementSchema>;

/** The city notice board (ARCHITECTURE §10.5, API_DESIGN §5.12): filters for `GET /cities/{citySlug}/board`. */
export const boardQuerySchema = z.strictObject({
  type: z.enum(ANNOUNCEMENT_TYPES).optional(),
  /** An institution's slug. */
  institution: z.string().min(1).max(120).optional(),
});
export type BoardQuery = z.infer<typeof boardQuerySchema>;

export const boardSchema = z
  .strictObject({
    /** The instant the groups were computed at; the web labels the cards with it, so labels match groups. */
    now: isoDateTime,
    /** Ended announcements stay in `archive` this many days. */
    archiveDays: z.number().int().positive(),
    groups: z.strictObject({
      /** In force now, newest first. */
      active: z.array(announcementSchema),
      /** Starting later, soonest first. */
      upcoming: z.array(announcementSchema),
      /** Without dates, newest first. */
      undated: z.array(announcementSchema),
      /** Ended within `archiveDays`, most recently ended first. */
      archive: z.array(announcementSchema),
    }),
    /** Institutions with anything on this city's board, ignoring the filters (for the institution filter). */
    institutions: z.array(z.strictObject({ slug: z.string(), name: z.string() })),
  })
  .meta({ id: "Board" });
export type Board = z.infer<typeof boardSchema>;

export const newsItemSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("official"), publishedAt: isoDateTime, announcement: announcementSchema }),
    z.strictObject({
      kind: z.literal("news"),
      publishedAt: isoDateTime,
      article: z.strictObject({
        id: z.uuid(),
        title: z.string(),
        /** Only when the source's display mode allows excerpts. */
        excerpt: z.string().nullable(),
        /** Null for demo items: they are fictional and link nowhere. */
        url: z.string().nullable(),
        isDemo: z.boolean(),
        source: z.strictObject({ name: z.string(), homepageUrl: z.string().nullable() }),
      }),
    }),
  ])
  .meta({ id: "NewsItem" });
export type NewsItem = z.infer<typeof newsItemSchema>;

export const newsSourceSchema = z
  .strictObject({
    id: z.uuid(),
    name: z.string(),
    type: z.enum(NEWS_SOURCE_TYPES),
    homepageUrl: z.string().nullable(),
    city: z.strictObject({ slug: z.string(), name: z.string() }).nullable(),
    displayMode: z.enum(NEWS_DISPLAY_MODES),
    permissionStatus: z.enum(NEWS_PERMISSION_STATUSES),
    isActive: z.boolean(),
    isDemo: z.boolean(),
    lastSuccessAt: isoDateTime.nullable(),
  })
  .meta({ id: "NewsSource" });
export type NewsSource = z.infer<typeof newsSourceSchema>;

const announcementFields = {
  type: z.enum(ANNOUNCEMENT_TYPES),
  title: z.string().trim().min(5).max(160),
  body: z.string().trim().min(10).max(4000),
  affectedArea: z.string().trim().max(200).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  validFrom: isoDateTime.nullable().optional(),
  validUntil: isoDateTime.nullable().optional(),
};
const validRange = (v: { validFrom?: string | null; validUntil?: string | null }) => !v.validFrom || !v.validUntil || v.validFrom <= v.validUntil;

export const createAnnouncementBodySchema = z
  .strictObject({ ...announcementFields, publish: z.boolean().default(false) })
  .refine(validRange, { message: "Kraj mora biti nakon početka.", path: ["validUntil"] });
export type CreateAnnouncementBody = z.input<typeof createAnnouncementBodySchema>;

export const updateAnnouncementBodySchema = z
  .strictObject({
    type: announcementFields.type.optional(),
    title: announcementFields.title.optional(),
    body: announcementFields.body.optional(),
    affectedArea: announcementFields.affectedArea,
    latitude: announcementFields.latitude,
    longitude: announcementFields.longitude,
    validFrom: announcementFields.validFrom,
    validUntil: announcementFields.validUntil,
    /** true publishes now, false takes it down. */
    published: z.boolean().optional(),
  })
  .refine(validRange, { message: "Kraj mora biti nakon početka.", path: ["validUntil"] });
export type UpdateAnnouncementBody = z.input<typeof updateAnnouncementBodySchema>;
