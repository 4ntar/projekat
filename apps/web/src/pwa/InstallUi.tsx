import { CheckCircle2, Smartphone, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BrandMark } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { promptInstall, useInstallState } from "./install";

const DISMISS_KEY = "mg.installCardDismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

/** Settings → Aplikacija: what installation looks like on this device, honestly. */
export function InstallSection() {
  const { t } = useTranslation();
  const state = useInstallState();
  if (state === "installed") {
    return (
      <p className="flex items-start gap-2 rounded-2xl bg-success-tint p-4 text-body-sm font-semibold text-success-fg">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t("pwa.installed")}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-body text-ink-700">{t("pwa.installWhy")}</p>
      {state === "available" ? (
        <Button onClick={() => void promptInstall()}>
          <Smartphone aria-hidden="true" />
          {t("pwa.install")}
        </Button>
      ) : (
        <p className="rounded-2xl bg-ink-50 p-4 text-body-sm text-ink-700">{state === "ios" ? t("pwa.iosSteps") : t("pwa.unsupported")}</p>
      )}
    </div>
  );
}

/** City home: a quiet, dismissible offer, shown only when the browser can actually install the app. */
export function InstallCard() {
  const { t } = useTranslation();
  const state = useInstallState();
  const [dismissed, setDismissed] = useState(readDismissed);
  if (state !== "available" || dismissed) return null;
  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // private mode: the card simply comes back next time
    }
  };
  return (
    <section aria-labelledby="install-title" className="surface-card relative mt-10 flex items-center gap-4 p-5 pr-14">
      <BrandMark className="size-12" />
      <div className="min-w-0 flex-1">
        <h2 id="install-title" className="text-title text-ink-900">
          {t("pwa.cardTitle")}
        </h2>
        <p className="mt-0.5 text-body-sm text-ink-700">{t("pwa.installWhy")}</p>
        <Button size="sm" className="mt-3" onClick={() => void promptInstall()}>
          {t("pwa.install")}
        </Button>
      </div>
      <Button variant="tertiary" size="icon-sm" className="absolute top-3 right-3" aria-label={t("pwa.notNow")} onClick={dismiss}>
        <X aria-hidden="true" />
      </Button>
    </section>
  );
}
