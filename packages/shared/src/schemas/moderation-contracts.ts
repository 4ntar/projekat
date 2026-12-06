// Phase 8 contracts: content flags and moderation (docs/API_DESIGN.md §5.13) and the Super Admin
// area (§5.16). All admin mutations are audited (SECURITY.md §11.3).
import { z } from "zod";
import { FLAG_REASONS, FLAG_STATUSES, INSTITUTION_TYPES, INSTITUTION_VERIFICATIONS, MEMBERSHIP_ROLES, REPORT_STATUSES, USER_ROLES, USER_STATUSES } from "../enums";
import { isoDateTime, pageMetaSchema } from "./common";

const page = z.coerce.number().int().min(1).default(1);
const pageSize = z.coerce.number().int().min(1).max(100).default(25);
const reasonText = z.string().trim().min(3).max(500);

export const FLAGGABLE_TYPES = ["report", "comment", "image", "initiative", "user"] as const;
export type FlaggableType = (typeof FLAGGABLE_TYPES)[number];

export const createFlagBodySchema = z.strictObject({
  targetType: z.enum(FLAGGABLE_TYPES),
  targetId: z.uuid(),
  reason: z.enum(FLAG_REASONS),
  details: z.string().trim().max(1000).optional(),
  /** For POSSIBLE_DUPLICATE: the report this one seems to repeat. */
  candidateReportId: z.uuid().optional(),
});
export type CreateFlagBody = z.infer<typeof createFlagBodySchema>;

export const flagQueueQuerySchema = z.strictObject({
  status: z.enum(FLAG_STATUSES).default("OPEN"),
  reason: z.enum(FLAG_REASONS).optional(),
  targetType: z.enum(FLAGGABLE_TYPES).optional(),
  page,
  pageSize,
});

export const flagQueueItemSchema = z
  .strictObject({
    id: z.uuid(),
    reason: z.enum(FLAG_REASONS),
    details: z.string().nullable(),
    status: z.enum(FLAG_STATUSES),
    createdAt: isoDateTime,
    reporter: z.strictObject({ id: z.uuid(), displayName: z.string() }),
    openFlagsOnTarget: z.int().min(1),
    candidateReport: z.strictObject({ number: z.int().positive(), title: z.string() }).nullable(),
    target: z.strictObject({
      type: z.enum(FLAGGABLE_TYPES),
      id: z.uuid(),
      state: z.string(),
      /** Report title, comment text, user name. */
      text: z.string().nullable(),
      imageUrl: z.string().nullable(),
      reportNumber: z.int().positive().nullable(),
      href: z.string().nullable(),
    }),
  })
  .meta({ id: "FlagQueueItem" });
export type FlagQueueItem = z.infer<typeof flagQueueItemSchema>;

export const resolveFlagBodySchema = z.strictObject({ outcome: z.enum(["ACTION_TAKEN", "DISMISSED"]), note: z.string().trim().min(1).max(1000) });
export const moderationActionBodySchema = z.strictObject({
  targetType: z.enum(["report", "comment", "image", "initiative"]),
  targetId: z.uuid(),
  action: z.enum(["HIDE", "RESTORE"]),
  reason: reasonText,
});
export type ModerationActionBody = z.infer<typeof moderationActionBodySchema>;

export const moderationSummarySchema = z
  .strictObject({ open: z.int().min(0), byReason: z.record(z.enum(FLAG_REASONS), z.int().min(0)) })
  .meta({ id: "ModerationSummary" });
export type ModerationSummary = z.infer<typeof moderationSummarySchema>;

// ───────────────────────── Super Admin ─────────────────────────

export const adminUsersQuerySchema = z.strictObject({
  q: z.string().trim().max(120).optional(),
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  page,
  pageSize,
});

