import type { CategoryGroup } from "@mojgrad/shared";
import { cn } from "@/lib/utils";
import { CategoryIcon, GROUP_STYLES } from "@/lib/categories";

const SIZES = {
  xs: { box: "size-6 rounded-[7px]", icon: 14 },
  sm: { box: "size-8 rounded-[10px]", icon: 18 },
  md: { box: "size-10 rounded-[12px]", icon: 22 },
  lg: { box: "size-14 rounded-[17px]", icon: 30 },
} as const;

interface CategoryGlyphProps {
  iconKey: string;
  group: CategoryGroup;
  size?: keyof typeof SIZES;
  /** Accessible name when the glyph stands alone (otherwise decorative). */
  label?: string;
  className?: string;
}

export function CategoryGlyph({ iconKey, group, size = "md", label, className }: CategoryGlyphProps) {
  const s = SIZES[size];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center", s.box, GROUP_STYLES[group].tile, className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <CategoryIcon iconKey={iconKey} size={s.icon} strokeWidth={1.85} />
    </span>
  );
}
