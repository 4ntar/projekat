import { z } from "zod";
import { RECOGNITION_KEYS, RECOGNITION_RULES } from "../recognitions";
import { isoDateTime } from "./common";

export const meSchema = z
  .strictObject({
    id: z.uuid(),
    email: z.string(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    primaryCitySlug: z.string().nullable(),
    locale: z.string(),
    isProfilePublic: z.boolean(),
    emailVerified: z.boolean(),
    createdAt: isoDateTime,
  })
  .meta({ id: "Me" });
export type Me = z.infer<typeof meSchema>;

// One literal per level: a multi-value z.literal() reaches OpenAPI with its first value only.
const [LEVEL_1, LEVEL_2, LEVEL_3] = RECOGNITION_RULES.resolvedLevels;

/** An earned recognition (Phase 12.3). Only the key and, for RESOLVED_WITH_YOU, the level: never the counts behind it. */
export const recognitionSchema = z
  .strictObject({
    key: z.enum(RECOGNITION_KEYS),
    level: z.union([z.literal(LEVEL_1), z.literal(LEVEL_2), z.literal(LEVEL_3)]).nullable(),
  })
  .meta({ id: "Recognition" });

export const publicProfileSchema = z
  .strictObject({
    id: z.uuid(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    primaryCity: z.strictObject({ slug: z.string(), name: z.string() }).nullable(),
    joinedAt: isoDateTime,
    stats: z.strictObject({ reportsCount: z.int().min(0), resolvedReportsCount: z.int().min(0), supportedInitiativesCount: z.int().min(0) }),
    recognitions: z.array(recognitionSchema),
  })
  .meta({ id: "PublicProfile" });
export type PublicProfile = z.infer<typeof publicProfileSchema>;

/** `GET /users/me/recognitions`: the same list the public profile shows, also while the profile is private. */
export const myRecognitionsSchema = z.strictObject({ recognitions: z.array(recognitionSchema) }).meta({ id: "MyRecognitions" });
export type MyRecognitions = z.infer<typeof myRecognitionsSchema>;

export const sessionInfoSchema = z
  .strictObject({
    id: z.uuid(),
    device: z.string(),
    createdAt: isoDateTime,
    lastSeenAt: isoDateTime,
    current: z.boolean(),
  })
  .meta({ id: "SessionInfo" });
export type SessionInfo = z.infer<typeof sessionInfoSchema>;
