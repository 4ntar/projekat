import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordBodySchema, deleteAccountBodySchema, displayNameSchema } from "@mojgrad/shared";
import { useQueryClient } from "@tanstack/react-query";
import { Laptop, Smartphone, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { applyServerErrors, FormAlert, FormField, PasswordInput } from "@/components/forms/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useCities } from "@/features/cities/cities";
import { setReducedMotion, useReducedMotionPreference } from "@/features/preferences/motion";
import { usePushConfig } from "@/features/push/push-api";
import { forgetThisBrowserPush } from "@/features/push/forget";
import { PushSettings } from "@/features/push/PushSettings";
import { GUEST_SESSION, sessionQueryKey, useSession } from "@/features/session/session";
import { setCsrfToken } from "@/lib/api/client";
import { ErrorState } from "@/components/patterns/ErrorState";
import { InstallSection } from "@/pwa/InstallUi";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useChangePassword, useDeleteAccount, useMe, useMySessions, useRevokeSession, useUpdateMe } from "./account-api";
import "@/i18n/areas/account";

function Section({ id, title, children, className }: { id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("surface-card scroll-mt-24 p-5 sm:p-7", className)}>
      <h2 id={`${id}-title`} className="text-h3 text-ink-900">
        {title}
      </h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const selectClasses = cn(
  fieldControlClasses,
  "h-13 appearance-none bg-[url('data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2220%22%20height%3D%2220%22%20fill%3D%22none%22%20stroke%3D%22%23596475%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%3E%3Cpath%20d%3D%22m5%208%205%205%205-5%22/%3E%3C/svg%3E')] bg-[length:20px] bg-[right_1rem_center] bg-no-repeat px-4 pr-11 text-body",
);

const profileSchema = z.object({ displayName: displayNameSchema, primaryCitySlug: z.string(), isProfilePublic: z.boolean() });

function ProfileSection() {
  const { t } = useTranslation();
  const me = useMe();
  const cities = useCities();
  const update = useUpdateMe();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(profileSchema), defaultValues: { displayName: "", primaryCitySlug: "", isProfilePublic: true } });
  const { reset } = form;
  useEffect(() => {
    if (me.data) reset({ displayName: me.data.displayName, primaryCitySlug: me.data.primaryCitySlug ?? "", isProfilePublic: me.data.isProfilePublic });
  }, [me.data, reset]);

  if (!me.data) return <Skeleton className="h-64 rounded-3xl" />;
  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      await update.mutateAsync({ displayName: v.displayName, primaryCitySlug: v.primaryCitySlug || null, isProfilePublic: v.isProfilePublic });
      toast.success(t("account.profileSaved"));
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });
  const errors = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField label={t("account.displayName")} hint={t("auth.register.displayNameHint")} error={errors.displayName?.message}>
        {(control) => <Input {...control} {...form.register("displayName")} autoComplete="nickname" maxLength={40} />}
      </FormField>
      <FormField label={t("account.primaryCity")} error={errors.primaryCitySlug?.message}>
        {(control) => (
          <select {...control} {...form.register("primaryCitySlug")} className={selectClasses}>
            <option value="">{t("account.noCity")}</option>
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
        name="isProfilePublic"
        render={({ field }) => (
          <div className="flex items-start justify-between gap-4 rounded-2xl bg-ink-50 p-4">
            <label htmlFor="public-toggle" className="cursor-pointer">
              <span className="block text-body font-bold text-ink-900">{t("account.publicToggle")}</span>
              <span className="mt-1 block text-body-sm text-ink-600">{t("account.publicToggleHint")}</span>
            </label>
            <Switch id="public-toggle" checked={field.value} onCheckedChange={field.onChange} />
          </div>
        )}
      />
      <Button type="submit" loading={form.formState.isSubmitting} disabled={!form.formState.isDirty}>
        {t("account.saveProfile")}
      </Button>
    </form>
  );
}

function PasswordForm() {
  const { t } = useTranslation();
  const { user } = useSession();
  if (user && !user.hasPassword) return <p className="rounded-2xl bg-ink-50 p-4 text-body-sm text-ink-700">{t("account.noPassword")}</p>;
  return <PasswordChange />;
}

function PasswordChange() {
  const { t } = useTranslation();
  const change = useChangePassword();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(changePasswordBodySchema), defaultValues: { currentPassword: "", newPassword: "" } });
  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      await change.mutateAsync(v);
      form.reset();
      toast.success(t("account.passwordChanged"));
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });
  const errors = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <FormAlert>{formError}</FormAlert>}
      <FormField label={t("account.currentPassword")} error={errors.currentPassword?.message}>
        {(control) => <PasswordInput {...control} {...form.register("currentPassword")} autoComplete="current-password" />}
      </FormField>
      <FormField label={t("account.newPassword")} hint={t("auth.register.passwordHint")} error={errors.newPassword?.message}>
        {(control) => <PasswordInput {...control} {...form.register("newPassword")} autoComplete="new-password" />}
      </FormField>
      <Button type="submit" variant="secondary" loading={form.formState.isSubmitting}>
        {t("account.changePassword")}
      </Button>
    </form>
  );
}

