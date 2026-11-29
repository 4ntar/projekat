import { Bell, ChevronDown, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { ArchMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useCurrentCitySlug } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";

function BellLink({ unread }: { unread: number }) {
  const { t } = useTranslation();
  return (
    <Link
      to="/aktivnosti"
      className="relative inline-flex size-11 items-center justify-center rounded-md text-moss-800 outline-none hover:bg-moss-100 focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={unread ? `${t("nav.notifications")} (${unread})` : t("nav.notifications")}
    >
      <Bell className="size-[22px]" aria-hidden="true" />
      {unread > 0 && <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-danger ring-2 ring-background" />}
    </Link>
  );
}

/** Mobile header: mark, city pill, search and notifications. Profile lives in the bottom nav. */
export function MobileHeader({ cityName, unread = 0 }: { cityName: string | null; unread?: number }) {
  const { t } = useTranslation();
  const city = useCurrentCitySlug();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-moss-200 bg-background/95 px-3 lg:hidden">
      <Link to={city ? `/${city}` : "/"} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <ArchMark />
        <span className="sr-only">MojGrad.ba</span>
      </Link>
      <Link
        to="/gradovi"
        className="inline-flex h-10 min-w-0 items-center gap-1.5 rounded-full border border-moss-200 bg-surface pr-2.5 pl-3.5 text-body-sm font-semibold outline-none hover:bg-moss-100 focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`${t("nav.chooseCity")}: ${cityName ?? "—"}`}
      >
        <span className="truncate">{cityName ?? t("nav.chooseCity")}</span>
        <ChevronDown className="size-4 shrink-0 text-moss-600" aria-hidden="true" />
      </Link>
      <div className="ml-auto flex items-center">
        <Link
          to={city ? `/${city}/prijave?trazi=1` : "/gradovi"}
          className="inline-flex size-11 items-center justify-center rounded-md text-moss-800 outline-none hover:bg-moss-100 focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t("actions.search")}
        >
          <Search className="size-[22px]" aria-hidden="true" />
        </Link>
        <BellLink unread={unread} />
      </div>
    </header>
  );
}

/** Desktop utility bar: city-scoped search, the primary CTA, notifications, account. */
export function DesktopTopBar({ unread = 0 }: { unread?: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const city = useCurrentCitySlug();
  const { user } = useSession();
  return (
    <header className="sticky top-0 z-30 hidden h-16 items-center gap-4 border-b border-moss-200 bg-background/95 px-6 lg:flex xl:px-8">
      <form
        role="search"
        className="relative w-full max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get("q")?.toString().trim();
          if (city) void navigate(`/${city}/prijave${q ? `?q=${encodeURIComponent(q)}` : ""}`);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-moss-600" aria-hidden="true" />
        <input
          name="q"
          type="search"
          placeholder="Pretraži prijave u gradu…"
          aria-label="Pretraži prijave"
          className="h-10 w-full rounded-full border border-moss-300 bg-surface pr-4 pl-10 text-body-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary/20"
        />
      </form>
      <div className="ml-auto flex items-center gap-2">
        <Button asChild>
          <Link to="/prijavi">
            <Plus aria-hidden="true" strokeWidth={2.5} />
            {t("actions.reportProblem")}
          </Link>
        </Button>
        {user ? (
          <>
            <BellLink unread={unread} />
            <Link
              to="/profil"
              className="flex size-10 items-center justify-center rounded-full bg-green-100 text-body-sm font-bold text-green-800 outline-none hover:ring-2 hover:ring-green-200 focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t("nav.profile")}
            >
              {user.displayName.slice(0, 1).toUpperCase()}
            </Link>
          </>
        ) : (
          <Button asChild variant="tertiary">
            <Link to="/prijavi-se">{t("nav.signIn")}</Link>
          </Button>
        )}
      </div>
    </header>
  );
}
