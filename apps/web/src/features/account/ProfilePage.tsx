import { BadgeCheck, Briefcase, ChevronRight, CircleHelp, FileText, Globe, HardHat, KeyRound, Landmark, Lock, LogOut, MailWarning, Settings2, ShieldCheck, Sparkles, UserPen } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { EmailAddress } from "@/components/patterns/EmailAddress";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { useLogout } from "@/features/auth/auth-api";
import { useSession } from "@/features/session/session";
import { Avatar } from "@/layouts/TopBars";
import { formatDate } from "@/lib/format";
import { useMe, useMyRecognitions } from "./account-api";
import { RecognitionsSection } from "./Recognitions";
import "@/i18n/areas/account";

function MenuRow({ to, icon, label, tone = "bg-ink-100 text-ink-700" }: { to: string; icon: ReactNode; label: string; tone?: string }) {
  return (
    <li>
      <Link
        to={to}
        className="flex min-h-14 items-center gap-3.5 px-4 py-2.5 transition-colors outline-none hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:ring-[3px] focus-visible:ring-brand-300 focus-visible:ring-inset"
      >
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${tone}`}>{icon}</span>
        <span className="flex-1 text-body font-semibold text-ink-900">{label}</span>
        <ChevronRight className="size-5 text-ink-400" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function Component() {
  const { t } = useTranslation();
  const me = useMe();
  const recognitions = useMyRecognitions();
  const logout = useLogout();
  const { isModerator, isSuperAdmin, isStaff, isWorker, isLeader } = useSession();
  const user = me.data;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("account.profileTitle")} · MojGrad.ba`}</title>
      <h1 className="sr-only">{t("account.profileTitle")}</h1>

      <section className="surface-card relative overflow-hidden p-6 text-center sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[image:var(--gradient-brand)] opacity-25" aria-hidden="true" />
        {user ? (
          <>
            <Avatar name={user.displayName} className="relative mx-auto size-24 text-[2.25rem] ring-4" />
            <p className="relative mt-4 text-h2 text-ink-900">{user.displayName}</p>
            <p className="mt-1 text-body-sm text-ink-600">
              <EmailAddress email={user.email} />
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {user.emailVerified ? (
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-success-tint px-3 text-caption font-bold text-success-fg">
                  <BadgeCheck className="size-4" aria-hidden="true" /> {t("account.verified")}
                </span>
              ) : (
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-warning-tint px-3 text-caption font-bold text-warning-fg">
                  <MailWarning className="size-4" aria-hidden="true" /> {t("account.notVerified")}
                </span>
              )}
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-ink-100 px-3 text-caption font-bold text-ink-700">
                {user.isProfilePublic ? <Globe className="size-4" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
                {user.isProfilePublic ? t("account.publicProfile") : t("account.privateProfile")}
              </span>
            </div>
            <p className="mt-4 text-caption text-ink-600">{t("account.memberSince", { date: formatDate(user.createdAt) })}</p>
            {user.isProfilePublic && (
              <Button asChild variant="subtle" size="sm" className="mt-4">
                <Link to={`/korisnici/${user.id}`}>{t("account.viewPublic")}</Link>
              </Button>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <Skeleton className="size-24 rounded-full" />
            <Skeleton className="h-7 w-48 rounded-xl" />
            <Skeleton className="h-4 w-40 rounded-lg" />
          </div>
        )}
      </section>

      <RecognitionsSection
        perspective="own"
        recognitions={recognitions.data}
        error={recognitions.isError ? recognitions.error : undefined}
        onRetry={() => void recognitions.refetch()}
      />

      <nav aria-label={t("account.profileTitle")} className="surface-card mt-4 overflow-hidden">
        <ul className="divide-y divide-ink-100">
          <MenuRow to="/moje-prijave" icon={<FileText className="size-5" aria-hidden="true" />} label={t("account.menu.myReports")} tone="bg-coral-100 text-coral-700" />
          {isStaff && <MenuRow to="/radni-prostor" icon={<Briefcase className="size-5" aria-hidden="true" />} label={t("nav.workspace")} tone="bg-brand-600 text-white" />}
          {!isStaff && (isLeader || isSuperAdmin) && (
            <MenuRow to="/radni-prostor/grad" icon={<Landmark className="size-5" aria-hidden="true" />} label={t("nav.cityOverview")} tone="bg-brand-600 text-white" />
          )}
          {isWorker && <MenuRow to="/zadaci" icon={<HardHat className="size-5" aria-hidden="true" />} label={t("nav.myTasks")} tone="bg-iris-100 text-iris-700" />}
          {isModerator && <MenuRow to="/moderacija" icon={<ShieldCheck className="size-5" aria-hidden="true" />} label={t("account.menu.moderation")} tone="bg-warning-tint text-warning-fg" />}
          {isSuperAdmin && <MenuRow to="/admin" icon={<Settings2 className="size-5" aria-hidden="true" />} label={t("account.menu.admin")} tone="bg-ink-900 text-white" />}
          <MenuRow to="/postavke#profil" icon={<UserPen className="size-5" aria-hidden="true" />} label={t("account.menu.settings")} tone="bg-brand-100 text-brand-700" />
          <MenuRow to="/postavke#sigurnost" icon={<KeyRound className="size-5" aria-hidden="true" />} label={t("account.menu.security")} tone="bg-iris-100 text-iris-700" />
          <MenuRow to="/postavke#pristupacnost" icon={<Sparkles className="size-5" aria-hidden="true" />} label={t("account.menu.accessibility")} tone="bg-aqua-100 text-aqua-700" />
          <MenuRow to="/privatnost" icon={<Lock className="size-5" aria-hidden="true" />} label={t("account.menu.privacy")} />
          <MenuRow to="/o-platformi" icon={<CircleHelp className="size-5" aria-hidden="true" />} label={t("account.menu.about")} />
        </ul>
      </nav>

      <Button variant="secondary" size="lg" className="mt-6 w-full text-danger-fg" loading={logout.isPending} onClick={() => logout.mutate()}>
        <LogOut aria-hidden="true" />
        {t("account.signOut")}
      </Button>
    </div>
  );
}
