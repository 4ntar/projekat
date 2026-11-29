import { Outlet } from "react-router";
import { DemoBanner } from "@/components/brand/DemoBanner";
import { OfflineBanner } from "@/components/patterns/OfflineBanner";
import { useCurrentCityName } from "@/features/cities/cities";
import { usePlatformMeta } from "@/features/meta/meta";
import { useUnreadCount } from "@/features/notifications/unread";
import { BottomNav } from "./BottomNav";
import { Sidebar } from "./Sidebar";
import { SiteFooter } from "./SiteFooter";
import { SkipLink } from "./SkipLink";
import { DesktopTopBar, MobileHeader } from "./TopBars";

/** Citizen-facing shell: sidebar on desktop, header + bottom navigation on phones (spec §22). */
export function PublicShell({ hideFooter = false }: { hideFooter?: boolean }) {
  const { demoMode } = usePlatformMeta();
  const cityName = useCurrentCityName();
  const unread = useUnreadCount();
  return (
    <div className="min-h-dvh">
      <SkipLink />
      {demoMode && <DemoBanner />}
      <OfflineBanner />
      <div className="flex">
        <Sidebar cityName={cityName} unread={unread} />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileHeader cityName={cityName} unread={unread} />
          <DesktopTopBar unread={unread} />
          <main id="main" tabIndex={-1} className="flex-1 pb-[calc(var(--app-bottomnav-h)+1.5rem)] outline-none lg:pb-0">
            <Outlet />
          </main>
          {!hideFooter && <SiteFooter />}
        </div>
      </div>
      <BottomNav unread={unread} />
    </div>
  );
}
