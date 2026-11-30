// Resource-level authorization (docs/SECURITY.md §5.2). Pure functions: services call them after
// loading the resource, and ReportDetail.permissions is computed by the very same functions, so
// the UI never offers an action the API would refuse.
import { FEEDBACK_WINDOW_DAYS, isTerminal, type ContentState, type ReportStatus } from "@mojgrad/shared";
import { DAY_MS } from "../time/clock.ts";
import { isModerator, isStaffOf, type Actor } from "./actor.ts";

export interface ReportPolicyTarget {
  authorId: string;
  cityId: string;
  status: ReportStatus;
  contentState: ContentState;
  resolvedAt?: Date | null;
}

export interface PolicyContext {
  /** E-mail verification is required for citizen writes only when a mail driver is configured. */
  mailEnabled: boolean;
  now: Date;
}

export const isAuthor = (a: Actor | null, r: Pick<ReportPolicyTarget, "authorId">): boolean => !!a && a.userId === r.authorId;

const isActiveActor = (a: Actor | null): a is Actor => !!a && a.status === "ACTIVE";

/** Signed in, not suspended and (when mail is on) verified: may vote, comment, flag, give feedback. */
export const canActAsCitizen = (a: Actor | null, ctx: Pick<PolicyContext, "mailEnabled">): boolean =>
  isActiveActor(a) && (!ctx.mailEnabled || a.emailVerified);

const visible = (r: ReportPolicyTarget) => r.contentState === "VISIBLE";

export const reportPolicy = {
  /** HIDDEN and DELETED reports stay readable for the author, staff of the city and moderators. */
  read: (a: Actor | null, r: ReportPolicyTarget): boolean => visible(r) || isAuthor(a, r) || isStaffOf(a, r.cityId) || isModerator(a),
  /** Content edits and soft delete: the author, only while SUBMITTED and visible. */
  edit: (a: Actor | null, r: ReportPolicyTarget): boolean => isActiveActor(a) && isAuthor(a, r) && r.status === "SUBMITTED" && visible(r),
  delete: (a: Actor | null, r: ReportPolicyTarget): boolean => reportPolicy.edit(a, r),
  /** More photos: the author, while the report is not terminal. */
  addImages: (a: Actor | null, r: ReportPolicyTarget): boolean => isActiveActor(a) && isAuthor(a, r) && !isTerminal(r.status) && visible(r),
  removeImage: (a: Actor | null, r: ReportPolicyTarget): boolean => reportPolicy.edit(a, r),
  vote: (a: Actor | null, r: ReportPolicyTarget, ctx: PolicyContext): boolean =>
    canActAsCitizen(a, ctx) && !isAuthor(a, r) && !isTerminal(r.status) && visible(r),
  comment: (a: Actor | null, r: ReportPolicyTarget, ctx: PolicyContext): boolean => canActAsCitizen(a, ctx) && visible(r),
  flag: (a: Actor | null, r: ReportPolicyTarget, ctx: PolicyContext): boolean => canActAsCitizen(a, ctx) && !isAuthor(a, r) && visible(r),
  /** Resolution feedback: RESOLVED, within the window. "Once per cycle" is checked against the DB. */
  giveFeedback: (a: Actor | null, r: ReportPolicyTarget, ctx: PolicyContext): boolean =>
    canActAsCitizen(a, ctx) &&
    visible(r) &&
    r.status === "RESOLVED" &&
    !!r.resolvedAt &&
    ctx.now.getTime() - r.resolvedAt.getTime() <= FEEDBACK_WINDOW_DAYS * DAY_MS,
  /** Lifecycle actions: active staff of an institution in the report's city (not Super Admin by role). */
  manage: (a: Actor | null, r: ReportPolicyTarget): boolean => isActiveActor(a) && isStaffOf(a, r.cityId),
} as const;
