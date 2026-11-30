import type { MapPoint, ReportStatus } from "@mojgrad/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export interface MapBounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

// Rounded to ~1 km steps so small pans reuse the cached response (ARCHITECTURE §cache keys).
const round = (v: number, step = 0.01) => Math.round(v / step) * step;

export type MapData = { points: MapPoint[]; truncated: boolean; total: number };

export function useMapPoints(city: string, bounds: MapBounds | null, filters: { status?: ReportStatus[]; category?: string[] }) {
  const bbox = bounds
    ? [round(bounds.minLng - 0.005), round(bounds.minLat - 0.005), round(bounds.maxLng + 0.005), round(bounds.maxLat + 0.005)].map((v) => v.toFixed(3)).join(",")
    : null;
  return useQuery<MapData>({
    queryKey: ["reports-map", city, bbox, filters],
    enabled: !!bbox,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api<{ data: MapData }>("/reports/map", {
        signal,
        query: { city, bbox: bbox ?? undefined, status: filters.status, category: filters.category },
      }).then((r) => r.data),
  });
}
