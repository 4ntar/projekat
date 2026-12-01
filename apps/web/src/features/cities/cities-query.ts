import { queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { CitySummary } from "./cities";

/** The public city list. Its own module so `city-preference.ts` can validate slugs without an import cycle. */
export const citiesQuery = queryOptions({
  queryKey: ["cities"] as const,
  queryFn: () => api<{ data: CitySummary[] }>("/cities").then((r) => r.data),
  staleTime: 60 * 60_000,
});
