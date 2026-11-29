import type { MembershipRole, UserRole, UserStatus } from "@mojgrad/shared";

/** An active institution membership, flattened with the institution's city (staff scope). */
export interface ActorMembership {
  membershipId: string;
  institutionId: string;
  institutionSlug: string;
  institutionName: string;
  cityId: string;
  role: MembershipRole;
  departmentId: string | null;
}

/** The authenticated principal for one request (docs/SECURITY.md §5). */
export interface Actor {
  userId: string;
  sessionId: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  displayName: string;
  memberships: ActorMembership[];
  /** Cities in which the actor has staff authority (derived from memberships). */
  staffCityIds: string[];
}

export const isSuperAdmin = (a: Actor | null): boolean => a?.role === "SUPER_ADMIN";
export const isModerator = (a: Actor | null): boolean =>
  a?.role === "MODERATOR" || a?.role === "SUPER_ADMIN";
export const isStaffOf = (a: Actor | null, cityId: string): boolean =>
  !!a && a.staffCityIds.includes(cityId);
export const hasMembership = (a: Actor | null, institutionId: string, role?: MembershipRole): boolean =>
  !!a && a.memberships.some((m) => m.institutionId === institutionId && (!role || m.role === role));
export const isPrivileged = (a: Pick<Actor, "role" | "memberships">): boolean =>
  a.role !== "CITIZEN" || a.memberships.length > 0;
