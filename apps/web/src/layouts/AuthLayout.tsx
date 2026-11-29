import { CircleCheckBig, MapPinned, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, Outlet } from "react-router";
import { Logo } from "@/components/brand/Logo";
import { ContourPattern } from "@/components/patterns/ContourPattern";
import { SkipLink } from "./SkipLink";

/** Focused two-column auth layout: form on the right, brand story on the left (desktop only). */
export function AuthLayout() {
  const { t } = useTranslation();
  const points = [
    { icon: MapPinned, text: "Prijavi problem fotografijom i tačnom lokacijom za manje od minute." },
    { icon: Users, text: "Podrži prijave komšija i zajedno postavite prioritete." },
    { icon: CircleCheckBig, text: "Prati svaki korak do rješenja, transparentno i javno." },
  ];
  return (
    <div className="flex min-h-dvh">
      <SkipLink />
      <aside className="relative hidden w-[44%] max-w-[40rem] flex-col justify-between overflow-hidden bg-green-900 p-10 text-white lg:flex xl:p-14">
        <ContourPattern className="text-green-300 opacity-[0.16]" />
        <Link to="/" className="relative w-fit rounded-md outline-none focus-visible:ring-2 focus-visible:ring-green-300">
          <Logo inverse />
        </Link>
        <div className="relative">
          <p className="font-display text-display text-white">{t("app.slogan")}</p>
          <ul className="mt-8 space-y-4">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-body text-green-100">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-white/10">
                  <Icon className="size-[18px] text-green-200" aria-hidden="true" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-caption text-green-200/80">{t("footer.madeFor")}</p>
      </aside>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <div className="flex h-16 items-center px-5 lg:hidden">
          <Link to="/" className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Logo />
          </Link>
        </div>
        <div className="flex flex-1 items-start justify-center px-5 pt-6 pb-12 sm:items-center sm:pt-0">
          <div className="w-full max-w-[26rem]">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
