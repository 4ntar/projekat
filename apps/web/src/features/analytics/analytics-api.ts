import type { AnalyticsRange, AnalyticsSummary, AnalyticsTimeseries, AreaBreakdown, CategoryBreakdown, StatusMix } from "@mojgrad/shared";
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
