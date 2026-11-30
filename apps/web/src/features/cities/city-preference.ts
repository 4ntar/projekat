import { useParams } from "react-router";
import { useSession, type SessionUser } from "@/features/session/session";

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

/** Current city: the URL wins, then the signed-in user's primary city, then the guest's last choice. */
export function useCurrentCitySlug(): string | null {
  const { citySlug } = useParams();
  const { user } = useSession();
  return citySlug ?? user?.primaryCitySlug ?? readStoredCity();
}

/** Where "home" is: the user's primary city, else the last city chosen on this device, else the picker. */
export function homePathFor(user: Pick<SessionUser, "primaryCitySlug"> | null): string {
  const city = user?.primaryCitySlug ?? readStoredCity();
  return city ? `/${city}` : "/gradovi";
}
