import { Compass, Home, Lock, LogIn } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isRouteErrorResponse, Link, useRouteError } from "react-router";
import { ContourPattern } from "@/components/patterns/ContourPattern";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { useSession } from "@/features/session/session";

function SystemFrame({ icon: Icon, title, body, children }: { icon: typeof Compass; title: string; body: string; children: React.ReactNode }) {
  return (
    <section className="relative mx-auto flex max-w-xl flex-col items-center overflow-hidden px-6 py-20 text-center text-green-700">
      <ContourPattern className="opacity-[0.08]" />
      <span className="relative mb-6 flex size-20 items-center justify-center rounded-full bg-green-50">
        <Icon className="size-9" strokeWidth={1.6} aria-hidden="true" />
      </span>
      <h1 className="relative text-h1 text-foreground">{title}</h1>
      <p className="relative mt-3 text-body text-muted-foreground">{body}</p>
      <div className="relative mt-8 flex flex-wrap justify-center gap-3">{children}</div>
    </section>
  );
}

/** Spec page 28. */
export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <>
      <title>{`${t("states.notFoundTitle")} · MojGrad.ba`}</title>
      <SystemFrame icon={Compass} title={t("states.notFoundTitle")} body={t("states.notFoundBody")}>
        <Button asChild>
          <Link to="/">
            <Home aria-hidden="true" />
            {t("nav.home")}
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <Link to="/gradovi">{t("nav.chooseCity")}</Link>
        </Button>
      </SystemFrame>
    </>
  );
}

/** Spec page 29. Rendered by guards; explains why without exposing internals. */
export function AccessDeniedPage() {
  const { t } = useTranslation();
  const { user } = useSession();
  return (
    <>
      <title>{`${t("states.accessDeniedTitle")} · MojGrad.ba`}</title>
      <SystemFrame icon={Lock} title={t("states.accessDeniedTitle")} body={t("states.accessDeniedBody")}>
        {!user && (
          <Button asChild>
            <Link to="/prijavi-se">
              <LogIn aria-hidden="true" />
              {t("nav.signIn")}
            </Link>
          </Button>
        )}
        <Button asChild variant={user ? "primary" : "secondary"}>
          <Link to="/">{t("nav.home")}</Link>
        </Button>
      </SystemFrame>
    </>
  );
}

export function RouteErrorBoundary() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  return (
    <div className="mx-auto max-w-xl py-16">
      <ErrorState error={error} onRetry={() => window.location.reload()} />
    </div>
  );
}
