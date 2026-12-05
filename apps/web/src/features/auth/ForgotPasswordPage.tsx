import { zodResolver } from "@hookform/resolvers/zod";
import { forgotPasswordBodySchema } from "@mojgrad/shared";
import { ArrowLeft, Send } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthHeading } from "@/layouts/AuthLayout";
import { useForgotPassword } from "./auth-api";

export function Component() {
  const { t } = useTranslation();
  const forgot = useForgotPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(forgotPasswordBodySchema), defaultValues: { email: "" } });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await forgot.mutateAsync(values);
      setSentTo(values.email);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });

  return (
    <>
      <title>{`${t("auth.forgot.title")} · MojGrad.ba`}</title>
      {sentTo ? (
        <div className="text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-[image:var(--gradient-brand)] text-white shadow-glow">
            <Send className="size-7" strokeWidth={2} aria-hidden="true" />
          </span>
          <h1 className="mt-6 text-h1 text-ink-900">{t("auth.forgot.sentTitle")}</h1>
          <p className="mt-3 text-body wrap-anywhere text-ink-700" role="status">
            {t("auth.forgot.sentText", { email: sentTo })}
          </p>
        </div>
      ) : (
        <>
          <AuthHeading title={t("auth.forgot.title")} subtitle={t("auth.forgot.subtitle")} />
          <form onSubmit={onSubmit} noValidate className="space-y-5">
            {formError && <FormAlert>{formError}</FormAlert>}
            <FormField label={t("auth.email")} error={errors.email?.message}>
              {(control) => (
                <Input {...control} {...form.register("email")} type="email" autoComplete="email" inputMode="email" placeholder={t("auth.emailPlaceholder")} />
              )}
            </FormField>
            <Button data-key-action type="submit" size="lg" className="w-full" loading={isSubmitting}>
              {t("auth.forgot.submit")}
            </Button>
          </form>
        </>
      )}
      <p className="mt-7 text-center">
        <Button asChild variant="tertiary" size="sm">
          <Link to="/prijavi-se">
            <ArrowLeft aria-hidden="true" />
            {t("auth.forgot.back")}
          </Link>
        </Button>
      </p>
    </>
  );
}
