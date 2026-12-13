import type {
  AssignmentBody,
  ChangeStatusBody,
  MapPoint,
  ReopenRequest,
  ReportDetail,
  ReviewFeedbackBody,
  TriageBody,
  WorkspaceContext,
  WorkspaceOverview,
  WorkspaceReportRow,
} from "@mojgrad/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { reportKeys } from "@/features/reports/reports-api";
import { useSession } from "@/features/session/session";
import { api, isApiError } from "@/lib/api/client";

type PageMeta = { page: number; pageSize: number; total: number; totalPages: number };

export function useWorkspaceContext() {
  // Leadership and Super Admins share the shell but hold no staff membership: the staff context is not theirs to load.
  const { isStaff } = useSession();
  return useQuery({
    queryKey: ["workspace", "context"],
    enabled: isStaff,
    queryFn: () => api<{ data: WorkspaceContext }>("/workspace/context").then((r) => r.data),
    staleTime: 5 * 60_000,
  });
}

/** The city the workspace operates on: `?grad=` if the actor is staff there, else the first membership city. */
export function useWorkspaceCity(): { city: string | null; cities: { slug: string; name: string }[] } {
  const ctx = useWorkspaceContext();
  const [params] = useSearchParams();
  const cities = [...new Map((ctx.data?.memberships ?? []).map((m) => [m.city.slug, m.city])).values()];
  const wanted = params.get("grad");
  const city = cities.find((c) => c.slug === wanted)?.slug ?? cities[0]?.slug ?? null;
  return { city, cities };
}

/**
 * The staff member's area in the city (Phase 15.2): its top units, or null when the whole city is theirs (a city-wide
 * institution). The queue opens on the area, and the command centre shows it as „Moje područje".
 */
export function useWorkspaceArea(city: string | null): { id: string; name: string }[] | null {
  const ctx = useWorkspaceContext();
  return ctx.data?.areas.find((a) => a.citySlug === city)?.units ?? null;
}

export function useWorkspaceOverview(city: string | null) {
  return useQuery({
    queryKey: ["workspace", "overview", city],
    enabled: !!city,
    refetchInterval: 60_000,
    queryFn: () => api<{ data: WorkspaceOverview }>("/workspace/overview", { query: { city: city ?? undefined } }).then((r) => r.data),
  });
}

export interface QueueFilters {
  status?: string[];
  severity?: string[];
  assigned?: string;
  /** `mine`: the staff member's area or assigned to their institutions (Phase 15.2). */
  area?: "mine";
  q?: string;
  sort?: string;
  /** Only reports past their estimated resolution date (ARCHITECTURE §10.3 "Overdue"). */
  overdue?: boolean;
  page?: number;
  pageSize?: number;
}

export function useWorkspaceReports(city: string | null, f: QueueFilters) {
  return useQuery<{ data: WorkspaceReportRow[]; meta: PageMeta }>({
    queryKey: ["workspace", "reports", city, f],
    enabled: !!city,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api<{ data: WorkspaceReportRow[]; meta: PageMeta }>("/workspace/reports", {
        signal,
        query: {
          city: city ?? undefined,
          status: f.status,
          severity: f.severity,
          assigned: f.assigned,
          area: f.area,
          q: f.q && f.q.length >= 2 ? f.q : undefined,
          sort: f.sort,
          overdue: f.overdue ? "true" : undefined,
          page: f.page,
          pageSize: f.pageSize,
        },
      }),
  });
}

/** The command centre's map: open reports of the staff member's institutions in the city, or with `area` those of their area (Phase 15.2). */
export function useWorkspaceMap(city: string | null, area = false) {
  return useQuery({
    queryKey: ["workspace", "map", city, area],
    enabled: !!city,
    refetchInterval: 60_000,
    queryFn: ({ signal }) =>
      api<{ data: { points: MapPoint[]; truncated: boolean; total: number } }>("/workspace/map", {
        signal,
        query: { city: city ?? undefined, area: area ? "mine" : undefined },
      }).then((r) => r.data),
  });
}

export function useReopenRequests(city: string | null) {
  return useQuery({
    queryKey: ["workspace", "reopen", city],
    enabled: !!city,
    queryFn: () => api<{ data: ReopenRequest[]; meta: PageMeta }>("/workspace/reopen-requests", { query: { city: city ?? undefined } }),
  });
}

function useStaffMutation<TBody>(path: (id: string) => string, method: "PATCH" | "PUT" | "POST" | "DELETE") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; number: number; body?: TBody }) =>
      api<{ data: { report?: ReportDetail } | ReportDetail }>(path(id), { method, ...(body === undefined ? {} : { body }) }),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ["workspace"] });
      void qc.invalidateQueries({ queryKey: reportKeys.detail(vars.number) });
      void qc.invalidateQueries({ queryKey: ["reports", "feed"] });
    },
    // Someone else changed the report meanwhile (409): show its current state instead of the stale one.
    onError: (err, vars) => {
      if (isApiError(err) && err.status === 409) {
        void qc.invalidateQueries({ queryKey: reportKeys.detail(vars.number) });
        void qc.invalidateQueries({ queryKey: ["workspace"] });
      }
    },
  });
}

export const useChangeStatus = () => useStaffMutation<ChangeStatusBody>((id) => `/reports/${id}/status`, "PATCH");
export const useTriage = () => useStaffMutation<TriageBody>((id) => `/reports/${id}/triage`, "PATCH");
export const useAssign = () => useStaffMutation<AssignmentBody>((id) => `/reports/${id}/assignment`, "PUT");

export function useReviewFeedback() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reportId, feedbackId, body }: { reportId: string; feedbackId: string; body: ReviewFeedbackBody }) =>
      api<void>(`/reports/${reportId}/resolution-feedback/${feedbackId}/review`, { method: "POST", body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["workspace"] }),
  });
}
