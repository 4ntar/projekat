import { LogOut, Settings } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router";
import { Logo } from "@/components/brand/Logo";
import { Aurora } from "@/components/effects/Aurora";
import { OfflineBanner } from "@/components/patterns/OfflineBanner";
import { useLogout } from "@/features/auth/auth-api";
import { useSession } from "@/features/session/session";
import { cn } from "@/lib/utils";
import { SkipLink } from "./SkipLink";
import "@/i18n/areas/work";

const headerButton =
  "inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-body-sm font-bold text-ink-800 outline-none transition-colors hover:bg-white/80 focus-visible:ring-[3px] focus-visible:ring-brand-300 disabled:opacity-60";

/**
 * The field worker's own app (Phase 15.1, ADR 029): their tasks and their settings, nothing of the citizen app.
 * Phones first: one column, big targets; the task list is home.
 */
export function WorkerLayout() {
  const { t } = useTranslation();
  const { session } = useSession();
  const logout = useLogout("/prijavi-se");
  const institutions = [...new Set(session.workerMemberships.map((m) => m.institutionName))].join(", ");
  return (
    <div className="relative isolate min-h-dvh">
      <Aurora intensity="soft" fixed />
      <SkipLink />
      <OfflineBanner />
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0 border-b-ink-900/[0.06]">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4 sm:px-6">
          <Link to="/zadaci" className="shrink-0 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
            <Logo compact />
            <span className="sr-only">{t("work.mine.title")}</span>
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-caption font-bold text-brand-700 uppercase">{t("work.shell.title")}</p>
            <p className="truncate text-body-sm font-bold text-ink-900">{institutions}</p>
          </div>
          <NavLink
            to="/postavke"
            title={t("nav.settings")}
            className={({ isActive }) => cn(headerButton, isActive && "bg-ink-900 text-white hover:bg-ink-900")}
          >
            <Settings className="size-[18px]" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t("nav.settings")}</span>
          </NavLink>
          <button type="button" title={t("nav.signOut")} className={headerButton} disabled={logout.isPending} onClick={() => logout.mutate()}>
            <LogOut className="size-[18px]" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t("nav.signOut")}</span>
          </button>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
    </div>
  );
}
