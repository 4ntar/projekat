import { zodResolver } from "@hookform/resolvers/zod";
import { loginBodySchema } from "@mojgrad/shared";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { applyServerErrors, FormAlert, FormField, PasswordInput } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { AuthHeading } from "@/layouts/AuthLayout";
import { useLogin } from "./auth-api";
import { GoogleSignIn } from "./GoogleButton";

/** Reasons the Google callback sends back in ?greska= (apps/api auth.service googleCallback). */
const GOOGLE_ERRORS = ["google", "google-otkazano", "google-email", "suspendovan"] as const;

export function Component() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(loginBodySchema),
    defaultValues: { email: "", password: "", remember: true },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await login.mutateAsync(values);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("auth.login.failed")));
    }
  });

  const next = params.get("next");
  const registerHref = next ? `/registracija?next=${encodeURIComponent(next)}` : "/registracija";
  const googleError = GOOGLE_ERRORS.find((k) => k === params.get("greska"));
  return (
    <>
      <title>{`${t("auth.login.title")} · MojGrad.ba`}</title>
      <AuthHeading title={t("auth.login.title")} subtitle={t("auth.login.subtitle")} />
      {googleError && (
        <div className="mb-5">
          <FormAlert>{t(`auth.google.errors.${googleError}`)}</FormAlert>
        </div>
      )}
      <GoogleSignIn next={next} />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField label={t("auth.email")} error={errors.email?.message}>
          {(control) => (
            <Input {...control} {...form.register("email")} type="email" autoComplete="email" inputMode="email" placeholder={t("auth.emailPlaceholder")} />
          )}
        </FormField>
        <FormField label={t("auth.password")} error={errors.password?.message}>
          {(control) => <PasswordInput {...control} {...form.register("password")} autoComplete="current-password" />}
        </FormField>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Controller
            control={form.control}
            name="remember"
            render={({ field }) => (
              <label className="flex cursor-pointer items-center gap-3 text-body-sm font-medium text-ink-800">
                <Checkbox checked={field.value ?? false} onCheckedChange={(v) => field.onChange(v === true)} />
                {t("auth.login.remember")}
              </label>
            )}
          />
          <Link
            to="/zaboravljena-lozinka"
            className="rounded-sm text-body-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            {t("auth.login.forgot")}
          </Link>
        </div>
        <Button data-key-action type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {t("auth.login.submit")}
        </Button>
      </form>
      <p className="mt-7 text-center text-body-sm text-ink-700">
        {t("auth.login.noAccount")}{" "}
        <Link to={registerHref} className="rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300">
          {t("auth.login.register")}
        </Link>
      </p>
    </>
  );
}
