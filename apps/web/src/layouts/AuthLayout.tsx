import { CircleCheckBig, MapPinned, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, Outlet } from "react-router";
import { Logo } from "@/components/brand/Logo";
import { Aurora } from "@/components/effects/Aurora";
import { HeroScene } from "@/components/effects/Scene3D";
import { OfflineBanner } from "@/components/patterns/OfflineBanner";
import { SkipLink } from "./SkipLink";

/** Focused auth layout: form card on the right; on desktop a glass brand panel with the 3D scene. */
export function AuthLayout() {
  const { t } = useTranslation();
  const points = [
    { icon: MapPinned, text: t("auth.sidePoints.photo") },
    { icon: Users, text: t("auth.sidePoints.support") },
    { icon: CircleCheckBig, text: t("auth.sidePoints.track") },
  ];
  return (
    <div className="relative isolate flex min-h-dvh">
      <Aurora intensity="vivid" />
      <SkipLink />
      <aside className="relative hidden w-[46%] max-w-[44rem] p-4 lg:block">
        <div className="glass relative flex h-full flex-col justify-between overflow-hidden rounded-[36px] p-10 shadow-lg xl:p-12">
          <Link to="/" className="relative w-fit rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
            <Logo />
          </Link>
          <HeroScene className="mx-auto aspect-square w-full max-w-[22rem]" />
          <div className="relative">
            <p className="text-display text-ink-900">{t("app.slogan")}</p>
            <ul className="mt-6 space-y-3">
              {points.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-body font-medium text-ink-700">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/80 shadow-xs ring-1 ring-ink-900/5">
                    <Icon className="size-5 text-brand-600" strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <OfflineBanner />
        <div className="flex h-16 items-center px-5 pt-[env(safe-area-inset-top)] lg:hidden">
          <Link to="/" className="rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
            <Logo />
          </Link>
        </div>
        <div className="flex flex-1 items-start justify-center px-4 pt-4 pb-10 sm:items-center sm:px-6 sm:pt-0">
          <div className="surface-card w-full max-w-[28rem] p-6 sm:p-9">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}

/** Shared page heading for the auth card. */
export function AuthHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-7">
      <h1 className="text-h1 text-ink-900">{title}</h1>
      {subtitle && <p className="mt-2 text-body text-ink-700">{subtitle}</p>}
    </div>
  );
}
