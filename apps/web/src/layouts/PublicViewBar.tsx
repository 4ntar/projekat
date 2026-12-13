import { ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useSession } from "@/features/session/session";

/**
 * An institution's account looking at the public app („Javna stranica", ADR 029): says so, and leads back to its
 * own interface. Citizens never see it.
 */
export function PublicViewBar() {
  const { t } = useTranslation();
  const { roleHome, isStaff, isLeader } = useSession();
  if (!roleHome) return null;
  return (
    <div role="note" className="bg-ink-900 text-white">
      {/* One line on phones: the short name, then the way back. */}
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-x-2 px-4 text-center text-body-sm">
        <span className="hidden sm:inline">{t("nav.publicView")}</span>
        <span className="sm:hidden">{t("nav.publicViewShort")}</span>
        <Link
          to={roleHome}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-bold underline-offset-4 outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-brand-300"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t(isStaff ? "nav.backToWorkspace" : isLeader ? "nav.backToOverview" : "nav.backToTasks")}
        </Link>
      </div>
    </div>
  );
}
