import type { InstitutionType, StaffMembershipRole, UserRole, UserStatus } from "@mojgrad/shared";

/** An active institution membership, flattened with the institution's city (staff scope). */
export interface ActorMembership {
  membershipId: string;
  institutionId: string;
  institutionSlug: string;
  institutionName: string;
  cityId: string;
  role: StaffMembershipRole;
  departmentId: string | null;
}

/** An active field-worker membership (Phase 14.4, ADR 026): tasks only, never staff authority. */
export interface ActorWorkerMembership {
  membershipId: string;
  institutionId: string;
  institutionSlug: string;
  institutionName: string;
  cityId: string;
}

/** An active leadership membership (Phase 14.5, ADR 027): reads the city overview, never staff authority. */
export interface ActorLeadershipMembership {
  membershipId: string;
  institutionId: string;
  institutionSlug: string;
  institutionName: string;
  institutionType: InstitutionType;
  cityId: string;
}

/** The authenticated principal for one request (docs/SECURITY.md §5). */
export interface Actor {
  userId: string;
  sessionId: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  displayName: string;
  /**
   * An account its institution made that has not chosen its own password and accepted the terms yet (ADR 030): the
   * route guard lets it reach only the session, sign-out and the first-password step.
   */
  mustChangePassword: boolean;
  /** Staff memberships (OFFICER, INSTITUTION_ADMIN). Worker and leadership memberships are kept apart, so no staff check ever counts them. */
  memberships: ActorMembership[];
  workerMemberships: ActorWorkerMembership[];
  leadershipMemberships: ActorLeadershipMembership[];
  /** Cities in which the actor has staff authority (derived from memberships). */
  staffCityIds: string[];
}

export const isSuperAdmin = (a: Actor | null): boolean => a?.role === "SUPER_ADMIN";
export const isModerator = (a: Actor | null): boolean =>
  a?.role === "MODERATOR" || a?.role === "SUPER_ADMIN";
export const isStaffOf = (a: Actor | null, cityId: string): boolean =>
  !!a && a.staffCityIds.includes(cityId);
export const hasMembership = (a: Actor | null, institutionId: string, role?: StaffMembershipRole): boolean =>
  !!a && a.memberships.some((m) => m.institutionId === institutionId && (!role || m.role === role));
export const isPrivileged = (a: Pick<Actor, "role" | "memberships">): boolean =>
  a.role !== "CITIZEN" || a.memberships.length > 0;
/**
 * An institution's account (ADR 029): any active membership, staff, worker or leadership. Such an account works
 * in its own interface and never takes part as a citizen (no reports, votes, citizen comments, flags or initiatives).
 */
export const isInstitutionAccount = (a: Pick<Actor, "memberships" | "workerMemberships" | "leadershipMemberships"> | null): boolean =>
  !!a && a.memberships.length + a.workerMemberships.length + a.leadershipMemberships.length > 0;
/** The actor's active worker membership in the institution, if any. */
export const workerMembershipIn = (a: Actor | null, institutionId: string): ActorWorkerMembership | undefined =>
  a?.workerMemberships.find((m) => m.institutionId === institutionId);
