// `/prva-prijava` (Phase 15.3, ARCHITECTURE ADR 030): the first sign-in of an account its institution made. The worker
// chooses their own password and accepts the terms; until then the API answers only this step, the session and
// sign-out, and RootLayout sends every page here.
import { zodResolver } from "@hookform/resolvers/zod";
import { firstPasswordBodySchema, type FirstPasswordBody } from "@mojgrad/shared";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Trans, useTranslation } from "react-i18next";
import { Link, Navigate } from "react-router";
import { z } from "zod";
import { applyServerErrors, FormAlert, FormField, PasswordInput } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { homePathFor } from "@/features/cities/city-preference";
import { useSession, type Session } from "@/features/session/session";
import { AuthHeading } from "@/layouts/AuthLayout";
import { api } from "@/lib/api/client";
import { toast } from "@/lib/toast";
import { useAuthSuccess, useLogout } from "./auth-api";
import "@/i18n/areas/work";

const linkClass = "rounded-sm font-bold text-brand-700 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300";

export function Component() {
  const { t } = useTranslation();
  const { user, session, isPending } = useSession();
  const onSession = useAuthSuccess();
  const logout = useLogout("/prijavi-se");
  const save = useMutation({
    mutationFn: (body: FirstPasswordBody) => api<{ data: Session }>("/auth/first-password", { method: "POST", body }).then((r) => r.data),
  });
  const [formError, setFormError] = useState<string | null>(null);
  const schema = firstPasswordBodySchema
    .extend({ confirm: z.string() })
    .refine((v) => v.newPassword === v.confirm, {
      path: ["confirm"],
      message: t("work.firstSignIn.mismatch"),
      // Also while the terms box is still empty, so both mistakes show at once.
      when: (payload) => payload.issues.every((issue) => issue.path?.[0] === "acceptTerms"),
    });
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: { newPassword: "", confirm: "", acceptTerms: false as unknown as true },
  });
  const { errors, isSubmitting } = form.formState;

  if (isPending) return null;
  if (!user) return <Navigate to="/prijavi-se" replace />;
  if (!user.mustChangePassword) return <Navigate to={homePathFor(session)} replace />;

  const institution = session.workerMemberships[0]?.institutionName;
  const onSubmit = form.handleSubmit(async ({ newPassword, acceptTerms }) => {
    setFormError(null);
    try {
      const next = await save.mutateAsync({ newPassword, acceptTerms });
      toast.success(t("work.firstSignIn.done"));
      onSession(next);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("work.firstSignIn.failed")));
    }
  });

  return (
    <>
      <title>{`${t("work.firstSignIn.title")} · MojGrad.ba`}</title>
      <AuthHeading
        title={t("work.firstSignIn.title")}
        subtitle={institution ? t("work.firstSignIn.subtitle", { institution }) : t("work.firstSignIn.subtitlePlain")}
      />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField label={t("work.firstSignIn.newPassword")} hint={t("auth.register.passwordHint")} error={errors.newPassword?.message}>
          {(control) => <PasswordInput {...control} {...form.register("newPassword")} autoComplete="new-password" />}
        </FormField>
        <FormField label={t("work.firstSignIn.confirm")} error={errors.confirm?.message}>
          {(control) => <PasswordInput {...control} {...form.register("confirm")} autoComplete="new-password" />}
        </FormField>
        <Controller
          control={form.control}
          name="acceptTerms"
          render={({ field, fieldState }) => (
            <div className="space-y-2">
              <div className="flex items-start gap-3">
                <Checkbox
                  id="first-accept-terms"
                  className="mt-0.5"
                  checked={field.value === true}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  aria-invalid={fieldState.error ? true : undefined}
                />
                <label htmlFor="first-accept-terms" className="cursor-pointer text-body-sm font-medium text-ink-800">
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
          {t("work.firstSignIn.submit")}
        </Button>
      </form>
      <p className="mt-7 text-center text-body-sm text-ink-700">
        {t("work.firstSignIn.notYou")}{" "}
        <button type="button" className={linkClass} onClick={() => logout.mutate(undefined)} disabled={logout.isPending}>
          {t("work.firstSignIn.signOut")}
        </button>
      </p>
    </>
  );
}