function SessionsList() {
  const { t } = useTranslation();
  const sessions = useMySessions();
  const revoke = useRevokeSession();
  if (!sessions.data) return <Skeleton className="h-28 rounded-3xl" />;
  const others = sessions.data.filter((s) => !s.current);
  return (
    <div>
      <h3 className="text-title text-ink-900">{t("account.sessionsTitle")}</h3>
      <ul className="mt-3 divide-y divide-ink-100 rounded-3xl bg-ink-50">
        {sessions.data.map((s) => {
          const mobile = /android|iphone|ipad|mobil/i.test(s.device);
          const Icon = mobile ? Smartphone : Laptop;
          return (
            <li key={s.id} className="flex items-center gap-3 p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-ink-700 shadow-xs">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-body-sm font-bold text-ink-900">{s.device}</span>
                <span className="block text-caption text-ink-600">
                  {s.current ? t("account.thisDevice") : t("account.lastActive", { time: formatRelative(s.lastSeenAt) })}
                </span>
              </span>
              {!s.current && (
                <Button
                  variant="tertiary"
                  size="sm"
                  loading={revoke.isPending && revoke.variables === s.id}
                  onClick={() => revoke.mutate(s.id, { onSuccess: () => toast.success(t("account.deviceSignedOut")) })}
                >
                  {t("account.signOutDevice")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {others.length > 1 && (
        <Button
          variant="secondary"
          size="sm"
          className="mt-4"
          loading={revoke.isPending && revoke.variables === "others"}
          onClick={() => revoke.mutate("others", { onSuccess: () => toast.success(t("account.othersSignedOut")) })}
        >
          {t("account.signOutOthers")}
        </Button>
      )}
    </div>
  );
}

function DeleteAccount() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const del = useDeleteAccount();
  const { user } = useSession();
  // Google-only accounts confirm with the typed word alone (the API checks the same).
  const hasPassword = user?.hasPassword !== false;
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(deleteAccountBodySchema), defaultValues: { ...(hasPassword ? { password: "" } : {}), confirm: "" as "OBRIŠI" } });
  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      await del.mutateAsync(v);
      // The API dropped the account's push subscriptions; this browser forgets its own as well.
      await forgetThisBrowserPush();
      setCsrfToken(null);
      qc.clear();
      qc.setQueryData(sessionQueryKey, GUEST_SESSION);
      toast.success(t("account.deleted"));
      void navigate("/", { replace: true });
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });
  const errors = form.formState.errors;
  return (
    <div>
      <p className="text-body text-ink-700">{t("account.deleteText")}</p>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="danger" className="mt-5">
            <Trash2 aria-hidden="true" />
            {t("account.deleteButton")}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("account.deleteTitle")}</DialogTitle>
            <DialogDescription>{t("account.deleteText")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} noValidate className="mt-2 space-y-5">
            {formError && <FormAlert>{formError}</FormAlert>}
            {hasPassword && (
              <FormField label={t("account.deletePasswordLabel")} error={errors.password?.message}>
                {(control) => <PasswordInput {...control} {...form.register("password")} autoComplete="current-password" />}
              </FormField>
            )}
            <FormField label={t("account.deleteConfirmLabel")} error={errors.confirm?.message}>
              {(control) => <Input {...control} {...form.register("confirm")} autoComplete="off" spellCheck={false} />}
            </FormField>
            <Button type="submit" variant="danger" className="w-full" loading={form.formState.isSubmitting}>
              {t("account.deleteFinal")}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Web Push (Phase 14.6): only where the server has VAPID keys (ADR 028); elsewhere the section is left out. */
function PushSection() {
  const { t } = useTranslation();
  const config = usePushConfig();
  if (config.data && !config.data.enabled) return null;
  return (
    <Section id="obavjestenja" title={t("account.sections.push")}>
      {config.isPending ? (
        <Skeleton className="h-56 rounded-3xl" />
      ) : config.isError || !config.data.publicKey ? (
        <ErrorState compact error={config.error} onRetry={() => void config.refetch()} />
      ) : (
        <PushSettings publicKey={config.data.publicKey} />
      )}
    </Section>
  );
}

export function Component() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotionPreference();
  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-6 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("account.settingsTitle")} · MojGrad.ba`}</title>
      <h1 className="mb-2 text-h1 text-ink-900">{t("account.settingsTitle")}</h1>
      <Section id="profil" title={t("account.sections.profile")}>
        <ProfileSection />
      </Section>
      <Section id="sigurnost" title={t("account.sections.security")}>
        <div className="space-y-8">
          <PasswordForm />
          <SessionsList />
        </div>
      </Section>
      <Section id="pristupacnost" title={t("account.sections.accessibility")}>
        <div className="flex items-start justify-between gap-4 rounded-2xl bg-ink-50 p-4">
          <label htmlFor="motion-toggle" className="cursor-pointer">
            <span className="block text-body font-bold text-ink-900">{t("account.reduceMotion")}</span>
            <span className="mt-1 block text-body-sm text-ink-600">{t("account.reduceMotionHint")}</span>
          </label>
          <Switch id="motion-toggle" checked={reduceMotion} onCheckedChange={setReducedMotion} />
        </div>
      </Section>
      <PushSection />
      <Section id="aplikacija" title={t("account.sections.app")}>
        <InstallSection />
      </Section>
      <Section id="brisanje" title={t("account.sections.danger")}>
        <DeleteAccount />
      </Section>
    </div>
  );
}
