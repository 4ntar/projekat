import type { InitiativeCard as InitiativeCardData, InitiativeCategory, InitiativeStatus } from "@mojgrad/shared";
import {
  Accessibility,
  Armchair,
  Baby,
  BadgeCheck,
  CalendarClock,
  CircleCheckBig,
  CircleSlash,
  FlaskConical,
  HandHeart,
  Leaf,
  MapPin,
  Recycle,
  Sparkles,
  Sprout,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { usePlatformMeta } from "@/features/meta/meta";
import { formatDateTime, formatDateTimeRange } from "@/lib/format";
import { cn } from "@/lib/utils";
import "@/i18n/areas/initiatives";

export const CATEGORY_ICONS: Record<InitiativeCategory, LucideIcon> = {
  CLEANUP: Recycle,
  TREE_PLANTING: Sprout,
  PLAYGROUND: Baby,
  PUBLIC_SPACE: Armchair,
  ACCESSIBILITY: Accessibility,
  VOLUNTEERING: HandHeart,
  ENVIRONMENT: Leaf,
  OTHER: Sparkles,
};

/** Status is always icon + label, never colour alone (DESIGN_SYSTEM §6). */
const STATUS_META: Record<InitiativeStatus, { icon: LucideIcon; pill: string }> = {
  OPEN: { icon: HandHeart, pill: "bg-brand-100 text-brand-800" },
  SCHEDULED: { icon: CalendarClock, pill: "bg-iris-100 text-iris-800" },
  COMPLETED: { icon: CircleCheckBig, pill: "bg-success-tint text-success-fg" },
  CANCELLED: { icon: CircleSlash, pill: "bg-ink-100 text-ink-700" },
};

export function InitiativeStatusPill({ status, className }: { status: InitiativeStatus; className?: string }) {
  const { t } = useTranslation();
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-body-sm font-bold", meta.pill, className)}>
      <Icon className="size-3.5" aria-hidden="true" />
      {t(`initiatives.statuses.${status}`)}
    </span>
  );
}

export function InitiativeCategoryChip({ category, className }: { category: InitiativeCategory; className?: string }) {
  const { t } = useTranslation();
  const Icon = CATEGORY_ICONS[category];
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full bg-white/80 px-2.5 text-body-sm font-semibold text-ink-800 ring-1 ring-ink-900/5", className)}>
      <Icon className="size-3.5 text-brand-700" aria-hidden="true" />
      {t(`initiatives.categories.${category}`)}
    </span>
  );
}

export function DemoChip() {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-cream-200 px-2.5 text-caption font-semibold text-amber-700">
      <FlaskConical className="size-3.5" aria-hidden="true" /> Demo
    </span>
  );
}

export function initiativeWhen(i: Pick<InitiativeCardData, "eventStartAt" | "eventEndAt">): string | null {
  if (!i.eventStartAt) return null;
  return i.eventEndAt ? formatDateTimeRange(i.eventStartAt, i.eventEndAt) : formatDateTime(i.eventStartAt);
}

/** List and home card. The whole card is one link; counts are text, not just icons. */
export function InitiativeCard({ initiative: i, className }: { initiative: InitiativeCardData; className?: string }) {
  const { t } = useTranslation();
  const { demoMode } = usePlatformMeta();
  const Icon = CATEGORY_ICONS[i.category];
  const when = initiativeWhen(i);
  const cover = i.coverImage;
  return (
    <Link
      to={`/inicijative/${i.id}`}
      className={cn(
        "surface-card group flex flex-col overflow-hidden outline-none transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300",
        className,
      )}
    >
      <div className="relative aspect-[16/9] overflow-hidden bg-brand-50">
        {cover ? (
          <img
            src={cover.urls["800"] ?? cover.urls["400"]}
            srcSet={(["400", "800"] as const)
              .filter((w) => cover.urls[w])
              .map((w) => `${cover.urls[w]} ${w}w`)
              .join(", ")}
            sizes="(min-width: 1280px) 380px, (min-width: 640px) 50vw, 100vw"
            loading="lazy"
            decoding="async"
            alt={cover.alt}
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            style={{ backgroundImage: `url(${cover.placeholder})`, backgroundSize: "cover" }}
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-linear-to-br from-brand-50 via-iris-50 to-aqua-50" aria-hidden="true">
            <span className="flex size-16 items-center justify-center rounded-3xl bg-white/85 text-brand-700 shadow-card">
              <Icon className="size-8" />
            </span>
          </div>
        )}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <InitiativeStatusPill status={i.status} className="shadow-sm" />
          {i.isDemo && demoMode && <DemoChip />}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <InitiativeCategoryChip category={i.category} className="self-start" />
        <h3 className="text-h3 text-ink-900 group-hover:text-brand-800">{i.title}</h3>
        <p className="line-clamp-2 text-body-sm text-ink-700">{i.goal}</p>
        <ul className="space-y-1.5 text-body-sm font-semibold text-ink-700">
          <li className="flex items-start gap-2">
            <CalendarClock className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden="true" />
            <span>{when ?? t("initiatives.noDate")}</span>
          </li>
          {i.addressText && (
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden="true" />
              <span className="wrap-anywhere">{i.addressText}</span>
            </li>
          )}
        </ul>
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ink-100 pt-3 text-body-sm font-semibold text-ink-700">
          <span className="inline-flex items-center gap-1.5">
            <HandHeart className="size-4 text-brand-700" aria-hidden="true" />
            {t("initiatives.supporters", { count: i.supportCount })}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-4 text-iris-700" aria-hidden="true" />
            {t("initiatives.participants", { count: i.participantCount })}
          </span>
          {i.endorsement && (
            <span className="inline-flex items-center gap-1.5 text-success-fg">
              <BadgeCheck className="size-4" aria-hidden="true" />
              {t("initiatives.endorsedBy", { institution: i.endorsement.institution.name })}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
