import { zodResolver } from "@hookform/resolvers/zod";
import { completeGoogleSignupBodySchema, type GoogleSignupInfo } from "@mojgrad/shared";
import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { EmailAddress } from "@/components/patterns/EmailAddress";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { readStoredCity } from "@/features/cities/city-preference";
import { useCities } from "@/features/cities/cities";
import { AuthHeading } from "@/layouts/AuthLayout";
import { api, isApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import type { Session } from "@/features/session/session";
import { useAuthSuccess } from "./auth-api";

const linkClass = "rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300";
const selectArrow =
  "appearance-none bg-[url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2220%22%20height%3D%2220%22%20fill%3D%22none%22%20stroke%3D%22%23596475%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22m5%208%205%205%205-5%22/%3E%3C/svg%3E')] bg-[length:20px] bg-[right_1rem_center] bg-no-repeat";

function CompleteForm({ info }: { info: GoogleSignupInfo }) {
  const { t } = useTranslation();
  const onSession = useAuthSuccess();
  const cities = useCities();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(completeGoogleSignupBodySchema),
    defaultValues: { displayName: info.suggestedName, primaryCitySlug: readStoredCity() ?? undefined, acceptTerms: false as unknown as true },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const res = await api<{ data: Session }>("/auth/google/signup", { method: "POST", body: values });
      onSession(res.data);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("auth.google.complete.failed")));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <FormAlert>{formError}</FormAlert>}
      <p className="rounded-2xl bg-ink-50 px-4 py-3 text-body-sm text-ink-700">
        {t("auth.google.complete.googleAccount")}
        <EmailAddress email={info.email} className="block font-semibold text-ink-900" />
      </p>
      <FormField label={t("auth.google.complete.nickname")} hint={t("auth.google.complete.nicknameHint")} error={errors.displayName?.message}>
        {(control) => <Input {...control} {...form.register("displayName")} autoComplete="nickname" maxLength={40} />}
      </FormField>
      <FormField label={t("auth.register.city")} optional error={errors.primaryCitySlug?.message}>
        {(control) => (
          <select
            {...control}
            {...form.register("primaryCitySlug", { setValueAs: (v: string) => v || undefined })}
            className={cn(fieldControlClasses, selectArrow, "h-13 px-4 pr-11 text-body")}
          >
            <option value="">{t("auth.register.cityLater")}</option>
            {(cities.data ?? []).map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <Controller
        control={form.control}
        name="acceptTerms"
        render={({ field, fieldState }) => (
          <div className="space-y-2">
            <div className="flex items-start gap-3">
              <Checkbox
                id="accept-terms"
                className="mt-0.5"
                checked={field.value === true}
                onCheckedChange={(v) => field.onChange(v === true)}
                aria-invalid={fieldState.error ? true : undefined}
              />
              <label htmlFor="accept-terms" className="cursor-pointer text-body-sm font-medium text-ink-800">
                <Trans
                  i18nKey="auth.register.terms"
                  components={{ terms: <Link to="/uslovi-koristenja" className={linkClass} />, privacy: <Link to="/privatnost" className={linkClass} /> }}
                />
              </label>
            </div>
            {fieldState.error && <p className="text-body-sm font-semibold text-danger-fg">{fieldState.error.message}</p>}
          </div>
        )}
      />
      <Button data-key-action type="submit" size="lg" className="w-full" loading={isSubmitting}>
        {t("auth.google.complete.submit")}
      </Button>
    </form>
  );
}

/** `/dovrsi-prijavu`: a new Google user confirms or edits the suggested nickname (owner's choice, 2026-12-05). */
export function Component() {
  const { t } = useTranslation();
  const info = useQuery({
    queryKey: ["auth", "google-signup"],
    queryFn: () => api<{ data: GoogleSignupInfo }>("/auth/google/signup").then((r) => r.data),
    retry: false,
    staleTime: Infinity,
  });
  const expired = info.isError && isApiError(info.error) && info.error.status === 404;
  return (
    <>
      <title>{`${t("auth.google.complete.title")} · MojGrad.ba`}</title>
      {expired ? (
        <div className="text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-ink-100 text-ink-700">
            <Clock className="size-6" aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-h2 text-ink-900">{t("auth.google.complete.expiredTitle")}</h1>
          <p className="mt-2 text-body text-ink-700">{t("auth.google.complete.expiredText")}</p>
          <Button asChild size="lg" className="mt-6 w-full">
            <Link to="/prijavi-se">{t("auth.google.complete.backToLogin")}</Link>
          </Button>
        </div>
      ) : (
        <>
          <AuthHeading title={t("auth.google.complete.title")} subtitle={t("auth.google.complete.subtitle")} />
          {info.isError ? (
            <FormAlert>{t("auth.google.complete.failed")}</FormAlert>
          ) : info.data ? (
            <CompleteForm info={info.data} />
          ) : (
            <div className="space-y-4">
              <Skeleton className="h-12 rounded-2xl" />
              <Skeleton className="h-13 rounded-full" />
              <Skeleton className="h-13 rounded-full" />
            </div>
          )}
        </>
      )}
    </>
  );
}
