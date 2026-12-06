import type {
  CreateReportBody,
  GeocodeResult,
  ImageKind,
  ReportCard,
  ReportDetail,
  ReportSort,
  ReportStatus,
  ReverseGeocode,
  SimilarReport,
  UpdateReportBody,
  UploadedImage,
} from "@mojgrad/shared";
import { keepPreviousData, queryOptions, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, buildUrl, getCsrfToken } from "@/lib/api/client";

export interface FeedFilters {
  city: string;
  status?: ReportStatus[];
  category?: string[];
  q?: string;
  sort?: ReportSort;
  near?: { lat: number; lng: number } | null;
  limit?: number;
}

type FeedPage = { data: ReportCard[]; meta: { nextCursor: string | null; hasMore: boolean } };

export const reportKeys = {
  all: ["reports"] as const,
  feed: (f: FeedFilters) => ["reports", "feed", f] as const,
  detail: (number: number) => ["reports", "detail", number] as const,
};

export function useReportFeed(filters: FeedFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: reportKeys.feed(filters),
    enabled,
    initialPageParam: undefined as string | undefined,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam, signal }) =>
      api<FeedPage>("/reports", {
        signal,
        query: {
          city: filters.city,
          status: filters.status,
          category: filters.category,
          q: filters.q && filters.q.length >= 2 ? filters.q : undefined,
          sort: filters.sort,
          near: filters.near ? `${filters.near.lat.toFixed(5)},${filters.near.lng.toFixed(5)}` : undefined,
          limit: filters.limit,
          cursor: pageParam,
        },
      }),
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
  });
}

/** Shared by useReport and the route loader that starts the request while the page's code loads. */
export const reportQuery = (number: number) =>
  queryOptions({
    queryKey: reportKeys.detail(number),
    queryFn: () => api<{ data: ReportDetail }>(`/reports/ref/${number}`).then((r) => r.data),
    retry: (count, err) => !(err instanceof ApiError && (err.status === 404 || err.status === 403)) && count < 2,
  });

export function useReport(number: number | undefined) {
  return useQuery({ ...reportQuery(number ?? 0), enabled: !!number });
}

export function useCreateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReportBody) => api<{ data: ReportDetail }>("/reports", { method: "POST", body }).then((r) => r.data),
    onSuccess: (report) => {
      qc.setQueryData(reportKeys.detail(report.number), report);
      void qc.invalidateQueries({ queryKey: ["reports", "feed"] });
      void qc.invalidateQueries({ queryKey: ["cities"] });
    },
  });
}

export function useUpdateReport(id: string, number: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateReportBody) => api<{ data: ReportDetail }>(`/reports/${id}`, { method: "PATCH", body }).then((r) => r.data),
    onSuccess: (report) => qc.setQueryData(reportKeys.detail(number), report),
  });
}

export function useDeleteReport(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(`/reports/${id}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: reportKeys.all }),
  });
}

export function useSimilarReports(params: { city: string; category: string; lat: number; lng: number; text: string } | null) {
  return useQuery({
    queryKey: ["reports", "similar", params],
    enabled: !!params,
    staleTime: 60_000,
    queryFn: ({ signal }) =>
      api<{ data: SimilarReport[] }>("/reports/similar", {
        signal,
        query: params ? { city: params.city, category: params.category, lat: params.lat, lng: params.lng, text: params.text.slice(0, 500) } : {},
      }).then((r) => r.data),
  });
}

export function useReverseGeocode(point: { lat: number; lng: number } | null, city: string) {
  // Rounded to ~10 m so small pin nudges reuse the cached answer.
  const key = point ? [Math.round(point.lat * 1e4) / 1e4, Math.round(point.lng * 1e4) / 1e4] : null;
  return useQuery({
    queryKey: ["geocode", "reverse", city, key],
    enabled: !!point,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: ({ signal }) =>
      api<{ data: ReverseGeocode }>("/geocode/reverse", { signal, query: { lat: key?.[0], lng: key?.[1], city } }).then((r) => r.data),
  });
}

export function useGeocodeSearch() {
  return useMutation({
    mutationFn: (p: { q: string; city: string }) => api<{ data: GeocodeResult[] }>("/geocode/search", { query: p }).then((r) => r.data),
  });
}

/**
 * Upload with progress (fetch has no upload progress events), CSRF header included.
 * Resolves with the PENDING image; rejects with ApiError on Problem Details responses.
 */
export function uploadImage(file: Blob, kind: ImageKind, onProgress: (ratio: number) => void, signal?: AbortSignal): Promise<UploadedImage> {
  return uploadMultipart<UploadedImage>("/uploads/images", { kind }, file, onProgress, signal);
}

/** Multipart POST of one file (field `file`) with upload progress; shared by report and initiative photos. */
export function uploadMultipart<T>(
  path: string,
  query: Record<string, string> | undefined,
  file: Blob,
  onProgress: (ratio: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", buildUrl(path, query ?? {}));
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    const csrf = getCsrfToken();
    if (csrf) xhr.setRequestHeader("X-CSRF-Token", csrf);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      let payload: unknown = null;
      try {
        payload = JSON.parse(xhr.responseText);
      } catch {
        // non-JSON error page
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve((payload as { data: T }).data);
      else {
        const problem = (payload ?? {}) as ConstructorParameters<typeof ApiError>[2];
        reject(new ApiError(xhr.status, problem?.code ?? "UNKNOWN", problem));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK_ERROR"));
    xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort());
    const form = new FormData();
    form.append("file", file, file instanceof File ? file.name : "photo.jpg");
    xhr.send(form);
  });
}
