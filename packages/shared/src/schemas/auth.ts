// Auth and account contracts shared by API validation and web forms (docs/API_DESIGN.md §5.2–5.3).
import { z } from "zod";
import { LIMITS } from "../constants";
import { STAFF_MEMBERSHIP_ROLES, USER_ROLES } from "../enums";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(LIMITS.email.max)
  .pipe(z.email());

const password = z.string().min(LIMITS.password.min).max(LIMITS.password.max);

export const displayNameSchema = z
  .string()
  .trim()
  .min(LIMITS.displayName.min)
  .max(LIMITS.displayName.max)
  .regex(/^[\p{L}\p{M}\p{N} .'\-_]+$/u, "Ime smije sadržavati slova, brojeve, razmak i znakove . ' - _");

export const registerBodySchema = z.strictObject({
  email,
  password,
  displayName: displayNameSchema,
  primaryCitySlug: z.string().min(1).max(60).optional(),
  acceptTerms: z.literal(true, { error: "Potrebno je prihvatiti uslove korištenja i politiku privatnosti." }),
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

/** `POST /auth/google/signup`: the new Google user picks a nickname (the owner's choice), city and terms. */
export const completeGoogleSignupBodySchema = registerBodySchema.pick({ displayName: true, primaryCitySlug: true, acceptTerms: true });
export type CompleteGoogleSignupBody = z.infer<typeof completeGoogleSignupBodySchema>;

/** `GET /auth/google/signup`: what the nickname step shows (the e-mail Google confirmed, a suggestion). */
export const googleSignupInfoSchema = z
  .strictObject({ data: z.strictObject({ email: z.string(), suggestedName: z.string() }) })
  .meta({ id: "GoogleSignupInfo" });
export type GoogleSignupInfo = z.infer<typeof googleSignupInfoSchema>["data"];

export const loginBodySchema = z.strictObject({
  email,
  password: z.string().min(1, "Unesi lozinku.").max(LIMITS.password.max),
  remember: z.boolean().optional(),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const tokenBodySchema = z.strictObject({ token: z.string().min(20).max(200) });
export type TokenBody = z.infer<typeof tokenBodySchema>;

export const resendVerificationBodySchema = z.strictObject({ email: email.optional() });

export const forgotPasswordBodySchema = z.strictObject({ email });
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;

export const resetPasswordBodySchema = z.strictObject({
  token: z.string().min(20).max(200),
  newPassword: password,
});
export type ResetPasswordBody = z.infer<typeof resetPasswordBodySchema>;

/**
 * `POST /auth/first-password` (ADR 030): an account its institution made sets its own password and accepts the terms
 * at its first sign-in. The temporary password is not asked again: the session was just opened with it.
 */
export const firstPasswordBodySchema = z
  .strictObject({
    newPassword: password,
    acceptTerms: z.literal(true, { error: "Potrebno je prihvatiti uslove korištenja i politiku privatnosti." }),
  })
  .meta({ id: "FirstPasswordBody" });
export type FirstPasswordBody = z.infer<typeof firstPasswordBodySchema>;

export const changePasswordBodySchema = z.strictObject({
  currentPassword: z.string().min(1, "Unesi trenutnu lozinku.").max(LIMITS.password.max),
  newPassword: password,
});
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;

export const updateMeBodySchema = z.strictObject({
  displayName: displayNameSchema.optional(),
  primaryCitySlug: z.string().min(1).max(60).nullable().optional(),
  isProfilePublic: z.boolean().optional(),
});
export type UpdateMeBody = z.infer<typeof updateMeBodySchema>;

export const deleteAccountBodySchema = z.strictObject({
  /** Required when the account has a password; Google-only accounts confirm with `confirm` alone. */
  password: z.string().min(1).max(LIMITS.password.max).optional(),
  confirm: z.literal("OBRIŠI", { error: "Upiši OBRIŠI za potvrdu." }),
});
export type DeleteAccountBody = z.infer<typeof deleteAccountBodySchema>;

// ── responses ──
export const sessionUserSchema = z
  .strictObject({
    id: z.uuid(),
    displayName: z.string(),
    avatarUrl: z.string().nullable(),
    role: z.enum(USER_ROLES),
    emailVerified: z.boolean(),
    primaryCitySlug: z.string().nullable(),
    /** False for accounts that only sign in with Google: no password form, no password step-ups. */
    hasPassword: z.boolean(),
    /**
     * An account its institution made that has not chosen its own password and accepted the terms yet (ADR 030).
     * Until it has, the API answers only the session, sign-out and `POST /auth/first-password`.
     */
    mustChangePassword: z.boolean(),
  })
  .meta({ id: "SessionUser" });

export const sessionMembershipSchema = z
  .strictObject({
    institutionSlug: z.string(),
    institutionName: z.string(),
    citySlug: z.string(),
    role: z.enum(STAFF_MEMBERSHIP_ROLES),
  })
  .meta({ id: "SessionMembership" });

/** A field-worker membership (Phase 14.4): opens „Moji zadaci", never the workspace. */
export const sessionWorkerMembershipSchema = z
  .strictObject({
    institutionSlug: z.string(),
    institutionName: z.string(),
    citySlug: z.string(),
  })
  .meta({ id: "SessionWorkerMembership" });

/** A leadership membership (Phase 14.5, ADR 027): opens the city overview, never the staff workspace. */
export const sessionLeadershipMembershipSchema = z
  .strictObject({
    institutionSlug: z.string(),
    institutionName: z.string(),
    citySlug: z.string(),
  })
  .meta({ id: "SessionLeadershipMembership" });

export const sessionResponseSchema = z
  .strictObject({
    data: z.strictObject({
      user: sessionUserSchema.nullable(),
      memberships: z.array(sessionMembershipSchema),
      workerMemberships: z.array(sessionWorkerMembershipSchema),
      leadershipMemberships: z.array(sessionLeadershipMembershipSchema),
      csrfToken: z.string().optional(),
    }),
  })
  .meta({ id: "SessionResponse" });
export type SessionPayload = z.infer<typeof sessionResponseSchema>["data"];
