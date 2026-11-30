import { FlaskConical, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const STORAGE_KEY = "mg.demoBannerDismissed";

function readDismissed(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/** Persistent honesty notice in demo deployments (spec §3, §34); dismissible per session. */
export function DemoBanner() {
  const { t } = useTranslation();
  const [dismissed, setDismissed] = useState(readDismissed);
  if (dismissed) return null;
  return (
    <div role="note" className="relative border-b border-cream-200 bg-cream-100 text-amber-700">
      <div className="mx-auto flex max-w-[90rem] items-center justify-center gap-2 px-12 py-1.5 text-center text-caption font-medium">
        <FlaskConical className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("demo.banner")}</span>
      </div>
      <button
        type="button"
        onClick={() => {
          setDismissed(true);
          try {
            sessionStorage.setItem(STORAGE_KEY, "1");
          } catch {
            // storage unavailable: the banner simply returns on reload
          }
        }}
        className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md hover:bg-cream-200 focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t("demo.dismiss")}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
