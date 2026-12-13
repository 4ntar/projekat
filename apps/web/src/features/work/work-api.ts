// Field workers and their tasks (Phase 14.4, docs/API_DESIGN.md §5.20): server state for the worker's pages,
// the workspace's „Terenski rad" page, the report sheet's „Teren" tab and the invitation page.
import type {
  ApproveWorkTaskBody,
  CancelWorkTaskBody,
  CreateWorkTaskBody,
  InstitutionWorkers,
  MyWorkTask,
  MyWorkTasks,
  ReportWorkTasks,
  ReturnWorkTaskBody,
  SubmitWorkTaskBody,
  WorkerAccountBody,
  WorkerAccountCredentials,
  WorkerInvitation,
  WorkerInvitationPreview,
  WorkTask,
  WorkTaskState,
} from "@mojgrad/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { reportKeys } from "@/features/reports/reports-api";
import { sessionQueryKey } from "@/features/session/session";
import { api, isApiError } from "@/lib/api/client";

export const workKeys = {
  all: ["work"] as const,
  mine: () => ["work", "mine"] as const,
  myTask: (id: string) => ["work", "mine", id] as const,
  report: (reportId: string) => ["work", "report", reportId] as const,
  workspace: (city: string | null, state: WorkTaskState | null) => ["work", "workspace", city, state] as const,
  workers: (slug: string) => ["work", "workers", slug] as const,
  invitation: (token: string) => ["work", "invitation", token] as const,
};

// ── The worker ──────────────────────────────────────────────────────────────────────────────────

export function useMyTasks() {
  return useQuery({
    queryKey: workKeys.mine(),
    queryFn: ({ signal }) => api<{ data: MyWorkTasks }>("/users/me/work-tasks", { signal }).then((r) => r.data),
  });
}

export function useMyTask(id: string | undefined) {
  return useQuery({
    queryKey: workKeys.myTask(id ?? ""),
    enabled: !!id,
    // A task that is not the caller's (or no longer exists) is a 404: show it at once, do not retry.
    retry: (count, err) => !(isApiError(err) && (err.status === 404 || err.status === 403)) && count < 2,
    queryFn: ({ signal }) => api<{ data: MyWorkTask }>(`/users/me/work-tasks/${id}`, { signal }).then((r) => r.data),
  });
}

export function useSubmitTask(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SubmitWorkTaskBody) => api<{ data: MyWorkTask }>(`/users/me/work-tasks/${id}/submit`, { method: "POST", body }).then((r) => r.data),
    onSuccess: (task) => {
      qc.setQueryData(workKeys.myTask(id), task);
      void qc.invalidateQueries({ queryKey: workKeys.mine(), exact: true });
    },
    // Someone changed the task meanwhile (cancelled, reassigned): show its current state.
    onError: (err) => {
      if (isApiError(err) && (err.status === 409 || err.status === 404)) void qc.invalidateQueries({ queryKey: workKeys.mine() });
    },
  });
}

// ── Officers ────────────────────────────────────────────────────────────────────────────────────

export function useReportTasks(reportId: string | undefined) {
  return useQuery({
    queryKey: workKeys.report(reportId ?? ""),
    enabled: !!reportId,
    queryFn: ({ signal }) => api<{ data: ReportWorkTasks }>(`/reports/${reportId}/work-tasks`, { signal }).then((r) => r.data),
  });
}

export function useWorkspaceTasks(city: string | null, state: WorkTaskState | null) {
  return useQuery({
    queryKey: workKeys.workspace(city, state),
    enabled: !!city,
    refetchInterval: 60_000,
    queryFn: ({ signal }) =>
      api<{ data: WorkTask[] }>("/workspace/work-tasks", { signal, query: { city: city ?? undefined, state: state ?? undefined } }).then((r) => r.data),
  });
}

/** Task changes also change the report (approval resolves it, a new task can start the work). */
function useTaskMutation<TVars>(request: (vars: TVars) => Promise<unknown>) {
  const qc = useQueryClient();
  const refresh = (reportNumber: number) => {
    void qc.invalidateQueries({ queryKey: workKeys.all });
    void qc.invalidateQueries({ queryKey: reportKeys.detail(reportNumber) });
    void qc.invalidateQueries({ queryKey: ["workspace"] });
    void qc.invalidateQueries({ queryKey: ["reports", "feed"] });
  };
  return useMutation({
    mutationFn: (vars: TVars & { reportNumber: number }) => request(vars),
    onSuccess: (_res, vars) => refresh(vars.reportNumber),
    onError: (err, vars) => {
      if (isApiError(err) && (err.status === 409 || err.status === 404)) refresh(vars.reportNumber);
    },
  });
}

