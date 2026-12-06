import { z } from "zod";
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

export const publicProfileSchema = z
  .strictObject({
    id: z.uuid(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    primaryCity: z.strictObject({ slug: z.string(), name: z.string() }).nullable(),
    joinedAt: isoDateTime,
    stats: z.strictObject({ reportsCount: z.int().min(0), resolvedReportsCount: z.int().min(0), supportedInitiativesCount: z.int().min(0) }),
  })
  .meta({ id: "PublicProfile" });
export type PublicProfile = z.infer<typeof publicProfileSchema>;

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
