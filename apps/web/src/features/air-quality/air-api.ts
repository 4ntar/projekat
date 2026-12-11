import type { AirQuality, AirStation } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export const airKeys = {
  city: (citySlug: string) => ["air-quality", citySlug] as const,
};

/** GET /air-quality/cities/{citySlug}: the latest official readings (WAQI). */
export function useCityAirQuality(citySlug: string, enabled = true) {
  return useQuery({
    queryKey: airKeys.city(citySlug),
    queryFn: ({ signal }) => api<{ data: AirQuality }>(`/air-quality/cities/${encodeURIComponent(citySlug)}`, { signal }).then((r) => r.data),
    enabled: enabled && !!citySlug,
    // The server refreshes at most every 30 minutes; the browser asks again after 5.
    staleTime: 5 * 60_000,
  });
}

/** The station with the highest current index among readings that are not old, or null. */
export function headlineStation(stations: readonly AirStation[]): AirStation | null {
  let best: AirStation | null = null;
  for (const s of stations) {
    if (s.aqi === null || s.stale) continue;
    if (!best || s.aqi > best.aqi!) best = s;
  }
  return best;
}
