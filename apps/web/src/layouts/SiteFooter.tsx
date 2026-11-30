import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Logo } from "@/components/brand/Logo";

export function SiteFooter() {
  const { t } = useTranslation();
  const links = [
    { to: "/o-platformi", label: t("nav.about") },
    { to: "/privatnost", label: t("nav.privacy") },
    { to: "/uslovi-koristenja", label: t("nav.terms") },
    { to: "/izvori-podataka", label: t("nav.dataSources") },
  ];
  return (
    <footer className="px-3 pt-14 pb-[calc(var(--app-bottomnav-h)+0.75rem)] lg:px-6 lg:pb-4">
      <div className="glass mx-auto max-w-[75rem] rounded-[28px] shadow-sm">
      <div className="flex flex-col gap-6 px-6 py-8 sm:px-8 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-body-sm text-muted-foreground">{t("footer.about")}</p>
          <p className="mt-2 text-body-sm font-semibold text-brand-800">{t("app.slogan")}</p>
        </div>
        <nav aria-label="Informacije">
          <ul className="grid grid-cols-2 gap-x-8 gap-y-2 text-body-sm">
            {links.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="text-ink-800 underline-offset-4 hover:text-foreground hover:underline">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-ink-900/[0.06]">
        <div className="flex flex-col gap-1 px-6 py-4 text-caption text-muted-foreground sm:flex-row sm:justify-between sm:px-8">
          <span>{t("footer.madeFor")}</span>
          <span>
            Podaci mape: ©{" "}
            <a href="https://www.openstreetmap.org/copyright" className="underline underline-offset-2 hover:text-foreground" rel="noopener noreferrer" target="_blank">
              OpenStreetMap
            </a>{" "}
            saradnici
          </span>
        </div>
      </div>
      </div>
    </footer>
  );
}
