// Resource-level authorization (docs/SECURITY.md §5.2). Pure functions: services call them after
// loading the resource, and ReportDetail.permissions is computed by the very same functions, so
// the UI never offers an action the API would refuse.
import { FEEDBACK_WINDOW_DAYS, isInitiativeActive, isTerminal, type ContentState, type InitiativeStatus, type ReportStatus } from "@mojgrad/shared";
import { DAY_MS } from "../time/clock.ts";
import { hasMembership, isInstitutionAccount, isModerator, isStaffOf, isSuperAdmin, workerMembershipIn, type Actor } from "./actor.ts";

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

/** Why a person may not take part as a citizen right now, or null when they may. */
export type CitizenRefusal = "UNAUTHENTICATED" | "ACCOUNT_SUSPENDED" | "INSTITUTION_ACCOUNT" | "EMAIL_NOT_VERIFIED";

export const citizenRefusal = (a: Actor | null, ctx: Pick<PolicyContext, "mailEnabled">): CitizenRefusal | null =>
  !a
    ? "UNAUTHENTICATED"
    : !isActiveActor(a)
      ? "ACCOUNT_SUSPENDED"
      : isInstitutionAccount(a)
        ? "INSTITUTION_ACCOUNT"
        : ctx.mailEnabled && !a.emailVerified
          ? "EMAIL_NOT_VERIFIED"
          : null;

/**
 * Signed in, not suspended, not an institution's account (ADR 029) and (when mail is on) verified: may report,
 * vote, comment, flag, give feedback and take part in initiatives.
 */
export const canActAsCitizen = (a: Actor | null, ctx: Pick<PolicyContext, "mailEnabled">): boolean => citizenRefusal(a, ctx) === null;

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
  /** „Službeni odgovor": active, verified (when mail is on) staff of an institution in the report's city, on a visible report. */
  answerOfficially: (a: Actor | null, r: ReportPolicyTarget, ctx: Pick<PolicyContext, "mailEnabled">): boolean =>
    isActiveActor(a) && (!ctx.mailEnabled || a.emailVerified) && isStaffOf(a, r.cityId) && visible(r),
  /** Lifecycle actions: active staff of an institution in the report's city (not Super Admin by role). */
  manage: (a: Actor | null, r: ReportPolicyTarget): boolean => isActiveActor(a) && isStaffOf(a, r.cityId),
} as const;

export interface InitiativePolicyTarget {
  organizerId: string;
  cityId: string;
  status: InitiativeStatus;
  contentState: ContentState;
}

/** The institution whose endorsement an initiative carries (null when none). */
export interface EndorsementTarget {
  endorsedByInstitutionId: string | null;
}

export const isOrganizer = (a: Actor | null, i: Pick<InitiativePolicyTarget, "organizerId">): boolean => !!a && a.userId === i.organizerId;

const visibleInitiative = (i: InitiativePolicyTarget) => i.contentState === "VISIBLE";
/** Only the endorsing institution (or a Super Admin) may change or withdraw an existing endorsement. */
const ownsEndorsement = (a: Actor, i: EndorsementTarget) => !i.endorsedByInstitutionId || isSuperAdmin(a) || hasMembership(a, i.endorsedByInstitutionId);

/**
 * Field workers and tasks (Phase 14.4, ADR 026). Staff checks read only staff memberships, so a worker never
 * passes them; the worker's own rules read the separate worker memberships.
 */
export const workPolicy = {
  /** See an institution's workers and its tasks: the institution's staff. */
  view: (a: Actor | null, institutionId: string): boolean => isActiveActor(a) && hasMembership(a, institutionId),
  /** Invite and revoke workers: the institution's admins, whose own role only a Super Admin grants. */
  manageWorkers: (a: Actor | null, institutionId: string): boolean => isActiveActor(a) && hasMembership(a, institutionId, "INSTITUTION_ADMIN"),
  /** Give, review and cancel tasks: staff of the institution the report is assigned to. */
  manageTasks: (a: Actor | null, institutionId: string): boolean => isActiveActor(a) && hasMembership(a, institutionId),
  /** A worker reads and completes only their own tasks, and only while still a worker of that institution. */
  workOn: (a: Actor | null, task: { workerId: string; institutionId: string }): boolean =>
    isActiveActor(a) && a.userId === task.workerId && !!workerMembershipIn(a, task.institutionId),
} as const;

/** The city overview (Phase 14.5, ADR 027): the city's leadership, or a Super Admin for any city. Read-only. */
export const leadershipPolicy = {
  /** Leadership of the city, its staff (the workspace's „Uvid" tab, Phase 15.2) and Super Admins (any city). Aggregates only. */
  viewCity: (a: Actor | null, cityId: string): boolean =>
    isActiveActor(a) && (isSuperAdmin(a) || isStaffOf(a, cityId) || a.leadershipMemberships.some((m) => m.cityId === cityId)),
} as const;

/** Citizen initiatives (Phase 12.1). Endorsement: staff of an institution in the city or a Super Admin (ARCHITECTURE Q12). */
export const initiativePolicy = {
  /** Hidden initiatives stay readable for the organiser, staff of the city and moderators. */
  read: (a: Actor | null, i: InitiativePolicyTarget): boolean =>
    visibleInitiative(i) || isOrganizer(a, i) || isStaffOf(a, i.cityId) || isModerator(a),
  create: (a: Actor | null, ctx: Pick<PolicyContext, "mailEnabled">): boolean => canActAsCitizen(a, ctx),
  /** Edit, change status and post updates: the organiser, while active and visible. */
  manage: (a: Actor | null, i: InitiativePolicyTarget): boolean =>
    isActiveActor(a) && isOrganizer(a, i) && isInitiativeActive(i.status) && visibleInitiative(i),
  /** Support and sign-up: verified citizens other than the organiser, while active and visible. */
  engage: (a: Actor | null, i: InitiativePolicyTarget, ctx: Pick<PolicyContext, "mailEnabled">): boolean =>
    canActAsCitizen(a, ctx) && !isOrganizer(a, i) && isInitiativeActive(i.status) && visibleInitiative(i),
  /** Endorse (or switch institution): staff of the city or a Super Admin, unless another institution already endorsed it. */
  endorse: (a: Actor | null, i: InitiativePolicyTarget & EndorsementTarget): boolean =>
    isActiveActor(a) && (isSuperAdmin(a) || isStaffOf(a, i.cityId)) && ownsEndorsement(a, i) && i.status !== "CANCELLED" && visibleInitiative(i),
  flag: (a: Actor | null, i: InitiativePolicyTarget, ctx: Pick<PolicyContext, "mailEnabled">): boolean =>
    canActAsCitizen(a, ctx) && !isOrganizer(a, i) && visibleInitiative(i),
  /** Withdraw an endorsement: staff of the endorsing institution or a Super Admin. */
  withdrawEndorsement: (a: Actor | null, i: EndorsementTarget): boolean =>
    isActiveActor(a) && !!i.endorsedByInstitutionId && ownsEndorsement(a, i),
} as const;
