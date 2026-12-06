import { zodResolver } from "@hookform/resolvers/zod";
import { resendVerificationBodySchema } from "@mojgrad/shared";
import { Loader2, MailWarning } from "lucide-react";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { toast } from "@/lib/toast";
import { FormAlert, FormField } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuthSuccess, useResendVerification, useVerifyEmail } from "./auth-api";

function ResendForm() {
  const { t } = useTranslation();
  const resend = useResendVerification();
  const form = useForm({ resolver: zodResolver(resendVerificationBodySchema.required()), defaultValues: { email: "" } });
  return (
    <form
      noValidate
      className="mt-7 space-y-4 text-left"
      onSubmit={form.handleSubmit(({ email }) => resend.mutate(email))}
    >
      {resend.isSuccess && <FormAlert tone="success">{t("auth.verify.resent")}</FormAlert>}
      <FormField label={t("auth.email")} error={form.formState.errors.email?.message}>
        {(control) => <Input {...control} {...form.register("email")} type="email" autoComplete="email" inputMode="email" />}
      </FormField>
      <Button data-key-action type="submit" size="lg" className="w-full" loading={resend.isPending}>
        {t("auth.verify.resend")}
      </Button>
    </form>
  );
}

export function Component() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const verify = useVerifyEmail();
  const onSession = useAuthSuccess();
  // Tokens are single-use: StrictMode's double effect must not send the request twice.
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current || token.length < 20) return;
    sent.current = true;
    verify.mutate(token, {
      onSuccess: (res) => {
        toast.success(t("auth.verify.success"));
        onSession(res.data);
      },
    });
  }, [token, verify, onSession, t]);

  const failed = token.length < 20 || verify.isError;
  return (
    <div className="text-center">
      <title>{`${failed ? t("auth.verify.failedTitle") : t("auth.verify.verifying")} · MojGrad.ba`}</title>
      {failed ? (
        <>
          <span className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-coral-100 text-coral-700">
            <MailWarning className="size-7" aria-hidden="true" />
          </span>
          <h1 className="mt-6 text-h1 text-ink-900">{t("auth.verify.failedTitle")}</h1>
          <p className="mt-3 text-body text-ink-700">{t("auth.verify.failedText")}</p>
          <ResendForm />
        </>
      ) : (
        <div role="status" className="py-8">
          <Loader2 className="mx-auto size-10 animate-spin text-brand-600" aria-hidden="true" />
          <p className="mt-4 text-body font-semibold text-ink-800">{t("auth.verify.verifying")}</p>
        </div>
      )}
    </div>
  );
}
