import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { FIRST_PASSWORD_PATH, roleHomePath, useSession, type Session } from "@/features/session/session";
import { citiesQuery } from "./cities-query";

const STORAGE_KEY = "mg.city";

export function readStoredCity(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function storeCity(slug: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, slug);
  } catch {
    // Private mode / blocked storage: preference simply isn't remembered.
  }
}

/**
 * Current city: the URL wins, then the signed-in user's primary city, then the guest's last choice.
 * A URL slug that is not a city (a mistyped link showing the 404 page) is ignored once the list is
 * loaded; otherwise every nav link would point at `/<that-slug>/…`, another 404.
 */
export function useCurrentCitySlug(): string | null {
  const { citySlug } = useParams();
  const { user } = useSession();
  const { data: cities } = useQuery(citiesQuery);
  const urlCity = citySlug && (!cities || cities.some((c) => c.slug === citySlug)) ? citySlug : undefined;
  return urlCity ?? user?.primaryCitySlug ?? readStoredCity();
}

/**
 * Where "home" is: an institution's account starts in its own interface (ADR 029); everyone else in their primary
 * city, else the last city chosen on this device, else the picker.
 */
export function homePathFor(session: Pick<Session, "user" | "memberships" | "workerMemberships" | "leadershipMemberships"> | null): string {
  // An account its institution made chooses its own password first (ADR 030).
  if (session?.user?.mustChangePassword) return FIRST_PASSWORD_PATH;
  const own = roleHomePath(session);
  if (own) return own;
  const city = session?.user?.primaryCitySlug ?? readStoredCity();
  return city ? `/${city}` : "/gradovi";
}

/** Pages an institution's account keeps after sign-in; any other `?next=` gives way to its own home (Q23). */
const OWN_AREAS = ["/radni-prostor", "/zadaci", "/pozivnica", "/postavke", "/aktivnosti"];

/** After sign-in: a same-site `?next=` (already checked by safeNext), unless it leads an institution's account out of its own interface. */
export function homeAfterSignIn(session: Pick<Session, "user" | "memberships" | "workerMemberships" | "leadershipMemberships">, next: string | null): string {
  if (!next || session.user?.mustChangePassword) return homePathFor(session);
  if (!roleHomePath(session)) return next;
  const path = next.split(/[?#]/)[0]!;
  return OWN_AREAS.some((p) => path === p || path.startsWith(`${p}/`)) ? next : homePathFor(session);
}
