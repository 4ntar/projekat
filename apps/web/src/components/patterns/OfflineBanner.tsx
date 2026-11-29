import { WifiOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOnlineStatus } from "@/hooks/use-online-status";

/** Connection-loss indicator (spec §30). Writes are disabled elsewhere; drafts stay local. */
export function OfflineBanner() {
  const online = useOnlineStatus();
  const { t } = useTranslation();
  if (online) return null;
  return (
    <div role="status" className="sticky top-0 z-[45] flex items-center justify-center gap-2 bg-green-950 px-4 py-2 text-caption font-medium text-white">
      <WifiOff className="size-4" aria-hidden="true" />
      {t("states.offline")}
    </div>
  );
}
