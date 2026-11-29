import { ArrowRight, Camera, CircleCheckBig, MapPin, Users } from "lucide-react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { ContourPattern } from "@/components/patterns/ContourPattern";
import { Button } from "@/components/ui/button";
import { readStoredCity } from "@/features/cities/city-preference";
import { useSession } from "@/features/session/session";

const STEPS = [
  { icon: Camera, title: "Primijeti", body: "Fotografiši problem i označi tačnu lokaciju na mapi. Traje manje od minute." },
  { icon: Users, title: "Prijavi", body: "Prijava je javna. Komšije je mogu podržati, umjesto da isti problem prijavljuju ponovo." },
  { icon: CircleCheckBig, title: "Promijeni", body: "Nadležna služba preuzima prijavu, a ti pratiš svaki korak do rješenja." },
];

/** Spec page 1. First-time visitors land here; returning visitors go straight to their city. */
export function LandingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { user, isPending } = useSession();

  useEffect(() => {
    if (pathname !== "/" || isPending) return;
    const preferred = user?.primaryCitySlug ?? readStoredCity();
    if (preferred) void navigate(`/${preferred}`, { replace: true });
  }, [pathname, isPending, user, navigate]);

  return (
    <>
      <title>{`MojGrad.ba — ${t("app.slogan")}`}</title>
      <section className="relative overflow-hidden bg-green-900 text-white">
        <ContourPattern className="text-green-300 opacity-[0.14]" />
        <div className="relative mx-auto max-w-[75rem] px-4 py-16 sm:px-6 sm:py-20 lg:py-28 xl:px-8">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-caption font-semibold text-green-100">
            <MapPin className="size-3.5" aria-hidden="true" />
            Za gradove Bosne i Hercegovine
          </p>
          <h1 className="max-w-3xl font-display text-display-xl text-white">{t("app.slogan")}</h1>
          <p className="mt-5 max-w-xl text-body-lg text-green-100">
            Prijavi komunalni problem u svom gradu, podrži prijave komšija i prati kako ih nadležne službe rješavaju, javno i
            transparentno.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" variant="inverse">
              <Link to="/gradovi">
                Odaberi svoj grad
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" className="bg-green-700 hover:bg-green-600">
              <Link to="/prijavi">{t("actions.reportProblem")}</Link>
            </Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="how" className="mx-auto max-w-[75rem] px-4 py-14 sm:px-6 lg:py-20 xl:px-8">
        <p className="text-overline text-green-700 uppercase">Kako funkcioniše</p>
        <h2 id="how" className="mt-2 max-w-2xl text-h1">
          Male prijave. Velike promjene.
        </h2>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative rounded-lg border border-moss-200 bg-surface p-6">
              <span className="absolute top-6 right-6 font-display text-h1 text-moss-200 tabular" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex size-11 items-center justify-center rounded-lg bg-green-50 text-green-700">
                <step.icon className="size-[22px]" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-h3">{step.title}</h3>
              <p className="mt-2 text-body-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-[75rem] px-4 sm:px-6 xl:px-8">
        <div className="flex flex-col items-start gap-4 rounded-xl border border-sand-200 bg-surface-warm p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div>
            <h2 className="text-h2">Konstruktivno, ne protiv nekoga</h2>
            <p className="mt-2 max-w-2xl text-body text-muted-foreground">
              MojGrad.ba povezuje građane i službe koje brinu o gradu. Svaka riješena prijava je javno vidljiva, s fotografijom
              prije i poslije.
            </p>
          </div>
          <Button asChild variant="secondary">
            <Link to="/gradovi">Istraži svoj grad</Link>
          </Button>
        </div>
      </section>
    </>
  );
}

export { LandingPage as Component };
