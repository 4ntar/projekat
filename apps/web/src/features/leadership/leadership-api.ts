// The city overview for city and municipal leadership (Phase 14.5, ADR 027), and the staff's „Uvid" (Phase 15.2). Read-only.
import type { LeadershipOverview, LeadershipRange } from "@mojgrad/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { useCities } from "@/features/cities/cities";
import { useSession } from "@/features/session/session";
import { api } from "@/lib/api/client";

/**
 * The cities whose overview the actor may open: those of their leadership and staff memberships, or every city for a
 * Super Admin. The chosen one is `?grad=` when allowed, else the first.
 */
export function useOverviewCity(): { city: string | null; cities: { slug: string; name: string }[] } {
  const { session, isSuperAdmin } = useSession();
  const all = useCities().data ?? [];
  const [params] = useSearchParams();
  const mine = new Set([...session.leadershipMemberships, ...session.memberships].map((m) => m.citySlug));
  const cities = all.filter((c) => isSuperAdmin || mine.has(c.slug)).map((c) => ({ slug: c.slug, name: c.name }));
  const wanted = params.get("grad");
  const city = cities.find((c) => c.slug === wanted)?.slug ?? cities[0]?.slug ?? null;
  return { city, cities };
}

/** `unit`: a municipality id, "city" for the whole city, or null for the actor's default (their municipality, if any). */
export function useLeadershipOverview(city: string | null, range: LeadershipRange, unit: string | null) {
  return useQuery({
    queryKey: ["leadership", "overview", city, range, unit],
    enabled: !!city,
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<{ data: LeadershipOverview }>(`/leadership/cities/${city}/overview`, {
        query: { range, ...(unit === "city" ? { scope: "city" } : unit ? { unit } : {}) },
      }).then((r) => r.data),
  });
}
