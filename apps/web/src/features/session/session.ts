import type { StaffMembershipRole, UserRole } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { api, isApiError, setCsrfToken } from "@/lib/api/client";

export interface SessionUser {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  role: UserRole;
  emailVerified: boolean;
  primaryCitySlug: string | null;
  /** False for Google-only accounts: no password form, no password step. */
  hasPassword: boolean;
  /** An account its institution made that has not chosen its own password yet (ADR 030): every page waits for that step. */
  mustChangePassword: boolean;
}

export interface SessionMembership {
  institutionSlug: string;
  institutionName: string;
  citySlug: string;
  role: StaffMembershipRole;
}

/** A field worker's membership (ADR 026): their own tasks only, no staff authority. */
export interface SessionWorkerMembership {
  institutionSlug: string;
  institutionName: string;
  citySlug: string;
}

/** City or municipal leadership (ADR 027): the city overview only, no staff authority. */
export interface SessionLeadershipMembership {
  institutionSlug: string;
  institutionName: string;
  citySlug: string;
}

export interface Session {
  user: SessionUser | null;
  memberships: SessionMembership[];
  workerMemberships: SessionWorkerMembership[];
  leadershipMemberships: SessionLeadershipMembership[];
  csrfToken?: string;
}

export const GUEST_SESSION: Session = { user: null, memberships: [], workerMemberships: [], leadershipMemberships: [] };
const GUEST = GUEST_SESSION;

export const sessionQueryKey = ["session"] as const;

/** The first sign-in of an account its institution made (ADR 030). */
export const FIRST_PASSWORD_PATH = "/prva-prijava";

export async function fetchSession(): Promise<Session> {
  try {
    const res = await api<{ data: Session }>("/auth/session");
    setCsrfToken(res.data.csrfToken ?? null);
    return res.data;
  } catch (err) {
    // Unknown/unauthenticated session is simply a guest; real failures surface elsewhere.
    if (isApiError(err) && (err.status === 401 || err.status === 404)) {
      setCsrfToken(null);
      return GUEST;
    }
    throw err;
  }
}

type Memberships = Pick<Session, "memberships" | "workerMemberships" | "leadershipMemberships">;

/**
 * Where an institution's account starts (ADR 029): staff in the workspace, leadership on the city overview, field
 * workers on their tasks. Null for everyone else, whose home is their city.
 */
export function roleHomePath(session: Memberships | null): string | null {
  if (!session) return null;
  if (session.memberships.length) return "/radni-prostor";
  if (session.leadershipMemberships.length) return "/radni-prostor/grad";
  if (session.workerMemberships.length) return "/zadaci";
  return null;
}

export function useSession() {
  const query = useQuery({ queryKey: sessionQueryKey, queryFn: fetchSession, staleTime: 5 * 60_000 });
  const session = query.data ?? GUEST;
  return {
    ...query,
    session,
    user: session.user,
    isStaff: session.memberships.length > 0,
    isWorker: session.workerMemberships.length > 0,
    isLeader: session.leadershipMemberships.length > 0,
    /** Any active membership: such an account works in its own interface and never takes part as a citizen (ADR 029). */
    isInstitutionAccount: roleHomePath(session) !== null,
    /** The start of the person's own interface, or null for a citizen (whose home is their city). */
    roleHome: roleHomePath(session),
    isModerator: session.user?.role === "MODERATOR" || session.user?.role === "SUPER_ADMIN",
    isSuperAdmin: session.user?.role === "SUPER_ADMIN",
  };
}
