import { cn } from "@/lib/utils";
import { Bell, ChevronDown, MapPin, Plus, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { BrandMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useCurrentCitySlug } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";

const iconButton =
  "relative inline-flex size-11 items-center justify-center rounded-full text-ink-800 outline-none transition-colors hover:bg-white/80 focus-visible:ring-[3px] focus-visible:ring-brand-300";

function BellLink({ unread, className }: { unread: number; className?: string }) {
  const { t } = useTranslation();
  return (
    // Named by its content, so the visible count is always part of the accessible name (WCAG 2.5.3):
    // "Obavijesti 3 nepročitane".
    <Link to="/aktivnosti" className={cn(iconButton, className)}>
      <Bell className="size-[22px]" strokeWidth={2} aria-hidden="true" />
      <span className="sr-only">{t("nav.notifications")}</span>
      {unread > 0 && (
        <>
          <span className="absolute top-1.5 right-1.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[11px] leading-[18px] font-bold text-white tabular ring-2 ring-canvas">
            {unread > 99 ? "99+" : unread}
          </span>
          <span className="sr-only"> {t("nav.unread", { count: unread })}</span>
        </>
      )}
    </Link>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "flex size-10 items-center justify-center rounded-full bg-[image:var(--gradient-brand)] text-body-sm font-extrabold text-white shadow-sm ring-2 ring-white",
        className,
      )}
      aria-hidden="true"
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Phone header: mark, city capsule, search and notifications, on frosted glass. */
export function MobileHeader({ cityName, unread = 0 }: { cityName: string | null; unread?: number }) {
  const { t } = useTranslation();
  const city = useCurrentCitySlug();
  const { isInstitutionAccount } = useSession();
  return (
    <header className="glass sticky top-0 z-30 flex h-[var(--app-header-h)] items-center gap-2 border-x-0 border-t-0 border-b-ink-900/[0.06] px-3 lg:hidden">
      <Link to={city ? `/${city}` : "/"} className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
        <BrandMark className="size-9" />
        <span className="sr-only">MojGrad.ba</span>
      </Link>
      <Link
        to="/gradovi"
        className="inline-flex h-10 min-w-0 items-center gap-1.5 rounded-full bg-white/80 pr-3 pl-2.5 text-body-sm font-bold text-ink-900 shadow-xs ring-1 ring-ink-900/[0.06] outline-none hover:bg-white focus-visible:ring-[3px] focus-visible:ring-brand-300"
        aria-label={`${t("nav.chooseCity")}: ${cityName ?? "—"}`}
      >
        <MapPin className="size-4 shrink-0 text-brand-600" strokeWidth={2.4} aria-hidden="true" />
        <span className="truncate">{cityName ?? t("nav.chooseCity")}</span>
        <ChevronDown className="size-4 shrink-0 text-ink-500" aria-hidden="true" />
      </Link>
      <div className="ml-auto flex items-center">
        <Link to={city ? `/${city}/prijave?trazi=1` : "/gradovi"} className={iconButton} aria-label={t("actions.search")}>
          <Search className="size-[22px]" strokeWidth={2} aria-hidden="true" />
        </Link>
        {!isInstitutionAccount && <BellLink unread={unread} />}
      </div>
    </header>
  );
}

/** Desktop utility bar: city-scoped search, the primary action, notifications, account. */
export function DesktopTopBar({ unread = 0 }: { unread?: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const city = useCurrentCitySlug();
  const { user, isInstitutionAccount } = useSession();
  return (
    <header className="glass sticky top-0 z-30 hidden h-[var(--app-header-h)] items-center gap-4 border-x-0 border-t-0 border-b-ink-900/[0.06] px-6 lg:flex xl:px-8">
      <form
        role="search"
        className="relative w-full max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get("q")?.toString().trim();
          if (city) void navigate(`/${city}/prijave${q ? `?q=${encodeURIComponent(q)}` : ""}`);
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-4 z-10 size-[18px] -translate-y-1/2 text-ink-500" aria-hidden="true" />
        <input
          name="q"
          type="search"
          placeholder={t("search.placeholder")}
          aria-label={t("search.label")}
          className="glass h-12 w-full rounded-full pr-4 pl-11 text-body-sm font-medium shadow-sm outline-none placeholder:text-ink-500 focus-visible:ring-4 focus-visible:ring-brand-500/20"
        />
      </form>
      <div className="ml-auto flex items-center gap-2">
        {/* Citizens report; an institution's account reads the public app and returns through its bar (ADR 029). */}
        {!isInstitutionAccount && (
          <Button asChild>
            <Link to="/prijavi">
              <Plus aria-hidden="true" strokeWidth={2.75} />
              {t("actions.reportProblem")}
            </Link>
          </Button>
        )}
        {isInstitutionAccount ? null : user ? (
          <>
            <BellLink unread={unread} />
            <Link to="/profil" className="rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300" aria-label={t("nav.profile")}>
              <Avatar name={user.displayName} />
            </Link>
          </>
        ) : (
          <Button asChild variant="secondary">
            <Link to="/prijavi-se">{t("nav.signIn")}</Link>
          </Button>
        )}
      </div>
    </header>
  );
}
