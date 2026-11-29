import { cn } from "@/lib/utils";
import { Briefcase, ChevronsUpDown, LogIn, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useCurrentCitySlug } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";
import { ACCOUNT_NAV, PRIMARY_NAV, type NavItem } from "./nav-items";

function SideLink({ item, citySlug, badge }: { item: NavItem; citySlug: string | null; badge?: number }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to(citySlug)}
      end={item.end ?? false}
      className={({ isActive }) =>
        cn(
          "relative flex h-10 items-center gap-3 rounded-md px-3 text-body-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isActive ? "bg-green-50 font-semibold text-green-800" : "text-moss-800 hover:bg-moss-100 hover:text-foreground",
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn("size-[18px] shrink-0", isActive ? "text-green-700" : "text-moss-600")} aria-hidden="true" />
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

export function Sidebar({ cityName, unread = 0 }: { cityName: string | null; unread?: number }) {
  const { t } = useTranslation();
  const citySlug = useCurrentCitySlug();
  const { user, isStaff } = useSession();
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col border-r border-moss-200 bg-surface lg:flex">
      <div className="flex h-16 items-center px-5">
        <Link to={citySlug ? `/${citySlug}` : "/"} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
      </div>
      <div className="px-3">
        <Link
          to="/gradovi"
          className="flex h-12 items-center gap-3 rounded-lg border border-moss-200 bg-moss-50 px-3 transition-colors outline-none hover:border-moss-300 hover:bg-moss-100 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-green-900 text-white">
            <MapPin className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-caption leading-tight text-muted-foreground">{t("nav.chooseCity")}</span>
            <span className="block truncate text-body-sm leading-tight font-semibold">{cityName ?? "—"}</span>
          </span>
          <ChevronsUpDown className="size-4 text-moss-600" aria-hidden="true" />
        </Link>
      </div>
      <nav aria-label={t("nav.mainNavigation")} className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3">
        {PRIMARY_NAV.map((item) => (
          <SideLink key={item.key} item={item} citySlug={citySlug} />
        ))}
        {user && (
          <div className="pt-5">
            <p className="px-3 pb-1.5 text-overline text-muted-foreground uppercase">{t("nav.account")}</p>
            {ACCOUNT_NAV.map((item) => (
              <SideLink key={item.key} item={item} citySlug={citySlug} {...(item.key === "activity" ? { badge: unread } : {})} />
            ))}
          </div>
        )}
      </nav>
      <div className="border-t border-moss-200 p-3">
        {user ? (
          <>
            {isStaff && (
              <Link
                to="/radni-prostor"
                className="mb-2 flex h-10 items-center gap-3 rounded-md bg-green-900 px-3 text-body-sm font-semibold text-white outline-none hover:bg-green-800 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Briefcase className="size-[18px]" aria-hidden="true" />
                {t("nav.workspace")}
              </Link>
            )}
            <div className="flex items-center gap-3 rounded-md px-2 py-1.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-green-100 text-body-sm font-bold text-green-800">
                {user.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1 truncate text-body-sm font-semibold">{user.displayName}</span>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <Button asChild>
              <Link to="/prijavi-se">
                <LogIn aria-hidden="true" />
                {t("nav.signIn")}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/registracija">{t("nav.register")}</Link>
            </Button>
          </div>
        )}
      </div>
    </aside>
  );
}
