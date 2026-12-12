import { ArrowUpRight, HardHat, Landmark, LayoutDashboard, ListChecks, Megaphone, RefreshCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useMatch, useSearchParams } from "react-router";
import { Logo } from "@/components/brand/Logo";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { Aurora } from "@/components/effects/Aurora";
import { useOverviewCity } from "@/features/leadership/leadership-api";
import { useSession } from "@/features/session/session";
import { useWorkspaceCity, useWorkspaceContext } from "@/features/workspace/workspace-api";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "@/components/patterns/OfflineBanner";
import { SkipLink } from "./SkipLink";
import "@/i18n/areas/workspace";

/**
 * Staff shell: institution context bar, compact navigation, wide content for tables. City and municipal leadership
 * (ADR 027) and Super Admins share it for the city overview, the one tab they see unless they are also staff.
 */
export function WorkspaceLayout() {
  const { t } = useTranslation();
  const { session, isStaff, isLeader, isSuperAdmin } = useSession();
  const ctx = useWorkspaceContext();
  const onOverview = !!useMatch("/radni-prostor/grad");
  const staffCity = useWorkspaceCity();
  const overviewCity = useOverviewCity();
  const { city, cities } = onOverview ? overviewCity : staffCity;
  const [params, setParams] = useSearchParams();
  const membership = ctx.data?.memberships.find((m) => m.city.slug === city);
  const leadership = session.leadershipMemberships.find((m) => m.citySlug === city);
  const institutionName = onOverview ? (leadership?.institutionName ?? (isSuperAdmin ? t("workspace.nav.platformAdmin") : "…")) : (membership?.institution.name ?? "…");
  const q = city ? `?grad=${city}` : "";
  const items = [
    ...(isStaff
      ? [
          { to: `/radni-prostor${q}`, end: true, icon: LayoutDashboard, label: t("workspace.nav.overview") },
          { to: `/radni-prostor/prijave${q}`, icon: ListChecks, label: t("workspace.nav.queue") },
          { to: `/radni-prostor/ponovno-otvaranje${q}`, icon: RefreshCcw, label: t("workspace.nav.reopen") },
          { to: `/radni-prostor/obavjestenja${q}`, icon: Megaphone, label: t("workspace.nav.announcements") },
          { to: `/radni-prostor/radnici${q}`, icon: HardHat, label: t("workspace.nav.field") },
        ]
      : []),
    ...(isLeader || isSuperAdmin ? [{ to: `/radni-prostor/grad${q}`, icon: Landmark, label: t("workspace.nav.cityOverview") }] : []),
  ];
  return (
    <div className="relative isolate min-h-dvh">
      <Aurora intensity="soft" fixed />
      <SkipLink />
      <OfflineBanner />
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0 border-b-ink-900/[0.06]">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-3 px-4 sm:px-6">
          <Link to="/radni-prostor" className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
            <Logo compact />
            <span className="sr-only">{t("workspace.title")}</span>
          </Link>
          <div className="min-w-0">
            <p className="text-caption font-bold text-brand-700 uppercase">{t("workspace.title")}</p>
            {/* The name truncates in its own span: `truncate` on the flex row clipped it without an ellipsis (VA-49). */}
            <p className="flex min-w-0 items-center gap-2 text-body-sm font-bold text-ink-900">
              <span className="truncate">{institutionName}</span>
              {!onOverview && membership?.institution.verification === "SIMULATED" && <SimulationBadge className="hidden shrink-0 sm:inline-flex" />}
            </p>
          </div>
          {/* The city overview has its own city filter, with its municipality and period filters. */}
          {cities.length > 1 && !onOverview && (
            <label className="ml-2 hidden items-center gap-2 text-body-sm font-semibold sm:flex">
              <span className="sr-only">{t("workspace.nav.city")}</span>
              <select
                value={city ?? ""}
                onChange={(e) => {
                  const next = new URLSearchParams(params);
                  next.set("grad", e.target.value);
                  setParams(next);
                }}
                className="h-10 rounded-full border border-input bg-surface px-3 pr-8 text-body-sm font-semibold"
              >
                {cities.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Link
            to={city ? `/${city}` : "/"}
            className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-body-sm font-bold text-ink-800 outline-none hover:bg-white/80 focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            {t("workspace.nav.publicApp")}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
        {/* Phones: the five labels do not fit one row, and a scroller clipped the current tab. Inactive tabs show
            their icon only (label kept for screen readers, tooltip on hover); the current one keeps its label. */}
        {items.length > 1 && (
          <nav aria-label={t("workspace.title")} className="mx-auto flex max-w-[90rem] gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
            {items.map(({ to, end, icon: Icon, label }) => (
              <NavLink
                key={label}
                to={to}
                end={end ?? false}
                title={label}
                className={({ isActive }) =>
                  cn(
                    "inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-full text-body-sm font-bold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:px-4",
                    isActive ? "bg-ink-900 px-4 text-white" : "px-3 text-ink-700 hover:bg-white/80",
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className="size-4" aria-hidden="true" />
                    <span className={cn(!isActive && "sr-only sm:not-sr-only")}>{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-[90rem] px-4 pt-6 pb-16 outline-none sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
