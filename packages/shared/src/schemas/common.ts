// Response building blocks shared by API (response validation, OpenAPI) and web (types).
// Response objects are strict so tests catch any field that would leak (docs/API_DESIGN.md §10).
import { z } from "zod";
import { INSTITUTION_VERIFICATIONS } from "../enums";

export const isoDateTime = z.iso.datetime({ offset: true }).meta({ format: "date-time" });

export const imageRefSchema = z
  .strictObject({
    id: z.uuid(),
    urls: z.strictObject({
      "400": z.string().optional(),
      "800": z.string().optional(),
      "1600": z.string().optional(),
    }),
    width: z.int().positive(),
    height: z.int().positive(),
    placeholder: z.string(),
    alt: z.string(),
  })
  .meta({ id: "ImageRef" });
export type ImageRef = z.infer<typeof imageRefSchema>;

export const institutionRefSchema = z
  .strictObject({
    slug: z.string(),
    name: z.string(),
    logoUrl: z.string().nullable(),
    verification: z.enum(INSTITUTION_VERIFICATIONS),
  })
  .meta({ id: "InstitutionRef" });
export type InstitutionRef = z.infer<typeof institutionRefSchema>;

export const authorRefSchema = z
  .discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("user"),
      id: z.uuid(),
      displayName: z.string(),
      avatarUrl: z.string().nullable(),
    }),
    z.strictObject({ kind: z.literal("anonymous") }),
    z.strictObject({ kind: z.literal("former_user") }),
  ])
  .meta({ id: "AuthorRef" });
export type AuthorRef = z.infer<typeof authorRefSchema>;

export const cursorMetaSchema = z
  .strictObject({ nextCursor: z.string().nullable(), hasMore: z.boolean() })
  .meta({ id: "CursorMeta" });

export const pageMetaSchema = z
  .strictObject({
    page: z.int().min(1),
    pageSize: z.int().min(1),
    total: z.int().min(0),
    totalPages: z.int().min(0),
  })
  .meta({ id: "PageMeta" });

export const problemSchema = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.int(),
    code: z.string(),
    detail: z.string().optional(),
    requestId: z.string().optional(),
    errors: z.array(z.object({ path: z.string(), code: z.string(), message: z.string() })).optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  })
  .meta({ id: "Problem" });
