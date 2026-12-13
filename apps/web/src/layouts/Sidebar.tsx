import { cn } from "@/lib/utils";
import { Briefcase, ChevronsUpDown, HardHat, Landmark, LogIn, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useCurrentCitySlug } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";
import { ACCOUNT_NAV, ADMIN_NAV, CITY_PICKER_PATH, MODERATION_NAV, PRIMARY_NAV, TASKS_NAV, type NavItem } from "./nav-items";
import { Avatar } from "./TopBars";

function SideLink({ item, citySlug, badge }: { item: NavItem; citySlug: string | null; badge?: number }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const to = item.to(citySlug);
  // Before a city is chosen every city page points at the picker; none of them is the current page there.
  const placeholder = to === CITY_PICKER_PATH;
  return (
    <NavLink
      to={to}
      end={item.end ?? false}
      aria-current={placeholder ? "false" : "page"}
      className={({ isActive }) =>
        cn(
          "relative flex h-11 items-center gap-3 rounded-2xl px-3.5 text-body-sm font-semibold transition-[background-color,color] duration-150 outline-none",
          "focus-visible:ring-[3px] focus-visible:ring-brand-300",
          isActive && !placeholder ? "bg-ink-900 text-white shadow-[0_8px_18px_-10px_rgb(8_15_28/0.7)]" : "text-ink-700 hover:bg-white/80 hover:text-ink-900",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn("size-[19px] shrink-0", isActive && !placeholder ? "text-white" : "text-ink-500")} strokeWidth={2.1} aria-hidden="true" />
          <span className="truncate">{t(`nav.${item.key}`)}</span>
          {!!badge && (
            <span className="ml-auto min-w-5 rounded-full bg-danger px-1.5 text-center text-[11px] leading-5 font-bold text-white tabular">
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/** Desktop navigation: a floating frosted panel, the large-screen sibling of the pill nav. */
export function Sidebar({ cityName, unread = 0 }: { cityName: string | null; unread?: number }) {
  const { t } = useTranslation();
  const citySlug = useCurrentCitySlug();
  const { user, isStaff, isWorker, isLeader, isModerator, isSuperAdmin, isInstitutionAccount, roleHome } = useSession();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 p-3 lg:block">
      <div className="glass flex h-full flex-col rounded-[28px] shadow-lg">
        <div className="flex h-[72px] items-center px-5">
          <Link to={citySlug ? `/${citySlug}` : "/"} className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
            <Logo />
          </Link>
        </div>
        <div className="px-3">
          <Link
            to="/gradovi"
            className="flex h-14 items-center gap-3 rounded-2xl bg-white/80 px-3 shadow-xs ring-1 ring-ink-900/[0.05] transition-colors outline-none hover:bg-white focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-[image:var(--gradient-brand)] text-white shadow-sm">
              <MapPin className="size-[18px]" strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-caption leading-tight font-medium text-muted-foreground">{t("nav.chooseCity")}</span>
              <span className="block truncate text-body-sm leading-tight font-bold">{cityName ?? "—"}</span>
            </span>
            <ChevronsUpDown className="size-4 text-ink-500" aria-hidden="true" />
          </Link>
        </div>
        <nav aria-label={t("nav.mainNavigation")} className="mt-4 flex-1 space-y-1 overflow-y-auto px-3">
          {PRIMARY_NAV.map((item) => (
            <SideLink key={item.key} item={item} citySlug={citySlug} />
          ))}
          {/* An institution's account has its notifications, settings and tasks in its own interface (ADR 029). */}
          {user && !isInstitutionAccount && (
            <div className="pt-5">
              <p className="px-3.5 pb-2 text-overline text-ink-600 uppercase">{t("nav.account")}</p>
              {ACCOUNT_NAV.map((item) => (
                <SideLink key={item.key} item={item} citySlug={citySlug} {...(item.key === "activity" ? { badge: unread } : {})} />
              ))}
              {isWorker && <SideLink item={TASKS_NAV} citySlug={citySlug} />}
              {isModerator && <SideLink item={MODERATION_NAV} citySlug={citySlug} />}
              {isSuperAdmin && <SideLink item={ADMIN_NAV} citySlug={citySlug} />}
            </div>
          )}
        </nav>
        <div className="p-3">
          {user ? (
            <>
              {/* Staff open their workspace; city leadership and Super Admins its city overview (ADR 027); workers their tasks. */}
              {(roleHome || isSuperAdmin) && (
                <Link
                  to={roleHome ?? "/radni-prostor/grad"}
                  className="mb-2 flex h-11 items-center gap-3 rounded-2xl bg-[image:var(--gradient-cta)] px-3.5 text-body-sm font-bold text-white shadow-glow outline-none hover:brightness-110 focus-visible:ring-[3px] focus-visible:ring-brand-300"
                >
                  {isStaff ? (
                    <Briefcase className="size-[18px]" aria-hidden="true" />
                  ) : isLeader || isSuperAdmin ? (
                    <Landmark className="size-[18px]" aria-hidden="true" />
                  ) : (
                    <HardHat className="size-[18px]" aria-hidden="true" />
                  )}
                  {t(isStaff ? "nav.workspace" : isLeader || isSuperAdmin ? "nav.cityOverview" : "nav.myTasks")}
                </Link>
              )}
              <div className="flex items-center gap-3 rounded-2xl bg-white/70 px-2.5 py-2 ring-1 ring-ink-900/[0.05]">
                <Avatar name={user.displayName} className="size-9" />
                <span className="min-w-0 flex-1 truncate text-body-sm font-bold">{user.displayName}</span>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-3 rounded-3xl bg-white/70 p-3 ring-1 ring-ink-900/[0.05]">
              <Button asChild>
                <Link to="/prijavi-se">
                  <LogIn aria-hidden="true" />
                  {t("nav.signIn")}
                </Link>
              </Button>
              <Button asChild variant="tertiary" size="sm">
                <Link to="/registracija">{t("nav.register")}</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
