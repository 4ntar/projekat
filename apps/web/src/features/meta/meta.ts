import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

interface PlatformMeta {
  apiVersion: "1";
  demoMode: boolean;
  mailEnabled: boolean;
  googleSignIn: boolean;
  /** City air quality (WAQI) is on. */
  airQuality: boolean;
}

const platformMetaQuery = queryOptions({
  queryKey: ["meta"],
  queryFn: () => api<{ data: PlatformMeta }>("/meta").then((r) => r.data),
  staleTime: 60 * 60_000,
  retry: 1,
});

/** Platform flags from the API (authoritative), with the build-time env as an offline fallback. */
export function usePlatformMeta(): PlatformMeta {
  const { data } = useQuery(platformMetaQuery);
  return data ?? { apiVersion: "1", demoMode: import.meta.env.VITE_DEMO_MODE === "true", mailEnabled: false, googleSignIn: false, airQuality: false };
}

/** True once the API has answered, so hints about a missing feature do not flash while it loads. */
export function usePlatformMetaLoaded(): boolean {
  return useQuery(platformMetaQuery).isSuccess;
}
