import type { MembershipRole, UserRole } from "@mojgrad/shared";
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
}

export interface SessionMembership {
  institutionSlug: string;
  institutionName: string;
  citySlug: string;
  role: MembershipRole;
}

export interface Session {
  user: SessionUser | null;
  memberships: SessionMembership[];
  csrfToken?: string;
}

const GUEST: Session = { user: null, memberships: [] };

export const sessionQueryKey = ["session"] as const;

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

export function useSession() {
  const query = useQuery({ queryKey: sessionQueryKey, queryFn: fetchSession, staleTime: 5 * 60_000 });
  const session = query.data ?? GUEST;
  return {
    ...query,
    session,
    user: session.user,
    isStaff: session.memberships.length > 0,
    isModerator: session.user?.role === "MODERATOR" || session.user?.role === "SUPER_ADMIN",
    isSuperAdmin: session.user?.role === "SUPER_ADMIN",
  };
}
