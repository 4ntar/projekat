import type { ForgotPasswordBody, LoginBody, RegisterBody, ResetPasswordBody } from "@mojgrad/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import { homeAfterSignIn } from "@/features/cities/city-preference";
import { forgetThisBrowserPush } from "@/features/push/forget";
import { sessionQueryKey, type Session } from "@/features/session/session";
import { api, setCsrfToken } from "@/lib/api/client";

type SessionEnvelope = { data: Session };

/** Only same-site relative paths are honoured as `?next=` targets (no open redirects). */
export function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}

/** Stores the new session and moves on: `?next=` if present (an institution's account only within its own interface), else home. */
export function useAuthSuccess() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (session: Session) => {
    setCsrfToken(session.csrfToken ?? null);
    queryClient.setQueryData(sessionQueryKey, session);
    void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== sessionQueryKey[0] });
    void navigate(homeAfterSignIn(session, safeNext(params.get("next"))), { replace: true });
  };
}

export function useLogin() {
  const onSuccess = useAuthSuccess();
  return useMutation({
    mutationFn: (body: LoginBody) => api<SessionEnvelope>("/auth/login", { method: "POST", body }),
    onSuccess: (res) => onSuccess(res.data),
  });
}

/** 201 + session when e-mail is disabled (signed in at once); 202 when a verification mail went out. */
export function useRegister() {
  return useMutation({
    mutationFn: (body: RegisterBody) => api<SessionEnvelope | { data: { status: "verification_sent" } }>("/auth/register", { method: "POST", body }),
  });
}

export function useResendVerification() {
  return useMutation({
    mutationFn: (email?: string) => api<void>("/auth/verify-email/resend", { method: "POST", body: email ? { email } : {} }),
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: ForgotPasswordBody) => api<void>("/auth/forgot-password", { method: "POST", body }),
  });
}

export function useResetPassword() {
  const onSuccess = useAuthSuccess();
  return useMutation({
    mutationFn: (body: ResetPasswordBody) => api<SessionEnvelope>("/auth/reset-password", { method: "POST", body }),
    onSuccess: (res) => onSuccess(res.data),
  });
}

export function useVerifyEmail() {
  return useMutation({
    mutationFn: (token: string) => api<SessionEnvelope>("/auth/verify-email", { method: "POST", body: { token } }),
  });
}

/**
 * Signs out, then leaves with a full page load to `to` (or to the destination passed to `mutate`). A full load, so no
 * guard on the page being left races the navigation (every page of the workspace and the worker app is guarded),
 * and nothing of the signed-in session stays in memory on a shared computer.
 */
export function useLogout(to = "/") {
  return useMutation({
    // The API drops this session's push subscriptions; meanwhile the browser forgets its own (Phase 14.6).
    mutationFn: async (_destination?: string) => {
      await Promise.all([forgetThisBrowserPush(), api<void>("/auth/logout", { method: "POST" })]);
    },
    onSettled: (_data, _error, destination) => {
      setCsrfToken(null);
      window.location.replace(destination ?? to);
    },
  });
}
