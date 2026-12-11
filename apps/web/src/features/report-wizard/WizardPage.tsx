import { LIMITS } from "@mojgrad/shared";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ArrowLeft, ArrowRight, Check, HardDrive, Send, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { BrandMark } from "@/components/brand/Logo";
import { Aurora } from "@/components/effects/Aurora";
import { MotionScope } from "@/components/effects/MotionScope";
import { insideBbox } from "@/components/map/map-config";
import { FormAlert, applyServerErrors } from "@/components/forms/FormField";
import { ErrorState } from "@/components/patterns/ErrorState";
import { OfflineBanner } from "@/components/patterns/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentCitySlug } from "@/features/cities/city-preference";
import { categoriesQuery, useCategories, useCityDetail } from "@/features/cities/cities";
import { useLessMotion } from "@/features/preferences/motion";
import { useCreateReport } from "@/features/reports/reports-api";
import { useSession } from "@/features/session/session";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { clearDraft, emptyDraft, isDraftMeaningful, loadDraft, saveDraft, type ReportDraft } from "./draft";
import { CategoryStep, DetailsStep, LocationStep, PhotosStep, ReviewStep, SimilarStep, usePhotoUploads } from "./steps";
import "@/i18n/areas/wizard";

const STEP_KEYS = ["category", "photos", "location", "details", "similar", "review"] as const;

function Success({ number, citySlug }: { number: number; citySlug: string }) {
  const { t } = useTranslation();
  const reduced = useLessMotion();
  const confetti = ["bg-brand-400", "bg-aqua-300", "bg-coral-400", "bg-amber-400", "bg-iris-400", "bg-green-400"];
  return (
    <div className="relative mx-auto flex max-w-md flex-col items-center px-6 pt-16 pb-12 text-center">
      <div className="relative">
        {!reduced &&
          Array.from({ length: 14 }, (_, i) => {
            const angle = (i / 14) * Math.PI * 2;
            return (
              <m.span
                key={i}
                className={cn("absolute top-1/2 left-1/2 size-3 rounded-full", confetti[i % confetti.length], i % 3 === 0 && "rounded-[3px]")}
                initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                animate={{ x: Math.cos(angle) * 120, y: Math.sin(angle) * 120, opacity: [0, 1, 0], scale: 1 }}
                transition={{ duration: 1.2, delay: 0.25, ease: "easeOut" }}
                aria-hidden="true"
              />
            );
          })}
        <m.span
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 16 }}
          className="relative flex size-28 items-center justify-center rounded-[36px] bg-green-600 text-white shadow-[0_6px_0_0_var(--color-green-800)]"
        >
          <Check className="size-14" strokeWidth={3} aria-hidden="true" />
        </m.span>
      </div>
      <h1 className="mt-10 text-h1 text-ink-900">{t("wizard.success.title")}</h1>
      <p className="mt-3 text-body-lg text-ink-700" role="status">
        {t("wizard.success.text", { number })}
      </p>
      <div className="mt-8 grid w-full gap-3">
        <Button asChild size="lg">
          <Link to={`/prijave/${number}`}>{t("wizard.success.view")}</Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link to={`/${citySlug}`}>{t("nav.home")}</Link>
        </Button>
      </div>
    </div>
  );
}

export function Component() {
  return (
    <MotionScope>
      <Wizard />
    </MotionScope>
  );
}

