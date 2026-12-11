import type { Category, CityDetail, UploadedImage } from "@mojgrad/shared";
import { LIMITS } from "@mojgrad/shared";
import { Camera, Check, ImagePlus, Loader2, MapPin, PenLine, RotateCcw, Search, ShieldAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FormField } from "@/components/forms/FormField";
import { LocationPicker } from "@/components/map/LocationPicker";
import { insideBbox } from "@/components/map/map-config";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { ReportRowCard } from "@/components/patterns/ReportCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { uploadImage, useGeocodeSearch, useReverseGeocode, useSimilarReports } from "@/features/reports/reports-api";
import { useOnlineStatus } from "@/hooks/use-online-status";
import type { ReportDraft } from "./draft";
import { compressImage } from "./image-compress";
import "@/i18n/areas/wizard";

export interface StepProps {
  draft: ReportDraft;
  update: (patch: Partial<ReportDraft>) => void;
  city: CityDetail;
  categories: Category[];
}

/* ───────────── 1. Category ───────────── */

export function CategoryStep({ draft, update, categories }: StepProps) {
  const { t } = useTranslation();
  return (
    <fieldset>
      <legend className="sr-only">{t("wizard.steps.category")}</legend>
      <p className="text-body text-ink-700">{t("wizard.category.hint")}</p>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {categories.map((c) => {
          const selected = draft.categoryId === c.id;
          return (
            <label
              key={c.id}
              className={cn(
                "surface-card relative flex cursor-pointer flex-col gap-3 rounded-3xl p-4 transition-[transform,box-shadow] duration-150",
                "has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-brand-300 hover:-translate-y-0.5 active:scale-[0.98]",
                selected && "shadow-glow ring-2 ring-brand-500",
              )}
            >
              <input
                type="radio"
                name="category"
                value={c.id}
                checked={selected}
                onChange={() => update({ categoryId: c.id })}
                className="sr-only"
              />
              <CategoryGlyph iconKey={c.iconKey} group={c.group} size="lg" />
              <span className="text-body-sm leading-tight font-bold text-ink-900">{c.name}</span>
              {selected && (
                <span className="absolute top-3 right-3 flex size-7 items-center justify-center rounded-full bg-brand-600 text-white animate-pop">
                  <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                  <span className="sr-only">{t("wizard.category.selected")}</span>
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ───────────── 2. Photos ───────────── */

interface UploadItem {
  localId: string;
  previewUrl: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
  file: File;
  image?: UploadedImage;
}

export function usePhotoUploads(draft: ReportDraft, update: StepProps["update"]) {
  const [items, setItems] = useState<UploadItem[]>([]);
  // Async upload callbacks need the latest draft, not the one captured when they started.
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);
  const drop = (localId: string) =>
    setItems((list) => {
      const gone = list.find((i) => i.localId === localId);
      if (gone) {
        URL.revokeObjectURL(gone.previewUrl);
        previews.current.delete(gone.previewUrl);
      }
      return list.filter((i) => i.localId !== localId);
    });

  const start = async (item: UploadItem) => {
    setItems((list) => list.map((i) => (i.localId === item.localId ? { ...i, status: "uploading", progress: 0, error: undefined } : i)));
    try {
      const blob = await compressImage(item.file);
      const image = await uploadImage(blob, "EVIDENCE", (p) =>
        setItems((list) => list.map((i) => (i.localId === item.localId ? { ...i, progress: p } : i))),
      );
      drop(item.localId);
      update({ photos: [...draftRef.current.photos, image] });
    } catch (err) {
      const message = isApiError(err) ? (err.detail ?? err.code) : undefined;
      setItems((list) => list.map((i) => (i.localId === item.localId ? { ...i, status: "error", error: message } : i)));
    }
  };

  const add = (files: FileList | null) => {
    if (!files) return;
    const room = LIMITS.citizenImagesPerReport - draftRef.current.photos.length - items.length;
    const accepted = Array.from(files).slice(0, Math.max(0, room));
    const created = accepted.map<UploadItem>((file) => {
      const previewUrl = URL.createObjectURL(file);
      previews.current.add(previewUrl);
      return { localId: crypto.randomUUID(), previewUrl, progress: 0, status: "uploading", file };
    });
    setItems((list) => [...list, ...created]);
    created.forEach((c) => void start(c));
  };

  const retry = (localId: string) => {
    const item = items.find((i) => i.localId === localId);
    if (item) void start(item);
  };
  const dismiss = drop;
  return { items, add, retry, dismiss, busy: items.some((i) => i.status === "uploading") };
}

export function PhotosStep({ draft, update, uploads }: StepProps & { uploads: ReturnType<typeof usePhotoUploads> }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const online = useOnlineStatus();
  const total = draft.photos.length + uploads.items.length;
  const full = total >= LIMITS.citizenImagesPerReport;
  return (
    <div>
      <p className="text-body text-ink-700">{t("wizard.photos.hint")}</p>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {draft.photos.map((p, i) => (
          <figure key={p.imageId} className="relative aspect-square overflow-hidden rounded-3xl bg-ink-100 shadow-card animate-pop">
            <img
              src={p.urls["400"] ?? p.urls["800"]}
              alt=""
              className="size-full object-cover"
              style={{ backgroundImage: `url(${p.placeholder})`, backgroundSize: "cover" }}
            />
            <button
              type="button"
              onClick={() => update({ photos: draft.photos.filter((x) => x.imageId !== p.imageId) })}
              aria-label={`${t("wizard.photos.remove")} ${i + 1}`}
              className="absolute top-2 right-2 flex size-9 items-center justify-center rounded-full bg-ink-950/70 text-white backdrop-blur-sm outline-none hover:bg-ink-950/85 focus-visible:ring-[3px] focus-visible:ring-brand-300"
            >
              <X className="size-4" strokeWidth={2.5} aria-hidden="true" />
            </button>
          </figure>
        ))}
        {uploads.items.map((u) => (
          <figure key={u.localId} className="relative aspect-square overflow-hidden rounded-3xl bg-ink-100 shadow-card">
            <img src={u.previewUrl} alt="" className={cn("size-full object-cover", u.status !== "done" && "opacity-60")} />
            {u.status === "uploading" && (
              <div className="absolute inset-x-2 bottom-2" role="progressbar" aria-label={t("wizard.photos.uploading")} aria-valuenow={Math.round(u.progress * 100)}>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/60">
                  <div className="h-full rounded-full bg-brand-600 transition-[width] duration-200" style={{ width: `${Math.max(6, u.progress * 100)}%` }} />
                </div>
              </div>
            )}
            {u.status === "error" && (
              <figcaption className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 p-2 text-center">
                <span className="text-caption font-bold text-danger-fg">{u.error ?? t("wizard.photos.failed")}</span>
                <span className="flex gap-1">
                  <button type="button" onClick={() => uploads.retry(u.localId)} aria-label={t("wizard.photos.retry")} className="flex size-9 items-center justify-center rounded-full bg-white shadow-sm outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
                    <RotateCcw className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => uploads.dismiss(u.localId)} aria-label={t("wizard.photos.remove")} className="flex size-9 items-center justify-center rounded-full bg-white shadow-sm outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </figcaption>
            )}
          </figure>
        ))}
        {!full && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={!online}
            aria-describedby={online ? undefined : "photos-offline"}
            className="group flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-brand-300 bg-brand-50/70 text-brand-700 transition-colors outline-none hover:bg-brand-100 focus-visible:ring-[3px] focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[image:var(--gradient-cta)] text-white shadow-glow transition-transform group-active:scale-95">
              {total === 0 ? <Camera className="size-6" aria-hidden="true" /> : <ImagePlus className="size-6" aria-hidden="true" />}
            </span>
            <span className="px-2 text-center text-caption font-bold">{t("wizard.photos.add")}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          uploads.add(e.target.files);
          e.target.value = "";
        }}
      />
      {!online && (
        <p id="photos-offline" role="status" className="mt-4 text-body-sm font-semibold text-ink-700">
          {t("wizard.offline.photos")}
        </p>
      )}
      <p className="mt-5 flex items-start gap-2 rounded-2xl bg-cream-100 p-3.5 text-body-sm font-medium text-ink-700 ring-1 ring-cream-300">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
        {t("wizard.photos.privacy")}
      </p>
      {full && <p className="mt-3 text-caption font-semibold text-ink-600">{t("wizard.photos.limit")}</p>}
    </div>
  );
}

/* ───────────── 3. Location ───────────── */

export function LocationStep({ draft, update, city }: StepProps) {
  const { t } = useTranslation();
  const point = draft.location ?? city.center;
  const reverse = useReverseGeocode(draft.location, city.slug);
  const search = useGeocodeSearch();
  const [query, setQuery] = useState("");
  const outside = draft.location ? !insideBbox(draft.location, city.bbox) : false;

  // Prefill the address once from the reverse lookup; never overwrite what the user typed.
  const suggested = reverse.data?.addressText ?? null;
  useEffect(() => {
    if (suggested && !draft.addressText) update({ addressText: suggested });
  }, [suggested, draft.addressText, update]);

  return (
    <div className="space-y-5">
      <p className="text-body text-ink-700">{t("wizard.location.hint")}</p>
      <form
        role="search"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (query.trim().length < 3) return;
          search.mutate(
            { q: query.trim(), city: city.slug },
            {
              onSuccess: (results) => {
                const first = results[0];
                if (first) update({ location: { lat: first.lat, lng: first.lng } });
              },
            },
          );
        }}
      >
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("wizard.location.searchPlaceholder")} aria-label={t("wizard.location.searchLabel")} className="h-12" />
        <Button type="submit" variant="secondary" loading={search.isPending} className="h-12 shrink-0 px-5">
          <Search aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("wizard.location.search")}</span>
        </Button>
      </form>
      {(search.isError || (search.isSuccess && search.data.length === 0)) && <p className="text-body-sm font-semibold text-ink-600">{t("wizard.location.searchNone")}</p>}

      <LocationPicker value={point} bbox={city.bbox} onChange={(p) => update({ location: p })} className="h-[42vh] min-h-[280px] max-h-[440px]" />

      <div aria-live="polite" className="min-h-6">
        {outside ? (
          <p className="rounded-2xl bg-danger-tint px-4 py-3 text-body-sm font-bold text-danger-fg">{t("wizard.location.outside", { city: city.localizedNames.bs.gen })}</p>
        ) : (
          reverse.data?.adminUnit && (
            <p className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-caption font-bold text-brand-700">
              <MapPin className="size-3.5" aria-hidden="true" /> {t("wizard.location.unit", { unit: reverse.data.adminUnit.name })}
            </p>
          )
        )}
      </div>

      <FormField label={t("wizard.location.address")} hint={t("wizard.location.addressHint")} optional>
        {(control) => (
          <Input {...control} value={draft.addressText} maxLength={LIMITS.addressText.max} onChange={(e) => update({ addressText: e.target.value })} autoComplete="street-address" />
        )}
      </FormField>
      <FormField label={t("wizard.location.note")} optional>
        {(control) => (
          <Input
            {...control}
            value={draft.locationNote}
            maxLength={LIMITS.locationNote.max}
            placeholder={t("wizard.location.notePlaceholder")}
            onChange={(e) => update({ locationNote: e.target.value })}
          />
        )}
      </FormField>
      {reverse.data?.attribution && <p className="text-caption text-ink-600">{reverse.data.attribution}</p>}
    </div>
  );
}

/* ───────────── 4. Details ───────────── */

function Counter({ value, min, max }: { value: number; min: number; max: number }) {
  return (
    <span className={cn("text-caption font-semibold tabular", value < min || value > max ? "text-ink-600" : "text-success-fg")} aria-hidden="true">
      {value}/{max}
    </span>
  );
}

export function DetailsStep({ draft, update, categories }: StepProps) {
  const { t } = useTranslation();
  const category = categories.find((c) => c.id === draft.categoryId);
  return (
    <div className="space-y-5">
      {category?.safetyHint && (
        <p role="note" className="flex items-start gap-2.5 rounded-2xl bg-danger-tint p-4 text-body-sm font-semibold text-danger-fg">
          <ShieldAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          {category.safetyHint}
        </p>
      )}
      <FormField label={t("wizard.details.title")} hint={t("wizard.details.titleHint")}>
        {(control) => (
          <div className="space-y-1.5">
            <Input
              {...control}
              value={draft.title}
              maxLength={LIMITS.reportTitle.max}
              placeholder={t("wizard.details.titlePlaceholder")}
              onChange={(e) => update({ title: e.target.value })}
            />
            <div className="flex justify-end">
              <Counter value={draft.title.trim().length} min={LIMITS.reportTitle.min} max={LIMITS.reportTitle.max} />
            </div>
          </div>
        )}
      </FormField>
      <FormField label={t("wizard.details.description")} hint={category?.examples ? t("wizard.details.examples", { examples: category.examples }) : t("wizard.details.descriptionHint")}>
        {(control) => (
          <div className="space-y-1.5">
            <Textarea
              {...control}
              value={draft.description}
              maxLength={LIMITS.reportDescription.max}
              rows={6}
              placeholder={t("wizard.details.descriptionPlaceholder")}
              onChange={(e) => update({ description: e.target.value })}
            />
            <div className="flex justify-end">
              <Counter value={draft.description.trim().length} min={LIMITS.reportDescription.min} max={LIMITS.reportDescription.max} />
            </div>
          </div>
        )}
      </FormField>
    </div>
  );
}

/* ───────────── 5. Similar ───────────── */

export function SimilarStep({ draft, city }: StepProps) {
  const { t } = useTranslation();
  const params =
    draft.categoryId && draft.location
      ? { city: city.slug, category: draft.categoryId, lat: draft.location.lat, lng: draft.location.lng, text: `${draft.title} ${draft.description}` }
      : null;
  const similar = useSimilarReports(params);
  if (similar.isPending) {
    return (
      <p role="status" className="flex items-center gap-3 rounded-3xl bg-white/70 p-5 text-body font-semibold text-ink-700">
        <Loader2 className="size-5 animate-spin text-brand-600" aria-hidden="true" /> {t("wizard.similar.checking")}
      </p>
    );
  }
  const list = similar.data ?? [];
  if (list.length === 0) {
    return (
      <p role="status" className="flex items-center gap-3 rounded-3xl bg-success-tint p-5 text-body font-bold text-success-fg animate-pop">
        <Check className="size-5" strokeWidth={3} aria-hidden="true" /> {t("wizard.similar.none")}
      </p>
    );
  }
  return (
    <div>
      <p className="text-body text-ink-700">{t("wizard.similar.found")}</p>
      <ul className="mt-4 space-y-2">
        {list.map((s) => (
          <li key={s.card.id} className="surface-card rounded-3xl p-1.5">
            <ReportRowCard report={s.card} />
            <p className="px-3 pb-2 text-caption font-semibold text-ink-600">{t("wizard.similar.distance", { meters: Math.round(s.distanceMeters) })}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ───────────── 6. Review ───────────── */

function ReviewRow({ label, children, onEdit }: { label: string; children: ReactNode; onEdit: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-3 p-4">
      <div className="min-w-0 flex-1">
        <p className="text-caption font-bold text-ink-600 uppercase">{label}</p>
        <div className="mt-1 text-body text-ink-900">{children}</div>
      </div>
      <Button variant="tertiary" size="sm" onClick={onEdit}>
        <PenLine aria-hidden="true" />
        {t("wizard.review.edit")}
      </Button>
    </div>
  );
}

export function ReviewStep({ draft, update, categories, goTo }: StepProps & { goTo: (step: number) => void }) {
  const { t } = useTranslation();
  const category = categories.find((c) => c.id === draft.categoryId);
  return (
    <div className="space-y-4">
      <div className="surface-card divide-y divide-ink-100 overflow-hidden">
        <ReviewRow label={t("wizard.review.category")} onEdit={() => goTo(0)}>
          {category && (
            <span className="flex items-center gap-2.5 font-bold">
              <CategoryGlyph iconKey={category.iconKey} group={category.group} size="sm" /> {category.name}
            </span>
          )}
        </ReviewRow>
        <ReviewRow label={t("wizard.review.photos")} onEdit={() => goTo(1)}>
          {draft.photos.length ? (
            <span className="flex gap-2">
              {draft.photos.map((p) => (
                <img key={p.imageId} src={p.urls["400"] ?? p.urls["800"]} alt="" className="size-14 rounded-2xl object-cover" />
              ))}
            </span>
          ) : (
            <span className="text-ink-600">{t("wizard.review.noPhotos")}</span>
          )}
        </ReviewRow>
        <ReviewRow label={t("wizard.review.location")} onEdit={() => goTo(2)}>
          {/* Without an address the pin is the location; coordinates are secondary, not the headline. */}
          <span className="block font-semibold">{draft.addressText || t("wizard.review.pinOnly")}</span>
          {!draft.addressText && draft.location && (
            <span className="block text-body-sm text-ink-600 tabular">
              {draft.location.lat.toFixed(5)}, {draft.location.lng.toFixed(5)}
            </span>
          )}
          {draft.locationNote && <span className="block text-body-sm text-ink-600">{draft.locationNote}</span>}
        </ReviewRow>
        <ReviewRow label={t("wizard.review.text")} onEdit={() => goTo(3)}>
          <span className="block font-bold">{draft.title}</span>
          <span className="mt-1 block text-body-sm whitespace-pre-line text-ink-700">{draft.description}</span>
        </ReviewRow>
      </div>
      <div className="flex items-start justify-between gap-4 rounded-3xl bg-white/80 p-4 ring-1 ring-ink-900/5">
        <label htmlFor="anon-toggle" className="cursor-pointer">
          <span className="block text-body font-bold text-ink-900">{t("wizard.review.anonymous")}</span>
          <span className="mt-1 block text-body-sm text-ink-600">{t("wizard.review.anonymousHint")}</span>
        </label>
        <Switch id="anon-toggle" checked={draft.isAnonymousPublic} onCheckedChange={(v) => update({ isAnonymousPublic: v })} />
      </div>
    </div>
  );
}
