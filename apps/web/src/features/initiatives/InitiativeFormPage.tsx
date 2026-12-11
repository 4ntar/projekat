import { zodResolver } from "@hookform/resolvers/zod";
import { INITIATIVE_CATEGORIES, LIMITS, type InitiativeDetail, type UpdateInitiativeBody, type UploadedInitiativeImage } from "@mojgrad/shared";
import { ArrowLeft, ImagePlus, MapPin, RotateCcw, Search, ShieldAlert, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { insideBbox } from "@/components/map/map-config";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCityDetail } from "@/features/cities/cities";
import { usePlatformMeta } from "@/features/meta/meta";
import { compressImage } from "@/features/report-wizard/image-compress";
import { useGeocodeSearch } from "@/features/reports/reports-api";
import { useSession } from "@/features/session/session";
import { isApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { CATEGORY_ICONS } from "./initiative-ui";
import { uploadInitiativeImage, useCreateInitiative, useInitiative, useUpdateInitiative } from "./initiatives-api";
import "@/i18n/areas/wizard";
import "@/i18n/areas/initiatives";

const LocationPicker = lazy(() => import("@/components/map/LocationPicker").then((m) => ({ default: m.LocationPicker })));

const text = (l: { min: number; max: number }) => z.string().trim().min(l.min).max(l.max);
const formSchema = z
  .object({
    category: z.enum(INITIATIVE_CATEGORIES, { error: "Odaberi vrstu inicijative." }),
    title: text(LIMITS.initiativeTitle),
    description: text(LIMITS.initiativeDescription),
    goal: text(LIMITS.initiativeGoal),
    start: z.string(),
    end: z.string(),
    addressText: z.string().trim().max(LIMITS.addressText.max),
    /** SCHEDULED initiatives keep a start time (the API answers 422 otherwise). */
    startRequired: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.startRequired && !v.start) ctx.addIssue({ code: "custom", path: ["start"], message: "Zakazana inicijativa treba datum i vrijeme početka." });
    if (v.end && !v.start) ctx.addIssue({ code: "custom", path: ["start"], message: "Unesi i početak." });
    if (v.start && v.end && v.end < v.start) ctx.addIssue({ code: "custom", path: ["end"], message: "Kraj ne može biti prije početka." });
  });
type FormValues = z.infer<typeof formSchema>;

