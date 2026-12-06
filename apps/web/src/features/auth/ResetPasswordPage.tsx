import { zodResolver } from "@hookform/resolvers/zod";
import { LIMITS } from "@mojgrad/shared";
import { KeyRound } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { applyServerErrors, FormAlert, FormField, PasswordInput } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { isApiError } from "@/lib/api/client";
import { AuthHeading } from "@/layouts/AuthLayout";
import { useResetPassword } from "./auth-api";

export function Component() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const reset = useResetPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(token.length < 20);
  const schema = z
    .object({ newPassword: z.string().min(LIMITS.password.min).max(LIMITS.password.max), confirm: z.string() })
    .refine((v) => v.newPassword === v.confirm, { path: ["confirm"], message: t("auth.reset.mismatch") });
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { newPassword: "", confirm: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ newPassword }) => {
    setFormError(null);
    try {
      await reset.mutateAsync({ token, newPassword });
      toast.success(t("auth.reset.done"));
    } catch (err) {
      if (isApiError(err) && err.fieldErrors.some((f) => f.code === "invalid_token")) setLinkInvalid(true);
      else setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });

  if (linkInvalid) {
    return (
      <div className="text-center">
        <title>{`${t("auth.reset.invalidTitle")} · MojGrad.ba`}</title>
        <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-coral-100 text-coral-700">
          <KeyRound className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-h1 text-ink-900">{t("auth.reset.invalidTitle")}</h1>
        <p className="mt-3 text-body text-ink-700">{t("auth.reset.invalidText")}</p>
        <Button asChild size="lg" className="mt-7 w-full">
          <Link to="/zaboravljena-lozinka">{t("auth.reset.requestNew")}</Link>
        </Button>
      </div>
    );
  }
  return (
    <>
      <title>{`${t("auth.reset.title")} · MojGrad.ba`}</title>
      <AuthHeading title={t("auth.reset.title")} subtitle={t("auth.reset.subtitle")} />
      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <FormAlert>{formError}</FormAlert>}
        <FormField label={t("auth.reset.newPassword")} hint={t("auth.register.passwordHint")} error={errors.newPassword?.message}>
          {(control) => <PasswordInput {...control} {...form.register("newPassword")} autoComplete="new-password" />}
        </FormField>
        <FormField label={t("auth.reset.confirm")} error={errors.confirm?.message}>
          {(control) => <PasswordInput {...control} {...form.register("confirm")} autoComplete="new-password" />}
        </FormField>
        <Button data-key-action type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {t("auth.reset.submit")}
        </Button>
      </form>
    </>
  );
}
