// Machine-readable error codes carried in Problem Details responses (docs/API_DESIGN.md §2).

export const ERROR_CODES = [
  "VALIDATION_FAILED",
  "MALFORMED_REQUEST",
  "UNAUTHENTICATED",
  "SESSION_EXPIRED",
  "INVALID_CREDENTIALS",
  "FORBIDDEN",
  "CSRF_INVALID",
  "ORIGIN_NOT_ALLOWED",
  "EMAIL_NOT_VERIFIED",
  "ACCOUNT_SUSPENDED",
  "CANNOT_VOTE_OWN_REPORT",
  "NOT_FOUND",
  "CONFLICT",
  "REPORT_STATUS_CONFLICT",
  "REPORT_INVALID_TRANSITION",
  "REPORT_NOT_EDITABLE",
  "VOTING_CLOSED",
  "FEEDBACK_WINDOW_CLOSED",
  "FEEDBACK_ALREADY_GIVEN",
  "ALREADY_FLAGGED",
  "INITIATIVE_CLOSED",
  "INITIATIVE_STATUS_CONFLICT",
  "INITIATIVE_INVALID_TRANSITION",
  "CANNOT_SUPPORT_OWN_INITIATIVE",
  "LAST_SUPER_ADMIN",
  "ASSIGNMENT_CONFLICT",
  "WORK_TASK_STATE_CONFLICT",
  "WORK_TASK_ALREADY_ACTIVE",
  "REPORT_NOT_READY_FOR_WORK",
  "INVITATION_INVALID",
  "INVITATION_EMAIL_MISMATCH",
  "ALREADY_MEMBER",
  "LEADERSHIP_NOT_ALLOWED",
  "EMAIL_TAKEN",
  "PAYLOAD_TOO_LARGE",
  "IMAGE_TOO_LARGE",
  "IMAGE_UNSUPPORTED_FORMAT",
  "UNSUPPORTED_MEDIA_TYPE",
  "LOCATION_OUT_OF_COVERAGE",
  "TOO_MANY_IMAGES",
  "IMAGE_DIMENSIONS_EXCEEDED",
  "DUPLICATE_TARGET_INVALID",
  "REASON_REQUIRED",
  "CATEGORY_INACTIVE",
  "PENDING_IMAGE_INVALID",
  "DUPLICATE_CONTENT",
  "RATE_LIMITED",
  "LOGIN_THROTTLED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
  "GEOCODER_UNAVAILABLE",
  "GEOCODER_BUSY",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ProblemFieldError {
  path: string;
  code: string;
  message: string;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: ErrorCode;
  detail?: string;
  requestId?: string;
  errors?: ProblemFieldError[];
  /** Extra machine-readable context, e.g. allowed transitions or retry-after seconds. */
  meta?: Record<string, unknown>;
}
