// Every zod-validated form renders FormField, so the Bosnian error map loads with the first form
// instead of in the app entry (keeps zod out of the initial bundle, ARCHITECTURE §8.8).
import "@/lib/zod-setup";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/ui/input";
import { isApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";

interface ControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

interface FormFieldProps {
  label: string;
  hint?: ReactNode;
  error?: string | undefined;
  optional?: boolean;
  className?: string;
  children: (control: ControlProps) => ReactNode;
}

/** Label + control + hint + error, wired for screen readers (DESIGN_SYSTEM §11 forms). */
export function FormField({ label, hint, error, optional, className, children }: FormFieldProps) {
  const { t } = useTranslation();
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("space-y-2", className)}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-body-sm font-bold text-ink-900">
        {label}
        {optional && <span className="text-caption font-medium text-ink-600">{t("forms.optional")}</span>}
      </label>
      {children({ id, ...(describedBy ? { "aria-describedby": describedBy } : {}), ...(error ? { "aria-invalid": true as const } : {}) })}
      {error && (
        <p id={errorId} className="flex items-start gap-1.5 text-body-sm font-semibold text-danger-fg">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="text-caption text-ink-600">
          {hint}
        </p>
      )}
    </div>
  );
}

/** Password input with a show/hide toggle (spec: easy on phones, no paste blocking). */
export function PasswordInput({ className, ...props }: ComponentProps<"input">) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className={cn("pr-14", className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? t("forms.hidePassword") : t("forms.showPassword")}
        aria-pressed={visible}
        className="absolute top-1/2 right-1.5 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-ink-600 outline-none hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-[3px] focus-visible:ring-brand-300"
      >
        {visible ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Form-level message (server errors, success notes). Announced politely. */
export function FormAlert({ tone = "danger", children }: { tone?: "danger" | "success" | "info"; children: ReactNode }) {
  const styles = {
    danger: "bg-danger-tint text-danger-fg",
    success: "bg-success-tint text-success-fg",
    info: "bg-info-tint text-info-fg",
  } as const;
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-2xl px-4 py-3 text-body-sm font-semibold", styles[tone])}>
      {children}
    </div>
  );
}

/**
 * Maps a Problem Details response onto the form: field errors go to their inputs, anything
 * else is returned as a form-level message.
 */
export function applyServerErrors<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>, fallback: string): string | null {
  if (!isApiError(err)) return fallback;
  let unmatched = false;
  for (const fe of err.fieldErrors) {
    if (fe.path) setError(fe.path as Path<T>, { type: "server", message: fe.message });
    else unmatched = true;
  }
  if (err.fieldErrors.length && !unmatched) return null;
  if (err.code === "NETWORK_ERROR") return "Nema veze sa serverom. Provjeri internet i pokušaj ponovo.";
  return err.detail ?? fallback;
}
