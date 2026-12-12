// Mirrors the Prisma enums one to one (an enum-parity test in apps/api asserts it).
// Arrays are the single source for zod schemas and UI option lists.

export const USER_ROLES = ["CITIZEN", "MODERATOR", "SUPER_ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "SUSPENDED", "DELETED"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const AUTH_TOKEN_TYPES = ["EMAIL_VERIFICATION", "PASSWORD_RESET"] as const;
export type AuthTokenType = (typeof AUTH_TOKEN_TYPES)[number];

export const CITY_KINDS = ["CITY", "DISTRICT"] as const;
export type CityKind = (typeof CITY_KINDS)[number];

export const ADMIN_UNIT_TYPES = ["MUNICIPALITY", "CITY_AREA", "LOCAL_COMMUNITY", "SETTLEMENT"] as const;
export type AdminUnitType = (typeof ADMIN_UNIT_TYPES)[number];

export const INSTITUTION_TYPES = [
  "CITY_ADMINISTRATION",
  "MUNICIPALITY",
  "DISTRICT_GOVERNMENT",
  "CANTONAL_AUTHORITY",
  "PUBLIC_UTILITY",
  "PUBLIC_COMPANY",
  "OTHER_PUBLIC_BODY",
] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const INSTITUTION_VERIFICATIONS = ["SIMULATED", "UNVERIFIED", "VERIFIED"] as const;
export type InstitutionVerification = (typeof INSTITUTION_VERIFICATIONS)[number];

/** Roles with staff authority (triage, status, official answers). Only a Super Admin grants them. */
export const STAFF_MEMBERSHIP_ROLES = ["OFFICER", "INSTITUTION_ADMIN"] as const;
export type StaffMembershipRole = (typeof STAFF_MEMBERSHIP_ROLES)[number];
/**
 * WORKER (Phase 14.4, ADR 026): a field worker who completes tasks; an admin of the institution may also grant it.
 * LEADERSHIP (Phase 14.5, ADR 027): city or municipal leadership; reads the city overview. Neither carries staff authority.
 */
export const MEMBERSHIP_ROLES = [...STAFF_MEMBERSHIP_ROLES, "WORKER", "LEADERSHIP"] as const;
export type MembershipRole = (typeof MEMBERSHIP_ROLES)[number];
/** The institutions whose people may hold LEADERSHIP (ADR 027); a Super Admin grants it in no other. */
export const LEADERSHIP_INSTITUTION_TYPES = ["CITY_ADMINISTRATION", "MUNICIPALITY", "DISTRICT_GOVERNMENT"] as const satisfies readonly InstitutionType[];
export const isStaffMembershipRole = (role: MembershipRole): role is StaffMembershipRole => (STAFF_MEMBERSHIP_ROLES as readonly string[]).includes(role);

export const CATEGORY_GROUPS = [
  "ROADS_TRAFFIC",
  "LIGHTING",
  "WASTE",
  "WATER",
  "PUBLIC_SPACES",
  "ACCESSIBILITY",
  "ENVIRONMENT",
  "OTHER",
] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

export const REPORT_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "VERIFIED",
  "PLANNED",
  "IN_PROGRESS",
  "RESOLVED",
  "REJECTED",
  "DUPLICATE",
  "REOPENED",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_SEVERITIES = ["UNASSESSED", "LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export type ReportSeverity = (typeof REPORT_SEVERITIES)[number];
export type AssessedSeverity = Exclude<ReportSeverity, "UNASSESSED">;

export const CONTENT_STATES = ["VISIBLE", "HIDDEN", "DELETED"] as const;
export type ContentState = (typeof CONTENT_STATES)[number];

export const IMAGE_KINDS = ["EVIDENCE", "PROGRESS", "RESOLUTION", "FEEDBACK"] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];

export const IMAGE_STATES = ["PENDING", "ATTACHED", "QUARANTINED"] as const;
export type ImageState = (typeof IMAGE_STATES)[number];

export const FEEDBACK_TYPES = ["CONFIRMED_RESOLVED", "NOT_RESOLVED"] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_REVIEWS = ["PENDING", "ACCEPTED", "DECLINED"] as const;
export type FeedbackReview = (typeof FEEDBACK_REVIEWS)[number];

export const NOTIFICATION_TYPES = [
  "REPORT_STATUS_CHANGED",
  "REPORT_OFFICIAL_RESPONSE",
  "COMMENT_REPLY",
  "REPORT_ASSIGNED",
  "RESOLUTION_FEEDBACK_RECEIVED",
  "CONTENT_MODERATED",
  "INITIATIVE_UPDATED",
  "WORK_TASK_ASSIGNED",
  "WORK_TASK_SUBMITTED",
  "WORK_TASK_RETURNED",
  "WORK_TASK_APPROVED",
  "WORK_TASK_CANCELLED",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Field tasks (Phase 14.4): OPEN → SUBMITTED → APPROVED, SUBMITTED → RETURNED → SUBMITTED, or CANCELLED. */
export const WORK_TASK_STATES = ["OPEN", "SUBMITTED", "RETURNED", "APPROVED", "CANCELLED"] as const;
export type WorkTaskState = (typeof WORK_TASK_STATES)[number];

/** Why a task was cancelled: by staff, because the worker left, or because the report no longer needs the work. */
export const WORK_TASK_CANCEL_REASONS = ["STAFF", "WORKER_REVOKED", "REPORT_CLOSED", "REPORT_REASSIGNED"] as const;
export type WorkTaskCancelReason = (typeof WORK_TASK_CANCEL_REASONS)[number];

export const NEWS_SOURCE_TYPES = ["RSS", "ATOM", "WORLD_NEWS_API", "DEMO"] as const;
export type NewsSourceType = (typeof NEWS_SOURCE_TYPES)[number];

export const NEWS_DISPLAY_MODES = ["HEADLINE_ONLY", "HEADLINE_EXCERPT"] as const;
export type NewsDisplayMode = (typeof NEWS_DISPLAY_MODES)[number];

export const NEWS_PERMISSION_STATUSES = [
  "NOT_REQUESTED",
  "REQUESTED",
  "GRANTED",
  "DENIED",
  "NOT_REQUIRED",
] as const;
export type NewsPermissionStatus = (typeof NEWS_PERMISSION_STATUSES)[number];

export const ANNOUNCEMENT_TYPES = [
  "ROAD_CLOSURE",
  "UTILITY_OUTAGE",
  "PLANNED_WORKS",
  "COMMUNITY_EVENT",
  "GENERAL",
] as const;
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number];

export const FLAG_REASONS = [
  "SPAM",
  "ABUSIVE",
  "PRIVACY",
  "POSSIBLE_DUPLICATE",
  "MISLEADING",
  "OFF_TOPIC",
  "OTHER",
] as const;
export type FlagReason = (typeof FLAG_REASONS)[number];

export const FLAG_STATUSES = ["OPEN", "ACTION_TAKEN", "DISMISSED"] as const;
export type FlagStatus = (typeof FLAG_STATUSES)[number];

export const INITIATIVE_CATEGORIES = [
  "CLEANUP",
  "TREE_PLANTING",
  "PLAYGROUND",
  "PUBLIC_SPACE",
  "ACCESSIBILITY",
  "VOLUNTEERING",
  "ENVIRONMENT",
  "OTHER",
] as const;
export type InitiativeCategory = (typeof INITIATIVE_CATEGORIES)[number];

export const INITIATIVE_STATUSES = ["OPEN", "SCHEDULED", "COMPLETED", "CANCELLED"] as const;
export type InitiativeStatus = (typeof INITIATIVE_STATUSES)[number];

export const FLAG_TARGET_TYPES = ["report", "comment", "image", "initiative", "user"] as const;
export type FlagTargetType = (typeof FLAG_TARGET_TYPES)[number];
