// Web Push (Phase 14.6, docs/API_DESIGN.md §5.21, ADR 028).
import { z } from "zod";
import { PUSH_KINDS } from "../push";

export const pushConfigSchema = z
  .strictObject({
    /** False while the server has no VAPID keys: the settings page then leaves push out. */
    enabled: z.boolean(),
    /** The VAPID public key (base64url, 65 octets), PushManager.subscribe's applicationServerKey. */
    publicKey: z.string().nullable(),
  })
  .meta({ id: "PushConfig" });
export type PushConfig = z.infer<typeof pushConfigSchema>;

export const pushPreferencesSchema = z
  .strictObject({ reports: z.boolean(), work: z.boolean(), air: z.boolean(), announcements: z.boolean() })
  .meta({ id: "PushPreferences" });
export type PushPreferences = z.infer<typeof pushPreferencesSchema>;

/** The SHA-256 (hex) of this device's endpoint: tells the person whether this device receives pushes, without sending the endpoint in a URL. */
export const pushEndpointHashSchema = z.string().regex(/^[0-9a-f]{64}$/, "Neispravan zapis uređaja.");

export const pushSettingsQuerySchema = z.strictObject({ endpointHash: pushEndpointHashSchema.optional() });

export const pushSettingsSchema = z
  .strictObject({
    preferences: pushPreferencesSchema,
    /** How many of the person's devices receive pushes. */
    devices: z.int().min(0),
    /** Whether the device whose endpoint hash was given receives them; null when none was given. */
    thisDevice: z.boolean().nullable(),
    /**
     * The kinds this person can actually get, so the settings page offers no switch that could never fire:
     * work only with a staff or field-worker membership, air only while air quality is on.
     */
    available: z.array(z.enum(PUSH_KINDS)),
  })
  .meta({ id: "PushSettings" });
export type PushSettings = z.infer<typeof pushSettingsSchema>;

const base64url = (max: number) => z.string().min(1).max(max).regex(/^[A-Za-z0-9_-]+={0,2}$/, "Neispravan ključ.");

/** PushSubscription.toJSON(), as the browser gives it. The service checks the keys and the push service's host. */
export const pushSubscriptionBodySchema = z.strictObject({
  endpoint: z.string().min(12).max(1000),
  expirationTime: z.number().nullable().optional(),
  keys: z.strictObject({ p256dh: base64url(100), auth: base64url(30) }),
});
export type PushSubscriptionBody = z.infer<typeof pushSubscriptionBodySchema>;

export const pushEndpointBodySchema = z.strictObject({ endpoint: z.string().min(12).max(1000) });

export const PUSH_TEST_RESULTS = ["sent", "gone", "failed"] as const;
export const pushTestResultSchema = z
  .strictObject({
    /** sent: the push service took the message; gone: it no longer knows this device (the subscription is removed); failed: try again later. */
    result: z.enum(PUSH_TEST_RESULTS),
  })
  .meta({ id: "PushTestResult" });
export type PushTestResult = z.infer<typeof pushTestResultSchema>;
