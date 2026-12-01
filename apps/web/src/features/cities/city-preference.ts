import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router";
import { useSession, type SessionUser } from "@/features/session/session";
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

/** Where "home" is: the user's primary city, else the last city chosen on this device, else the picker. */
export function homePathFor(user: Pick<SessionUser, "primaryCitySlug"> | null): string {
  const city = user?.primaryCitySlug ?? readStoredCity();
  return city ? `/${city}` : "/gradovi";
}
