import type { AnalyticsDensity, AnalyticsRange, AnalyticsSummary, AnalyticsTimeseries, AreaBreakdown, CategoryBreakdown, DensityRange, ReportStatus, StatusMix } from "@mojgrad/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

const base = (city: string) => `/analytics/cities/${encodeURIComponent(city)}`;

function useAnalytics<T>(city: string, part: string, range: AnalyticsRange) {
  return useQuery<T>({
    queryKey: ["analytics", city, part, range],
    enabled: !!city,
    staleTime: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => api<{ data: T }>(`${base(city)}/${part}`, { signal, query: { range } }).then((r) => r.data),
  });
}

export const useAnalyticsSummary = (city: string, range: AnalyticsRange) => useAnalytics<AnalyticsSummary>(city, "summary", range);
export const useAnalyticsTimeseries = (city: string, range: AnalyticsRange) => useAnalytics<AnalyticsTimeseries>(city, "timeseries", range);
export const useAnalyticsCategories = (city: string, range: AnalyticsRange) => useAnalytics<CategoryBreakdown>(city, "categories", range);
export const useAnalyticsAreas = (city: string, range: AnalyticsRange) => useAnalytics<AreaBreakdown>(city, "areas", range);
export const useAnalyticsStatuses = (city: string, range: AnalyticsRange) => useAnalytics<StatusMix>(city, "statuses", range);

/** Reports per grid cell of about 300 m (heat map). The map asks for `all` with its own filters. */
export function useDensity(city: string, filters: { range: DensityRange; status?: ReportStatus[]; category?: string[] }, enabled = true) {
  return useQuery<AnalyticsDensity>({
    queryKey: ["analytics", city, "density", filters],
    enabled: !!city && enabled,
    staleTime: 2 * 60_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api<{ data: AnalyticsDensity }>(`${base(city)}/density`, {
        signal,
        query: { range: filters.range, status: filters.status, category: filters.category },
      }).then((r) => r.data),
  });
}
