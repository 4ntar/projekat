import type { CategoryGroup } from "@mojgrad/shared";
import { cn } from "@/lib/utils";
import { useTranslation } from "react-i18next";
import { CategoryIcon, GROUP_STYLES } from "@/lib/categories";
import { ContourPattern } from "./ContourPattern";

/** Honest "no photo" treatment: category tint + glyph + contour motif, never a grey box. */
export function MediaPlaceholder({
  iconKey,
  group,
  className,
  showLabel = true,
}: {
  iconKey: string;
  group: CategoryGroup;
  className?: string;
  showLabel?: boolean;
}) {
  const { t } = useTranslation();
  const style = GROUP_STYLES[group];
  return (
    <div className={cn("relative flex size-full items-center justify-center overflow-hidden", style.tint, style.ink, className)}>
      <ContourPattern className="opacity-[0.14]" />
      <div className="relative flex flex-col items-center gap-2">
        <span className="flex size-14 items-center justify-center rounded-full bg-white/70 shadow-xs">
          <CategoryIcon iconKey={iconKey} size={30} strokeWidth={1.6} />
        </span>
        {showLabel && <span className="text-caption font-medium opacity-80">{t("report.noPhoto")}</span>}
      </div>
    </div>
  );
}
