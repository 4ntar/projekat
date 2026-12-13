import { Outlet } from "react-router";
import { cn } from "@/lib/utils";
import { DemoBanner } from "@/components/brand/DemoBanner";
import { Aurora } from "@/components/effects/Aurora";
import { OfflineBanner } from "@/components/patterns/OfflineBanner";
import { VerifyEmailBanner } from "@/features/auth/VerifyEmailBanner";
import { useCurrentCityName } from "@/features/cities/cities";
import { usePlatformMeta } from "@/features/meta/meta";
import { useUnreadCount } from "@/features/notifications/unread";
import { BottomNav } from "./BottomNav";
import { Sidebar } from "./Sidebar";
import { SiteFooter } from "./SiteFooter";
import { SkipLink } from "./SkipLink";
import { PublicViewBar } from "./PublicViewBar";
import { DesktopTopBar, MobileHeader } from "./TopBars";

/** Citizen-facing shell: floating sidebar on desktop, glass header + pill nav on phones (spec §22). */
export function PublicShell({ hideFooter = false, fullBleed = false }: { hideFooter?: boolean; fullBleed?: boolean }) {
  const { demoMode } = usePlatformMeta();
  const cityName = useCurrentCityName();
  const unread = useUnreadCount();
  return (
    <div className={cn("relative isolate", fullBleed ? "flex h-dvh flex-col overflow-hidden" : "min-h-dvh")}>
      <Aurora intensity="soft" fixed />
      <SkipLink />
      {demoMode && <DemoBanner />}
      <PublicViewBar />
      <OfflineBanner />
      <div className={cn("flex", fullBleed && "min-h-0 flex-1")}>
        <Sidebar cityName={cityName} unread={unread} />
        <div className={cn("flex min-w-0 flex-1 flex-col", fullBleed && "min-h-0")}>
          <MobileHeader cityName={cityName} unread={unread} />
          <DesktopTopBar unread={unread} />
          <main
            id="main"
            tabIndex={-1}
            // min-h-dvh keeps the footer below the first screen, so content arriving never pushes it
            // down in view (Lighthouse measured a 0.40 layout shift from that on report detail).
            className={cn("flex-1 outline-none", fullBleed ? "min-h-0" : hideFooter ? "pb-[calc(var(--app-bottomnav-h)+1.5rem)] lg:pb-0" : "min-h-dvh")}
          >
            <VerifyEmailBanner />
            <Outlet />
          </main>
          {!hideFooter && !fullBleed && <SiteFooter />}
        </div>
      </div>
      <BottomNav />
    </div>
  );
}
