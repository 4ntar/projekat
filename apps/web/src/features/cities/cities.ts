import type { Category, CityDetail, CityKind } from "@mojgrad/shared";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, isApiError } from "@/lib/api/client";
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

/** Shared by useCityDetail and the route loaders that start the request while the page's code loads. */
export const cityDetailQuery = (slug: string) =>
  queryOptions({
    queryKey: ["cities", slug],
    queryFn: () => api<{ data: CityDetail }>(`/cities/${encodeURIComponent(slug)}`).then((r) => r.data),
    staleTime: 10 * 60_000,
    retry: (count, err) => !(isApiError(err) && err.status === 404) && count < 2,
  });

export function useCityDetail(slug: string | undefined) {
  return useQuery({ ...cityDetailQuery(slug ?? ""), enabled: !!slug });
}

export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: () => api<{ data: Category[] }>("/categories").then((r) => r.data),
  staleTime: 60 * 60_000,
});

export function useCategories() {
  return useQuery(categoriesQuery);
}