/** ISO → value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const toIso = (local: string): string | null => (local ? new Date(local).toISOString() : null);

type Upload = { localId: string; previewUrl: string; file: File; status: "uploading" | "error"; progress: number; error?: string | undefined };

/** Up to LIMITS.imagesPerInitiative photos, compressed in the browser and uploaded as PENDING. */
function PhotoPicker({ photos, onChange }: { photos: UploadedInitiativeImage[]; onChange: (next: UploadedInitiativeImage[]) => void }) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Upload[]>([]);
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  });
  const drop = (localId: string) =>
    setItems((list) => {
      const gone = list.find((i) => i.localId === localId);
      if (gone) URL.revokeObjectURL(gone.previewUrl);
      return list.filter((i) => i.localId !== localId);
    });
  const start = async (item: Upload) => {
    setItems((list) => list.map((i) => (i.localId === item.localId ? { ...i, status: "uploading", progress: 0, error: undefined } : i)));
    try {
      const image = await uploadInitiativeImage(await compressImage(item.file), (p) =>
        setItems((list) => list.map((i) => (i.localId === item.localId ? { ...i, progress: p } : i))),
      );
      drop(item.localId);
      onChange([...photosRef.current, image]);
    } catch (err) {
      const message = isApiError(err) ? (err.detail ?? err.code) : undefined;
      setItems((list) => list.map((i) => (i.localId === item.localId ? { ...i, status: "error", error: message } : i)));
    }
  };
  const add = (files: FileList | null) => {
    if (!files) return;
    const room = LIMITS.imagesPerInitiative - photosRef.current.length - items.length;
    const created = Array.from(files)
      .slice(0, Math.max(0, room))
      .map<Upload>((file) => ({ localId: crypto.randomUUID(), previewUrl: URL.createObjectURL(file), file, status: "uploading", progress: 0 }));
    setItems((list) => [...list, ...created]);
    created.forEach((c) => void start(c));
  };
  const full = photos.length + items.length >= LIMITS.imagesPerInitiative;
  const tile = "relative aspect-square overflow-hidden rounded-3xl bg-ink-100 shadow-card";
  const roundButton = "flex size-9 items-center justify-center rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300";

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {photos.map((p, i) => (
          <figure key={p.imageId} className={tile}>
            <img src={p.urls["400"] ?? p.urls["800"]} alt="" className="size-full object-cover" style={{ backgroundImage: `url(${p.placeholder})`, backgroundSize: "cover" }} />
            <button
              type="button"
              onClick={() => onChange(photos.filter((x) => x.imageId !== p.imageId))}
              aria-label={`${t("initiatives.form.removePhoto")} ${i + 1}`}
              className={cn(roundButton, "absolute top-2 right-2 bg-ink-950/70 text-white hover:bg-ink-950/85")}
            >
              <X className="size-4" strokeWidth={2.5} aria-hidden="true" />
            </button>
          </figure>
        ))}
        {items.map((u) => (
          <figure key={u.localId} className={tile}>
            <img src={u.previewUrl} alt="" className="size-full object-cover opacity-60" />
            {u.status === "uploading" ? (
              <div className="absolute inset-x-2 bottom-2" role="progressbar" aria-label={t("initiatives.form.uploading")} aria-valuenow={Math.round(u.progress * 100)}>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/60">
                  <div className="h-full rounded-full bg-brand-600 transition-[width] duration-200" style={{ width: `${Math.max(6, u.progress * 100)}%` }} />
                </div>
              </div>
            ) : (
              <figcaption className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85 p-2 text-center">
                <span className="text-caption font-bold text-danger-fg">{u.error ?? t("initiatives.form.uploadFailed")}</span>
                <span className="flex gap-1">
                  <button type="button" onClick={() => void start(u)} aria-label={t("wizard.photos.retry")} className={cn(roundButton, "bg-white shadow-sm")}>
                    <RotateCcw className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => drop(u.localId)} aria-label={t("initiatives.form.removePhoto")} className={cn(roundButton, "bg-white shadow-sm")}>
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
            className="flex aspect-square flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-brand-300 bg-brand-50/70 text-brand-700 outline-none hover:bg-brand-100 focus-visible:ring-[3px] focus-visible:ring-brand-300"
          >
            <ImagePlus className="size-7" aria-hidden="true" />
            <span className="px-2 text-center text-caption font-bold">{t("initiatives.form.addPhoto")}</span>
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
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function InitiativeForm({ citySlug, existing }: { citySlug: string; existing?: InitiativeDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const city = useCityDetail(citySlug);
  const { user } = useSession();
  const { mailEnabled } = usePlatformMeta();
  const create = useCreateInitiative();
  const update = useUpdateInitiative(existing?.id ?? "");
  const search = useGeocodeSearch();
  const [formError, setFormError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<UploadedInitiativeImage[]>([]);
  const [point, setPoint] = useState<{ lat: number; lng: number } | null>(
    existing?.latitude != null && existing.longitude != null ? { lat: existing.latitude, lng: existing.longitude } : null,
  );
  const [query, setQuery] = useState("");

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      category: existing?.category ?? (undefined as unknown as FormValues["category"]),
      title: existing?.title ?? "",
      description: existing?.description ?? "",
      goal: existing?.goal ?? "",
      start: toLocalInput(existing?.eventStartAt ?? null),
      end: toLocalInput(existing?.eventEndAt ?? null),
      addressText: existing?.addressText ?? "",
      startRequired: existing?.status === "SCHEDULED",
    },
  });
  const { errors, isSubmitting } = form.formState;
  const unverified = mailEnabled && !!user && !user.emailVerified;
  const outside = point && city.data ? !insideBbox(point, city.data.bbox) : false;

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    const location = point ? { latitude: point.lat, longitude: point.lng } : { latitude: null, longitude: null };
    try {
      if (!existing) {
        const created = await create.mutateAsync({
          citySlug,
          category: v.category,
          title: v.title,
          description: v.description,
          goal: v.goal,
          ...location,
          addressText: v.addressText || null,
          eventStartAt: toIso(v.start),
          eventEndAt: toIso(v.end),
          imageIds: photos.map((p) => p.imageId),
        });
        toast.success(t("initiatives.form.created"));
        void navigate(`/inicijative/${created.id}`);
        return;
      }
      const body: UpdateInitiativeBody = {};
      if (v.category !== existing.category) body.category = v.category;
      if (v.title !== existing.title) body.title = v.title;
      if (v.description !== existing.description) body.description = v.description;
      if (v.goal !== existing.goal) body.goal = v.goal;
      if ((v.addressText || null) !== existing.addressText) body.addressText = v.addressText || null;
      if (location.latitude !== existing.latitude || location.longitude !== existing.longitude) Object.assign(body, location);
      const start = toIso(v.start);
      const end = toIso(v.end);
      if (start !== existing.eventStartAt) body.eventStartAt = start;
      if (end !== existing.eventEndAt) body.eventEndAt = end;
      // A start time on an OPEN initiative schedules it (the organiser sets the date when it is known).
      if (existing.status === "OPEN" && start) body.status = "SCHEDULED";
      if (Object.keys(body).length > 0) await update.mutateAsync({ ...body, expectedStatus: existing.status });
      toast.success(t("initiatives.form.saved"));
      void navigate(`/inicijative/${existing.id}`);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });

  const heading = existing ? t("initiatives.form.editTitle") : t("initiatives.form.newTitle");
  const backTo = existing ? `/inicijative/${existing.id}` : `/${citySlug}/inicijative`;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-5 pb-16 sm:px-6 lg:pt-2">
      <title>{`${heading} · MojGrad.ba`}</title>
      <Button asChild variant="tertiary" size="sm" className="mb-3 -ml-3">
        <Link to={backTo}>
          <ArrowLeft aria-hidden="true" />
          {t("initiatives.form.cancel")}
        </Link>
      </Button>
      <h1 className="text-h1 text-ink-900">{heading}</h1>
      <p className="mt-2 text-body-lg text-ink-700">{t("initiatives.form.lead")}</p>

      <form onSubmit={(e) => void onSubmit(e)} noValidate className="mt-8 space-y-8">
        {unverified && <FormAlert tone="info">{t("initiatives.form.verifyFirst")}</FormAlert>}
        {formError && <FormAlert>{formError}</FormAlert>}

        <fieldset className="surface-card space-y-3 p-5 sm:p-6">
          <legend className="sr-only">{t("initiatives.form.category")}</legend>
          <p className="text-body-sm font-bold text-ink-900" aria-hidden="true">
            {t("initiatives.form.category")}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {INITIATIVE_CATEGORIES.map((c) => {
              const Icon = CATEGORY_ICONS[c];
              return (
                <label
                  key={c}
                  className="flex min-h-14 cursor-pointer items-center gap-2 rounded-2xl bg-ink-50 px-3 py-2 text-body-sm font-semibold text-ink-800 ring-1 ring-ink-900/5 transition-colors has-checked:bg-brand-100 has-checked:text-brand-800 has-checked:ring-2 has-checked:ring-brand-500 has-focus-visible:ring-[3px] has-focus-visible:ring-brand-300"
                >
                  <input type="radio" value={c} {...form.register("category")} className="sr-only" />
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  {t(`initiatives.categories.${c}`)}
                </label>
              );
            })}
          </div>
          {errors.category?.message && (
            <p role="alert" className="text-body-sm font-semibold text-danger-fg">
              {errors.category.message}
            </p>
          )}
        </fieldset>

        <div className="surface-card space-y-5 p-5 sm:p-6">
          <FormField label={t("initiatives.form.title")} error={errors.title?.message}>
            {(control) => <Input {...control} {...form.register("title")} maxLength={LIMITS.initiativeTitle.max} placeholder={t("initiatives.form.titlePlaceholder")} />}
          </FormField>
          <FormField label={t("initiatives.form.goal")} error={errors.goal?.message}>
            {(control) => <Input {...control} {...form.register("goal")} maxLength={LIMITS.initiativeGoal.max} placeholder={t("initiatives.form.goalPlaceholder")} />}
          </FormField>
          <FormField label={t("initiatives.form.description")} hint={t("initiatives.form.descriptionHint")} error={errors.description?.message}>
            {(control) => <Textarea {...control} {...form.register("description")} rows={6} maxLength={LIMITS.initiativeDescription.max} />}
          </FormField>
        </div>

        <div className="surface-card space-y-5 p-5 sm:p-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label={t("initiatives.form.start")} error={errors.start?.message} optional={existing?.status !== "SCHEDULED"}>
              {(control) => <Input {...control} {...form.register("start")} type="datetime-local" />}
            </FormField>
            <FormField label={t("initiatives.form.end")} error={errors.end?.message} optional>
              {(control) => <Input {...control} {...form.register("end")} type="datetime-local" />}
            </FormField>
          </div>
          <p className="text-caption text-ink-600">{t("initiatives.form.whenHint")}</p>
          <FormField label={t("initiatives.form.address")} error={errors.addressText?.message} optional>
            {(control) => <Input {...control} {...form.register("addressText")} maxLength={LIMITS.addressText.max} placeholder={t("initiatives.form.addressPlaceholder")} />}
          </FormField>

          {point && city.data ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    // Search runs on submit only (Nominatim policy: no autocomplete).
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (query.trim().length >= 3) search.mutate({ q: query.trim(), city: citySlug }, { onSuccess: (r) => r[0] && setPoint({ lat: r[0].lat, lng: r[0].lng }) });
                    }
                  }}
                  placeholder={t("wizard.location.searchPlaceholder")}
                  aria-label={t("wizard.location.searchLabel")}
                  className="h-12"
                />
                <Button
                  type="button"
                  variant="secondary"
                  loading={search.isPending}
                  className="h-12 shrink-0 px-5"
                  onClick={() => query.trim().length >= 3 && search.mutate({ q: query.trim(), city: citySlug }, { onSuccess: (r) => r[0] && setPoint({ lat: r[0].lat, lng: r[0].lng }) })}
                >
                  <Search aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">{t("wizard.location.search")}</span>
                </Button>
              </div>
              {(search.isError || (search.isSuccess && search.data.length === 0)) && <p className="text-body-sm font-semibold text-ink-600">{t("wizard.location.searchNone")}</p>}
              <Suspense fallback={<Skeleton className="h-[320px] rounded-[22px]" />}>
                <LocationPicker value={point} bbox={city.data.bbox} onChange={setPoint} className="h-[40vh] min-h-[280px] max-h-[420px]" />
              </Suspense>
              {outside && (
                <p role="alert" className="rounded-2xl bg-danger-tint px-4 py-3 text-body-sm font-bold text-danger-fg">
                  {t("wizard.location.outside", { city: city.data.localizedNames.bs.gen })}
                </p>
              )}
              <Button type="button" variant="tertiary" size="sm" onClick={() => setPoint(null)}>
                <X aria-hidden="true" />
                {t("initiatives.form.removePoint")}
              </Button>
            </div>
          ) : (
            <Button type="button" variant="secondary" disabled={!city.data} onClick={() => city.data && setPoint(city.data.center)}>
              <MapPin aria-hidden="true" />
              {t("initiatives.form.pickOnMap")}
            </Button>
          )}
        </div>

        {!existing && (
          <div className="surface-card space-y-4 p-5 sm:p-6">
            <div>
              {/* Same label row as FormField: the optional marker on the right. */}
              <p className="flex items-baseline justify-between gap-2 text-body-sm font-bold text-ink-900">
                {t("initiatives.form.photos")}
                <span className="text-caption font-medium text-ink-600">{t("forms.optional")}</span>
              </p>
              <p className="mt-1 flex items-start gap-2 text-caption text-ink-600">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden="true" />
                {t("initiatives.form.photosHint")}
              </p>
            </div>
            <PhotoPicker photos={photos} onChange={setPhotos} />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" loading={isSubmitting} disabled={unverified || !!outside}>
            {existing ? t("initiatives.form.save") : t("initiatives.form.submit")}
          </Button>
          <Button asChild variant="tertiary" size="lg">
            <Link to={backTo}>{t("initiatives.form.cancel")}</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}

/** /:citySlug/inicijative/nova */
export function Component() {
  const { citySlug = "" } = useParams();
  return <InitiativeForm citySlug={citySlug} />;
}

/** /inicijative/:id/uredi (organiser only, while active). */
export function EditComponent() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const detail = useInitiative(id);
  if (detail.isError) {
    return isApiError(detail.error) && (detail.error.status === 404 || detail.error.status === 400) ? (
      <EmptyState className="mt-16" icon={MapPin} title={t("initiatives.notFound")} description={t("initiatives.notFoundText")} />
    ) : (
      <ErrorState className="mt-16" error={detail.error} onRetry={() => void detail.refetch()} />
    );
  }
  if (!detail.data) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 pt-6 sm:px-6">
        <Skeleton className="h-10 w-2/3 rounded-xl" />
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    );
  }
  if (!detail.data.permissions.manage) {
    return <EmptyState className="mt-16" icon={ShieldAlert} title={t("initiatives.form.notAllowed")} />;
  }
  return <InitiativeForm citySlug={detail.data.city.slug} existing={detail.data} />;
}