export const useCreateTask = () =>
  useTaskMutation(({ reportId, body }: { reportId: string; body: CreateWorkTaskBody }) =>
    api<{ data: WorkTask }>(`/reports/${reportId}/work-tasks`, { method: "POST", body }),
  );
export const useApproveTask = () =>
  useTaskMutation(({ taskId, body }: { taskId: string; body: ApproveWorkTaskBody }) => api<{ data: WorkTask }>(`/work-tasks/${taskId}/approve`, { method: "POST", body }));
export const useReturnTask = () =>
  useTaskMutation(({ taskId, body }: { taskId: string; body: ReturnWorkTaskBody }) => api<{ data: WorkTask }>(`/work-tasks/${taskId}/return`, { method: "POST", body }));
export const useCancelTask = () =>
  useTaskMutation(({ taskId, body }: { taskId: string; body: CancelWorkTaskBody }) => api<{ data: WorkTask }>(`/work-tasks/${taskId}/cancel`, { method: "POST", body }));

// ── Workers and invitations (an institution's staff; its admins manage) ─────────────────────────

export function useInstitutionWorkers(slug: string) {
  return useQuery({
    queryKey: workKeys.workers(slug),
    queryFn: ({ signal }) => api<{ data: InstitutionWorkers }>(`/institutions/${slug}/workers`, { signal }).then((r) => r.data),
  });
}

export function useInviteWorker(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => api<{ data: WorkerInvitation }>(`/institutions/${slug}/worker-invitations`, { method: "POST", body: { email } }).then((r) => r.data),
    onSuccess: () => void qc.invalidateQueries({ queryKey: workKeys.workers(slug) }),
  });
}

export function useRevokeInvitation(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invitationId: string) => api<void>(`/institutions/${slug}/worker-invitations/${invitationId}`, { method: "DELETE" }),
    onSettled: () => void qc.invalidateQueries({ queryKey: workKeys.workers(slug) }),
  });
}

/**
 * „Napravi račun" (ADR 030). The answer holds the temporary password: the page shows it once and keeps it only in
 * component state, never in the query cache.
 */
export function useCreateWorkerAccount(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: WorkerAccountBody) =>
      api<{ data: WorkerAccountCredentials }>(`/institutions/${slug}/worker-accounts`, { method: "POST", body }).then((r) => r.data),
    // The report sheet's list of workers a task can go to changes too.
    onSuccess: () => void qc.invalidateQueries({ queryKey: workKeys.all }),
  });
}

/** A new temporary password for a made account that awaits its first sign-in (ADR 030). */
export function useNewTemporaryPassword(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (membershipId: string) =>
      api<{ data: WorkerAccountCredentials }>(`/institutions/${slug}/workers/${membershipId}/temporary-password`, { method: "POST" }).then((r) => r.data),
    onSettled: () => void qc.invalidateQueries({ queryKey: workKeys.workers(slug) }),
  });
}

export function useRevokeWorker(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (membershipId: string) => api<void>(`/institutions/${slug}/workers/${membershipId}`, { method: "DELETE" }),
    // Their active tasks were cancelled too.
    onSettled: () => void qc.invalidateQueries({ queryKey: workKeys.all }),
  });
}

// ── The invitation link ─────────────────────────────────────────────────────────────────────────

/**
 * The invitation behind a link. `sessionReady`: a POST from a signed-in browser needs the session's CSRF
 * token, which arrives with the session, so the preview waits for it (on a fresh page load both start at once).
 */
export function useInvitationPreview(token: string, sessionReady: boolean) {
  return useQuery({
    queryKey: workKeys.invitation(token),
    enabled: sessionReady && token.length >= 20,
    retry: false,
    // The token travels in the body, never in a URL the API would log.
    queryFn: () => api<{ data: WorkerInvitationPreview }>("/worker-invitations/preview", { method: "POST", body: { token } }).then((r) => r.data),
  });
}

export function useAcceptInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      api<{ data: { institution: { slug: string; name: string } } }>("/worker-invitations/accept", { method: "POST", body: { token } }).then((r) => r.data),
    // The session now lists the worker membership (the „Moji zadaci" entry and the worker routes need it).
    onSuccess: () => qc.invalidateQueries({ queryKey: sessionQueryKey }),
  });
}
