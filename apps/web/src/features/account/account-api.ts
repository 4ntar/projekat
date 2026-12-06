import type { ChangePasswordBody, DeleteAccountBody, Me, MyRecognitions, PublicProfile, SessionInfo, UpdateMeBody } from "@mojgrad/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sessionQueryKey } from "@/features/session/session";
import { api } from "@/lib/api/client";

const meKey = ["me"] as const;
const sessionsKey = ["me", "sessions"] as const;

export function useMe() {
  return useQuery({ queryKey: meKey, queryFn: () => api<{ data: Me }>("/users/me").then((r) => r.data) });
}

export function useUpdateMe() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMeBody) => api<{ data: Me }>("/users/me", { method: "PATCH", body }).then((r) => r.data),
    onSuccess: (me) => {
      qc.setQueryData(meKey, me);
      void qc.invalidateQueries({ queryKey: sessionQueryKey });
    },
  });
}

export function useChangePassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ChangePasswordBody) => api<void>("/users/me/password", { method: "PUT", body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: sessionsKey }),
  });
}

/** Own recognitions (Phase 12.3): the list the public profile shows, also while the profile is private. */
export function useMyRecognitions() {
  return useQuery({
    queryKey: ["me", "recognitions"],
    queryFn: () => api<{ data: MyRecognitions }>("/users/me/recognitions").then((r) => r.data.recognitions),
  });
}

export function useMySessions() {
  return useQuery({ queryKey: sessionsKey, queryFn: () => api<{ data: SessionInfo[] }>("/users/me/sessions").then((r) => r.data) });
}

export function useRevokeSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string | "others") =>
      api<void>(sessionId === "others" ? "/users/me/sessions" : `/users/me/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: sessionsKey }),
  });
}

export function useDeleteAccount() {
  return useMutation({ mutationFn: (body: DeleteAccountBody) => api<void>("/users/me", { method: "DELETE", body }) });
}

export function usePublicProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ["users", userId],
    queryFn: () => api<{ data: PublicProfile }>(`/users/${encodeURIComponent(userId ?? "")}`).then((r) => r.data),
    enabled: !!userId,
    retry: false,
  });
}
