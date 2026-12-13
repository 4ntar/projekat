import type { ForgotPasswordBody, LoginBody, RegisterBody, ResetPasswordBody } from "@mojgrad/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router";
import { homePathFor } from "@/features/cities/city-preference";
import { forgetThisBrowserPush } from "@/features/push/forget";
import { GUEST_SESSION, sessionQueryKey, type Session } from "@/features/session/session";
import { api, setCsrfToken } from "@/lib/api/client";

type SessionEnvelope = { data: Session };

/** Only same-site relative paths are honoured as `?next=` targets (no open redirects). */
export function safeNext(raw: string | null): string | null {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}

/** Stores the new session and moves on: `?next=` if present, else the user's home. */
export function useAuthSuccess() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (session: Session) => {
    setCsrfToken(session.csrfToken ?? null);
    queryClient.setQueryData(sessionQueryKey, session);
    void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== sessionQueryKey[0] });
    void navigate(safeNext(params.get("next")) ?? homePathFor(session.user), { replace: true });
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

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    // The API drops this session's push subscriptions; meanwhile the browser forgets its own (Phase 14.6).
    mutationFn: async () => {
      await Promise.all([forgetThisBrowserPush(), api<void>("/auth/logout", { method: "POST" })]);
    },
    onSettled: () => {
      setCsrfToken(null);
      queryClient.setQueryData(sessionQueryKey, GUEST_SESSION);
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== sessionQueryKey[0] });
      void navigate("/", { replace: true });
    },
  });
}