function Wizard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const citySlug = useCurrentCitySlug();
  const { user } = useSession();
  const city = useCityDetail(citySlug ?? undefined);
  const categories = useCategories();
  const create = useCreateReport();
  const queryClient = useQueryClient();
  const preset = params.get("kategorija");

  const [draft, setDraft] = useState<ReportDraft | null>(null);
  const [pendingRestore, setPendingRestore] = useState<ReportDraft | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<number | null>(null);
  // True once IndexedDB accepted the draft: only then may the UI say it is kept on this device.
  const [savedOnDevice, setSavedOnDevice] = useState(false);
  const online = useOnlineStatus();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Load (or offer to restore) the device draft once the city is known.
  useEffect(() => {
    if (!citySlug || draft || pendingRestore) return;
    let cancelled = false;
    void loadDraft().then(async (saved) => {
      if (cancelled) return;
      if (saved && saved.citySlug === citySlug && isDraftMeaningful(saved)) {
        setPendingRestore(saved);
        return;
      }
      let fresh = emptyDraft(citySlug);
      // ?kategorija=slug (from the home category tiles) preselects and skips the first step.
      if (preset) {
        const cats = await queryClient.ensureQueryData(categoriesQuery).catch(() => []);
        const match = cats.find((c) => c.slug === preset);
        if (match) fresh = { ...fresh, categoryId: match.id, step: 1 };
      }
      if (!cancelled) setDraft(fresh);
    });
    return () => {
      cancelled = true;
    };
  }, [citySlug, draft, pendingRestore, preset, queryClient]);

  const update = useCallback((patch: Partial<ReportDraft>) => {
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, ...patch };
      void saveDraft(next).then(setSavedOnDevice);
      return next;
    });
  }, []);
  const uploads = usePhotoUploads(draft ?? emptyDraft(citySlug ?? ""), update);

  const goTo = (step: number) => {
    update({ step });
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  if (!citySlug) return <Navigate to="/gradovi" replace />;
  if (city.isError) return <ErrorState className="mt-16" error={city.error} onRetry={() => void city.refetch()} />;

  const c = city.data;
  const cats = categories.data;
  const step = draft?.step ?? 0;
  const key = STEP_KEYS[step] ?? "category";

  const canProceed = (() => {
    if (!draft || !c) return false;
    switch (key) {
      case "category":
        return !!draft.categoryId;
      case "photos":
        return !uploads.busy;
      case "location":
        return !!draft.location && insideBbox(draft.location, c.bbox);
      case "details":
        return (
          draft.title.trim().length >= LIMITS.reportTitle.min &&
          draft.description.trim().length >= LIMITS.reportDescription.min
        );
      default:
        return true;
    }
  })();

  const submit = async () => {
    if (!draft?.categoryId || !draft.location) return;
    setSubmitError(null);
    try {
      const report = await create.mutateAsync({
        clientSubmissionId: draft.clientSubmissionId,
        citySlug,
        categoryId: draft.categoryId,
        title: draft.title,
        description: draft.description,
        latitude: draft.location.lat,
        longitude: draft.location.lng,
        addressText: draft.addressText || null,
        locationNote: draft.locationNote || null,
        imageIds: draft.photos.map((p) => p.imageId),
        isAnonymousPublic: draft.isAnonymousPublic,
      });
      await clearDraft();
      setCreated(report.number);
    } catch (err) {
      setSubmitError(applyServerErrors(err, () => undefined, t("wizard.errors.submit")));
    }
  };

  const total = STEP_KEYS.length;
  const verified = !!user?.emailVerified;

  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <Aurora intensity="soft" />
      <title>{`${t("wizard.title")} · MojGrad.ba`}</title>
      <header className="glass sticky top-0 z-30 border-x-0 border-t-0 border-b-ink-900/[0.06] pt-[env(safe-area-inset-top)]">
        <OfflineBanner />
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-4">
          <Button variant="tertiary" size="icon-sm" aria-label={t("wizard.close")} onClick={() => void navigate(c ? `/${c.slug}` : "/")}>
            <X className="size-5" aria-hidden="true" />
          </Button>
          {created === null && (
            <div className="flex flex-1 gap-1.5" role="progressbar" aria-label={t("wizard.progress", { current: step + 1, total })} aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={total}>
              {STEP_KEYS.map((k, i) => (
                <span key={k} className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-900/10">
                  <span className={cn("block h-full rounded-full bg-[image:var(--gradient-cta)] transition-transform duration-500 ease-[var(--ease-spring)] origin-left", i <= step ? "scale-x-100" : "scale-x-0")} />
                </span>
              ))}
            </div>
          )}
          {created !== null && <BrandMark className="ml-auto size-8" />}
        </div>
      </header>

      {created !== null && c ? (
        <Success number={created} citySlug={c.slug} />
      ) : pendingRestore ? (
        <div className="mx-auto mt-16 w-full max-w-md px-4">
          <div className="surface-card relative overflow-hidden p-7 text-center">
            {/* The same static badge as the empty states. */}
            <span className="relative mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-700" aria-hidden="true">
              <span className="absolute inset-[-6px] rounded-full border border-dashed border-current opacity-25" />
              <HardDrive className="size-7" strokeWidth={1.6} />
            </span>
            <p className="mt-5 text-h3 text-ink-900">{t("wizard.draftFound", { time: formatRelative(new Date(pendingRestore.updatedAt)) })}</p>
            <div className="mt-6 grid gap-3">
              <Button
                size="lg"
                onClick={() => {
                  setDraft(pendingRestore);
                  setSavedOnDevice(true); // it was just read back from this device
                  setPendingRestore(null);
                }}
              >
                {t("wizard.continueDraft")}
              </Button>
              <Button
                size="lg"
                variant="secondary"
                onClick={() => {
                  void clearDraft();
                  setDraft(emptyDraft(citySlug));
                  setPendingRestore(null);
                }}
              >
                {t("wizard.discardDraft")}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <main id="main" className="mx-auto w-full max-w-2xl flex-1 px-4 pt-6 pb-36">
            <p className="text-caption font-bold text-brand-700 uppercase">{t("wizard.progress", { current: step + 1, total })}</p>
            <h1 ref={headingRef} tabIndex={-1} className="mt-1 text-h1 text-ink-900 outline-none">
              {t(`wizard.steps.${key}`)}
            </h1>
            <div className="mt-5">
              {!draft || !c || !cats ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {Array.from({ length: 6 }, (_, i) => (
                    <Skeleton key={i} className="h-32 rounded-3xl" />
                  ))}
                </div>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  {/* The old step leaves at once (an exit fade made every step change wait 220 ms on an empty panel); the new one eases in. */}
                  <m.div
                    key={key}
                    initial={{ opacity: 0, x: 24 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, transition: { duration: 0 } }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {key === "category" && <CategoryStep draft={draft} update={update} city={c} categories={cats} />}
                    {key === "photos" && <PhotosStep draft={draft} update={update} city={c} categories={cats} uploads={uploads} />}
                    {key === "location" && <LocationStep draft={draft} update={update} city={c} categories={cats} />}
                    {key === "details" && <DetailsStep draft={draft} update={update} city={c} categories={cats} />}
                    {key === "similar" && <SimilarStep draft={draft} update={update} city={c} categories={cats} />}
                    {key === "review" && <ReviewStep draft={draft} update={update} city={c} categories={cats} goTo={goTo} />}
                  </m.div>
                </AnimatePresence>
              )}
            </div>
            {key === "review" && (
              <div className="mt-5 space-y-3">
                {!online && <FormAlert tone="info">{t("wizard.offline.submit")}</FormAlert>}
                {!verified && <FormAlert tone="info">{t("wizard.verifyRequired")}</FormAlert>}
                {submitError && <FormAlert>{submitError}</FormAlert>}
              </div>
            )}
          </main>

          <footer className="glass fixed inset-x-0 bottom-0 z-30 border-x-0 border-b-0 border-t-ink-900/[0.06] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {draft && savedOnDevice && isDraftMeaningful(draft) && (
              <p className="mx-auto flex max-w-2xl items-center gap-1.5 px-4 pt-2 text-caption font-semibold text-ink-600">
                <HardDrive className="size-3.5 shrink-0" aria-hidden="true" />
                {t("wizard.offline.draftLocal")}
              </p>
            )}
            <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pt-3">
              {step > 0 && (
                <Button data-key-action variant="secondary" size="lg" className="px-5" onClick={() => goTo(step - 1)} aria-label={t("wizard.back")}>
                  <ArrowLeft aria-hidden="true" strokeWidth={2.5} />
                  <span className="hidden sm:inline">{t("wizard.back")}</span>
                </Button>
              )}
              {key === "review" ? (
                <Button data-key-action size="lg" className="flex-1" loading={create.isPending} disabled={!verified || !online} onClick={() => void submit()}>
                  <Send aria-hidden="true" />
                  {t("wizard.submit")}
                </Button>
              ) : (
                <Button data-key-action size="lg" className="flex-1" disabled={!canProceed} onClick={() => goTo(step + 1)}>
                  {key === "photos" && draft?.photos.length === 0 && !uploads.busy ? t("wizard.photos.skip") : key === "similar" ? t("wizard.similar.continue") : t("wizard.next")}
                  <ArrowRight aria-hidden="true" strokeWidth={2.5} />
                </Button>
              )}
            </div>
          </footer>
        </>
      )}
    </div>
  );
}
