import { cn } from "@/lib/utils";
import { BarChart3, Home, Map, Plus, User, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { useCurrentCitySlug } from "@/features/cities/city-preference";
import { CITY_PICKER_PATH } from "./nav-items";

function Item({ to, icon: Icon, label, end }: { to: string; icon: LucideIcon; label: string; end?: boolean }) {
  // Before a city is chosen the city items all point at the picker; none of them is the current page there.
  const placeholder = to === CITY_PICKER_PATH;
  return (
    <NavLink
      data-key-action
      to={to}
      end={end ?? false}
      aria-current={placeholder ? "false" : "page"}
      className={({ isActive }) =>
        cn(
          "flex h-[52px] w-[60px] flex-col items-center justify-center gap-[3px] rounded-full text-[11px] leading-none font-semibold tracking-[-0.01em]",
          "transition-[background-color,color,transform] duration-200 ease-out outline-none active:scale-95",
          "focus-visible:ring-[3px] focus-visible:ring-brand-300",
          isActive && !placeholder ? "bg-ink-900 text-white shadow-[0_8px_16px_-8px_rgb(8_15_28/0.7)]" : "text-ink-600 hover:text-ink-900",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className="size-[21px]" strokeWidth={isActive && !placeholder ? 2.4 : 2} aria-hidden="true" />
          <span className="max-w-full truncate px-1">{label}</span>
        </>
      )}
    </NavLink>
  );
}

/**
 * Phone/tablet navigation: a floating glass capsule (owner's request: a pill, not a full-width
 * bar). The gradient "+" in the middle is the primary action, always in thumb reach (spec §22).
 * Notifications live behind the bell in the header.
 */
export function BottomNav() {
  const { t } = useTranslation();
  const city = useCurrentCitySlug();
  const cityPath = (sub = "") => (city ? `/${city}${sub}` : CITY_PICKER_PATH);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
      <nav aria-label={t("nav.mainNavigation")} className="glass pointer-events-auto flex h-16 items-center gap-1 rounded-full p-1.5 shadow-nav">
        <Item to={cityPath()} end icon={Home} label={t("nav.home")} />
        <Item to={cityPath("/mapa")} icon={Map} label={t("nav.map")} />
        <Link
          data-key-action
          to="/prijavi"
          aria-label={t("actions.reportProblem")}
          className={cn(
            "mx-0.5 flex size-[52px] shrink-0 items-center justify-center rounded-full bg-[image:var(--gradient-cta)] text-white",
            "shadow-[0_3px_0_0_var(--color-brand-800),0_12px_22px_-10px_rgb(136_72_218/0.8)] transition-[transform,box-shadow] duration-150",
            "outline-none hover:brightness-110 focus-visible:ring-[3px] focus-visible:ring-brand-300 active:translate-y-[2px] active:shadow-[0_1px_0_0_var(--color-brand-800)]",
          )}
        >
          <Plus className="size-6" strokeWidth={2.75} aria-hidden="true" />
        </Link>
        <Item to={cityPath("/analitika")} icon={BarChart3} label={t("nav.analyticsShort")} />
        <Item to="/profil" icon={User} label={t("nav.profile")} />
      </nav>
    </div>
  );
}