export const adminUserSchema = z
  .strictObject({
    id: z.uuid(),
    email: z.string(),
    displayName: z.string(),
    role: z.enum(USER_ROLES),
    status: z.enum(USER_STATUSES),
    suspendedUntil: isoDateTime.nullable(),
    suspensionReason: z.string().nullable(),
    emailVerified: z.boolean(),
    createdAt: isoDateTime,
    lastLoginAt: isoDateTime.nullable(),
    memberships: z.array(z.strictObject({ institutionName: z.string(), role: z.enum(MEMBERSHIP_ROLES) })),
  })
  .meta({ id: "AdminUser" });
export type AdminUser = z.infer<typeof adminUserSchema>;
export const adminUsersPageSchema = z.strictObject({ data: z.array(adminUserSchema), meta: pageMetaSchema });

export const roleChangeBodySchema = z.strictObject({ role: z.enum(USER_ROLES) });
export const suspendBodySchema = z.strictObject({ until: isoDateTime.optional(), reason: reasonText });

export const adminInstitutionSchema = z
  .strictObject({
    id: z.uuid(),
    slug: z.string(),
    name: z.string(),
    type: z.enum(INSTITUTION_TYPES),
    verification: z.enum(INSTITUTION_VERIFICATIONS),
    isActive: z.boolean(),
    city: z.strictObject({ slug: z.string(), name: z.string() }),
    memberCount: z.int().min(0),
  })
  .meta({ id: "AdminInstitution" });
export type AdminInstitution = z.infer<typeof adminInstitutionSchema>;

/** Step-up: changing an institution's verification asks for the admin's password again. */
export const verificationBodySchema = z.strictObject({ verification: z.enum(INSTITUTION_VERIFICATIONS), password: z.string().min(1).max(128) });

export const memberSchema = z
  .strictObject({
    membershipId: z.uuid(),
    user: z.strictObject({ id: z.uuid(), displayName: z.string(), email: z.string() }),
    role: z.enum(MEMBERSHIP_ROLES),
    title: z.string().nullable(),
    department: z.strictObject({ id: z.uuid(), name: z.string() }).nullable(),
    showNamePublicly: z.boolean(),
    grantedAt: isoDateTime,
  })
  .meta({ id: "InstitutionMember" });
export type InstitutionMember = z.infer<typeof memberSchema>;

export const grantMembershipBodySchema = z.strictObject({
  userEmail: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  role: z.enum(MEMBERSHIP_ROLES),
  departmentId: z.uuid().optional(),
  title: z.string().trim().max(120).optional(),
  showNamePublicly: z.boolean().default(false),
});
export type GrantMembershipBody = z.input<typeof grantMembershipBodySchema>;

export const auditLogQuerySchema = z.strictObject({
  actorId: z.uuid().optional(),
  action: z.string().max(80).optional(),
  entityType: z.string().max(40).optional(),
  entityId: z.string().max(64).optional(),
  cityId: z.uuid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  page,
  pageSize,
});
export type AuditLogQuery = z.input<typeof auditLogQuerySchema>;

export const auditLogEntrySchema = z
  .strictObject({
    id: z.uuid(),
    occurredAt: isoDateTime,
    actor: z.strictObject({ id: z.uuid(), displayName: z.string() }).nullable(),
    actorRole: z.string().nullable(),
    action: z.string(),
    entityType: z.string(),
    entityId: z.string(),
    cityId: z.uuid().nullable(),
    institutionId: z.uuid().nullable(),
    requestId: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()),
  })
  .meta({ id: "AuditLogEntry" });
export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;

export const adminStatsSchema = z
  .strictObject({
    users: z.strictObject({ total: z.int(), active: z.int(), suspended: z.int(), moderators: z.int(), superAdmins: z.int(), staff: z.int() }),
    reports: z.strictObject({ total: z.int(), hidden: z.int(), byStatus: z.record(z.enum(REPORT_STATUSES), z.int()) }),
    flags: z.strictObject({ open: z.int() }),
    institutions: z.strictObject({ total: z.int(), byVerification: z.record(z.enum(INSTITUTION_VERIFICATIONS), z.int()) }),
  })
  .meta({ id: "AdminStats" });
export type AdminStats = z.infer<typeof adminStatsSchema>;
