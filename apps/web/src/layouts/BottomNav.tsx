import { cn } from "@/lib/utils";
import { Bell, Home, Map, Plus, User, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { useCurrentCitySlug } from "@/features/cities/city-preference";

function Item({ to, icon: Icon, label, end, badge }: { to: string; icon: LucideIcon; label: string; end?: boolean; badge?: number }) {
  return (
    <NavLink
      to={to}
      end={end ?? false}
      className={({ isActive }) =>
        cn(
          "flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[12px] leading-none font-medium outline-none focus-visible:bg-moss-100",
          isActive ? "text-green-800" : "text-moss-700",
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full transition-colors", isActive && "bg-green-50")}>
            <Icon className="size-[22px]" strokeWidth={isActive ? 2.25 : 1.75} aria-hidden="true" />
            {!!badge && (
              <span className="absolute -top-0.5 right-1.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[11px] leading-[18px] font-bold text-white tabular">
                {badge > 99 ? "99+" : badge}
              </span>
            )}
          </span>
          <span className={cn(isActive && "font-semibold")}>{label}</span>
        </>
      )}
    </NavLink>
  );
}

/**
 * Mobile/tablet navigation. "Prijavi" sits under a gentle arch, echoing the brand mark,
 * so the primary action is unmistakable and in thumb reach (spec §22, DESIGN_SYSTEM §1.1).
 */
export function BottomNav({ unread = 0 }: { unread?: number }) {
  const { t } = useTranslation();
  const city = useCurrentCitySlug();
  const home = city ? `/${city}` : "/";
  return (
    <nav aria-label={t("nav.mainNavigation")} className="fixed inset-x-0 bottom-0 z-40 lg:hidden">
      {/* drop-shadow follows the silhouette, so the bridge arch over "Prijavi" casts its own outline */}
      <div className="flex items-end [filter:drop-shadow(0_-1px_0_var(--color-moss-200))_drop-shadow(0_-8px_18px_rgb(16_63_53/0.09))]">
        <div className="flex flex-1 bg-surface">
          <Item to={home} end icon={Home} label={t("nav.home")} />
          <Item to={city ? `/${city}/mapa` : "/gradovi"} icon={Map} label={t("nav.map")} />
        </div>
        <div className="relative -mx-px h-[78px] w-[110px] shrink-0">
          <svg viewBox="0 0 108 78" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true" focusable="false">
            <path d="M0 14h6c18 0 23-14 48-14s30 14 48 14h6v64H0Z" className="fill-surface" />
          </svg>
          <Link
            to="/prijavi"
            className="group absolute inset-x-0 top-1 flex flex-col items-center gap-1 outline-none"
            aria-label={t("actions.reportProblem")}
          >
            <span className="flex size-[50px] items-center justify-center rounded-full bg-primary text-white shadow-md ring-4 ring-surface transition-transform duration-150 group-active:scale-95 group-focus-visible:ring-green-300">
              <Plus className="size-6" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <span className="text-[12px] leading-none font-semibold text-green-800">{t("nav.report")}</span>
          </Link>
        </div>
        <div className="flex flex-1 bg-surface">
          <Item to="/aktivnosti" icon={Bell} label={t("nav.activity")} badge={unread} />
          <Item to="/profil" icon={User} label={t("nav.profile")} />
        </div>
      </div>
      <div className="h-[env(safe-area-inset-bottom)] bg-surface" />
    </nav>
  );
}
