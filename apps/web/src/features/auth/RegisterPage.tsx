import { zodResolver } from "@hookform/resolvers/zod";
import { registerBodySchema } from "@mojgrad/shared";
import { MailCheck } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Trans, useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { applyServerErrors, FormAlert, FormField, PasswordInput } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { readStoredCity } from "@/features/cities/city-preference";
import { useCities } from "@/features/cities/cities";
import { AuthHeading } from "@/layouts/AuthLayout";
import { GoogleSignIn } from "./GoogleButton";
import { cn } from "@/lib/utils";
import { useAuthSuccess, useRegister, useResendVerification } from "./auth-api";

const linkClass = "rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300";

function CheckEmail({ email }: { email: string }) {
  const { t } = useTranslation();
  const resend = useResendVerification();
  return (
    <div className="text-center">
      <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-[image:var(--gradient-brand)] text-white shadow-glow">
        <MailCheck className="size-8" strokeWidth={2} aria-hidden="true" />
      </span>
      <h1 className="mt-6 text-h1 text-ink-900">{t("auth.register.checkTitle")}</h1>
      <p className="mt-3 text-body wrap-anywhere text-ink-700">{t("auth.register.checkText", { email })}</p>
      <p className="mt-2 text-body-sm text-ink-600">{t("auth.register.checkSpam")}</p>
      <div className="mt-7 space-y-3">
        {resend.isSuccess && <FormAlert tone="success">{t("auth.register.resent")}</FormAlert>}
        {resend.isError && <FormAlert>{applyServerErrors(resend.error, () => undefined, t("forms.genericError"))}</FormAlert>}
        <Button variant="secondary" className="w-full" loading={resend.isPending} onClick={() => resend.mutate(email)}>
          {t("auth.register.resend")}
        </Button>
      </div>
    </div>
  );
}

export function Component() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const register = useRegister();
  const onSession = useAuthSuccess();
  const cities = useCities();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(registerBodySchema),
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      primaryCitySlug: readStoredCity() ?? undefined,
      acceptTerms: false as unknown as true,
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const res = await register.mutateAsync(values);
      if ("user" in res.data) onSession(res.data);
      else setSentTo(values.email);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("auth.register.failed")));
    }
  });

  if (sentTo) return <CheckEmail email={sentTo} />;
  return (
    <>
      <title>{`${t("auth.register.title")} · MojGrad.ba`}</title>
      <AuthHeading title={t("auth.register.title")} subtitle={t("auth.register.subtitle")} />
      <GoogleSignIn next={params.get("next")} />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField label={t("auth.register.displayName")} hint={t("auth.register.displayNameHint")} error={errors.displayName?.message}>
          {(control) => <Input {...control} {...form.register("displayName")} autoComplete="nickname" maxLength={40} />}
        </FormField>
        <FormField label={t("auth.email")} error={errors.email?.message}>
          {(control) => (
            <Input {...control} {...form.register("email")} type="email" autoComplete="email" inputMode="email" placeholder={t("auth.emailPlaceholder")} />
          )}
        </FormField>
        <FormField label={t("auth.password")} hint={t("auth.register.passwordHint")} error={errors.password?.message}>
          {(control) => <PasswordInput {...control} {...form.register("password")} autoComplete="new-password" />}
        </FormField>
        <FormField label={t("auth.register.city")} optional error={errors.primaryCitySlug?.message}>
          {(control) => (
            <select
              {...control}
              {...form.register("primaryCitySlug", { setValueAs: (v: string) => v || undefined })}
              className={cn(fieldControlClasses, "h-13 appearance-none bg-[url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2220%22%20height%3D%2220%22%20fill%3D%22none%22%20stroke%3D%22%23596475%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22m5%208%205%205%205-5%22/%3E%3C/svg%3E')] bg-[length:20px] bg-[right_1rem_center] bg-no-repeat px-4 pr-11 text-body")}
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
                    components={{
                      terms: <Link to="/uslovi-koristenja" className={linkClass} />,
                      privacy: <Link to="/privatnost" className={linkClass} />,
                    }}
                  />
                </label>
              </div>
              {fieldState.error && <p className="text-body-sm font-semibold text-danger-fg">{fieldState.error.message}</p>}
            </div>
          )}
        />
        <Button data-key-action type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {t("auth.register.submit")}
        </Button>
      </form>
      <p className="mt-7 text-center text-body-sm text-ink-700">
        {t("auth.register.haveAccount")}{" "}
        <Link to="/prijavi-se" className={linkClass}>
          {t("auth.register.login")}
        </Link>
      </p>
    </>
  );
}
