import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
import { useRegisterSW } from "virtual:pwa-register/react";

const UPDATE_TOAST = "pwa-update";

/**
 * Registers the service worker (production builds only; in dev the hook is a no-op) and asks before
 * switching to a new version, so nobody loses a half-written report to an automatic reload.
 */
export function PwaUpdater() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!needRefresh) return;
    toast(t("pwa.updateAvailable"), {
      id: UPDATE_TOAST,
      description: t("pwa.updateHint"),
      duration: Number.POSITIVE_INFINITY,
      action: { label: t("pwa.reload"), onClick: () => void updateServiceWorker(true) },
    });
  }, [needRefresh, t, updateServiceWorker]);

  return null;
}
