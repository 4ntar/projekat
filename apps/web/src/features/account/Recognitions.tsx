import { RECOGNITION_KEYS, type Recognition, type RecognitionKey } from "@mojgrad/shared";
import { CalendarCheck, ChevronDown, Footprints, HeartHandshake, SearchCheck, ShieldCheck, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import "@/i18n/areas/recognitions";

const ICONS: Record<RecognitionKey, LucideIcon> = {
  FIRST_STEP: Footprints,
  RESOLVED_WITH_YOU: HeartHandshake,
  RELIABLE_SOURCE: ShieldCheck,
  VERIFIER: SearchCheck,
  ORGANIZER: CalendarCheck,
};

function RecognitionItem({ recognition }: { recognition: Recognition }) {
  const { t } = useTranslation();
  const Icon = ICONS[recognition.key];
  // Level 1 is the recognition itself; the higher levels (5, 20) show as a small "5+" mark.
  const level = recognition.level !== null && recognition.level > 1 ? recognition.level : null;
  return (
    <li className="flex items-start gap-3 rounded-3xl bg-brand-50 p-4">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-700 ring-1 ring-brand-100">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm font-bold text-ink-900">
          {t(`recognitions.items.${recognition.key}.name`)}
          {level && (
            <span className="inline-flex h-6 items-center rounded-full bg-brand-700 px-2 text-caption font-bold text-white">
              <span aria-hidden="true">{`${level}+`}</span>
              <span className="sr-only">{t("recognitions.levelSr", { level })}</span>
            </span>
          )}
        </p>
        <p className="mt-1 text-caption text-ink-700">
          <span className="font-semibold">{t("recognitions.howTo")}</span> {t(`recognitions.items.${recognition.key}.how`)}
        </p>
      </div>
    </li>
  );
}

interface RecognitionsSectionProps {
  /** "own": the signed-in person's profile (empty text, note and the full list address them); "public": someone's public profile. */
  perspective: "own" | "public";
  /** Undefined while loading. */
  recognitions: Recognition[] | undefined;
  error?: unknown;
  onRetry?: () => void;
}

/** Earned recognitions, each with how it is earned (Phase 12.3, spec §8: unobtrusive, no points, no ranking). */
export function RecognitionsSection({ perspective, recognitions, error, onRetry }: RecognitionsSectionProps) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="surface-card mt-4 p-5 sm:p-6">
      <h2 id={titleId} className="text-h3 text-ink-900">
        {t("recognitions.title")}
      </h2>
      {error ? (
        <ErrorState compact error={error} onRetry={onRetry} />
      ) : !recognitions ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2" aria-hidden="true">
          <Skeleton className="h-24 rounded-3xl" />
          <Skeleton className="h-24 rounded-3xl" />
        </div>
      ) : recognitions.length ? (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {recognitions.map((r) => (
            <RecognitionItem key={r.key} recognition={r} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-body-sm text-ink-600">{perspective === "own" ? t("recognitions.emptyOwn") : t("recognitions.emptyPublic")}</p>
      )}
      <p className="mt-4 text-caption text-ink-600">{perspective === "own" ? t("recognitions.noteOwn") : t("recognitions.notePublic")}</p>
      {perspective === "own" && (
        <details className="group mt-3 border-t border-ink-100 pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl text-body-sm font-semibold text-ink-800 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
            {t("recognitions.allTitle")}
            <ChevronDown className="size-5 shrink-0 text-ink-500 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          {/* dt and dd stay direct children of each group div (axe definition-list, dlitem; VA-35). */}
          <dl className="mt-2 space-y-3 pb-1">
            {RECOGNITION_KEYS.map((key) => {
              const Icon = ICONS[key];
              return (
                <div key={key}>
                  <dt className="flex items-center gap-2 text-body-sm font-semibold text-ink-900">
                    <Icon className="size-5 shrink-0 text-brand-700" aria-hidden="true" />
                    {t(`recognitions.items.${key}.name`)}
                  </dt>
                  <dd className="mt-0.5 pl-7 text-caption text-ink-700">{t(`recognitions.items.${key}.how`)}</dd>
                </div>
              );
            })}
          </dl>
        </details>
      )}
    </section>
  );
}
