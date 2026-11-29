import type { CityKind } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { useCurrentCitySlug } from "./city-preference";

export interface CityGrammar {
  nom: string;
  gen: string;
  acc: string;
  loc: string;
  gender: "m" | "f" | "n";
}

export interface CitySummary {
  slug: string;
  code: string;
  kind: CityKind;
  name: string;
  localizedNames: { bs: CityGrammar } & Record<string, Partial<CityGrammar>>;
  description: string;
  center: { lat: number; lng: number };
  defaultZoom: number;
  bbox: { minLat: number; minLng: number; maxLat: number; maxLng: number };
  coverImage: { url: string; srcSet: string | null } | null;
  coverAttribution: { author: string; license: string; licenseUrl?: string; sourceUrl?: string } | null;
  activeReports: number;
}

export const citiesQueryKey = ["cities"] as const;

export function useCities() {
  return useQuery({
    queryKey: citiesQueryKey,
    queryFn: () => api<{ data: CitySummary[] }>("/cities").then((r) => r.data),
    staleTime: 60 * 60_000,
  });
}

export function useCurrentCity(): CitySummary | null {
  const slug = useCurrentCitySlug();
  const { data } = useCities();
  return (slug && data?.find((c) => c.slug === slug)) || null;
}

export const useCurrentCityName = (): string | null => useCurrentCity()?.name ?? null;
