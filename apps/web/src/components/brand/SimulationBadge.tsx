import { cn } from "@/lib/utils";
import { FlaskConical } from "lucide-react";
import { useTranslation } from "react-i18next";

/** Marks simulated institutions and their official content (spec §3, ARCHITECTURE G-16). */
export function SimulationBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full bg-cream-200 px-2 text-caption font-semibold text-amber-700",
        className,
      )}
      title="Institucija i njene aktivnosti su simulirane za potrebe demonstracije."
    >
      <FlaskConical className="size-3.5" aria-hidden="true" />
      {t("demo.simulated")}
    </span>
  );
}

/** Marks fictional demo content (news, announcements) that is not tied to a simulated institution. */
export function DemoBadge({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1 rounded-full bg-cream-200 px-2 text-caption font-semibold text-amber-700",
        className,
      )}
      title="Izmišljen sadržaj za potrebe demonstracije."
    >
      <FlaskConical className="size-3.5" aria-hidden="true" />
      {t("demo.demoBadge")}
    </span>
  );
}
