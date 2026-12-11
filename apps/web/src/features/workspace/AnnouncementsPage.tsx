import { zodResolver } from "@hookform/resolvers/zod";
import { ANNOUNCEMENT_TYPES, announcementPhase, type Announcement, type CreateAnnouncementBody, type UpdateAnnouncementBody } from "@mojgrad/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { CalendarDays, MapPin, Megaphone, Pencil, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fieldControlClasses, Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { newsKeys } from "@/features/news/news-api";
import { AnnouncementTypeIcon, PhasePill, ValidityRange } from "@/features/news/news-ui";
import { api, isApiError } from "@/lib/api/client";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useWorkspaceCity, useWorkspaceContext } from "./workspace-api";
import "@/i18n/areas/workspace";

const selectClass = cn(fieldControlClasses, "h-12 px-4 pr-10 text-body");

// ── API ─────────────────────────────────────────────────────────────────────

function useWorkspaceAnnouncements() {
  return useQuery({
    queryKey: newsKeys.workspace,
    queryFn: ({ signal }) => api<{ data: Announcement[] }>("/workspace/announcements", { signal }).then((r) => r.data),
  });
}

function useSaveAnnouncement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { slug: string; id?: string; body: CreateAnnouncementBody | UpdateAnnouncementBody }) =>
      api<{ data: Announcement }>(`/institutions/${encodeURIComponent(v.slug)}/announcements${v.id ? `/${v.id}` : ""}`, {
        method: v.id ? "PATCH" : "POST",
        body: v.body,
      }).then((r) => r.data),
    // Feed, institution profile and workspace lists all derive from the same rows.
    onSettled: () => qc.invalidateQueries({ queryKey: newsKeys.all }),
  });
}

// ── Form ────────────────────────────────────────────────────────────────────

/** `datetime-local` works in the browser's zone; for BiH staff that is the city zone (same as the triage ETA). */
const pad = (n: number) => String(n).padStart(2, "0");
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
const fromLocalInput = (v: string): string | null => (v ? new Date(v).toISOString() : null);

function makeSchema(t: TFunction) {
  return z
    .object({
      institutionSlug: z.string().min(1, t("workspace.ann.errors.institution")),
      type: z.enum(ANNOUNCEMENT_TYPES),
      title: z.string().trim().min(5, t("workspace.ann.errors.title")).max(160, t("workspace.ann.errors.tooLong")),
      body: z.string().trim().min(10, t("workspace.ann.errors.body")).max(4000, t("workspace.ann.errors.tooLong")),
      affectedArea: z.string().trim().max(200, t("workspace.ann.errors.tooLong")),
      validFrom: z.string(),
      validUntil: z.string(),
      publish: z.boolean(),
    })
    .refine((v) => !v.validFrom || !v.validUntil || v.validFrom <= v.validUntil, { path: ["validUntil"], message: t("workspace.ann.errors.range") });
}

type Editing = { mode: "create" } | { mode: "edit"; announcement: Announcement };

function AnnouncementForm({ editing, institutions, onDone }: { editing: Editing; institutions: { slug: string; name: string }[]; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveAnnouncement();
  const schema = useMemo(() => makeSchema(t), [t]);
  const a = editing.mode === "edit" ? editing.announcement : null;
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      institutionSlug: a?.institution.slug ?? institutions[0]?.slug ?? "",
      type: a?.type ?? "GENERAL",
      title: a?.title ?? "",
      body: a?.body ?? "",
      affectedArea: a?.affectedArea ?? "",
      validFrom: toLocalInput(a?.validFrom ?? null),
      validUntil: toLocalInput(a?.validUntil ?? null),
      publish: false,
    },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (v) => {
    setFormError(null);
    const fields = {
      type: v.type,
      title: v.title,
      body: v.body,
      affectedArea: v.affectedArea || null,
      validFrom: fromLocalInput(v.validFrom),
      validUntil: fromLocalInput(v.validUntil),
    };
    try {
      if (a) {
        await save.mutateAsync({ slug: a.institution.slug, id: a.id, body: fields });
        toast.success(t("workspace.ann.updated"));
      } else {
        await save.mutateAsync({ slug: v.institutionSlug, body: { ...fields, publish: v.publish } });
        toast.success(t(v.publish ? "workspace.ann.publishedDone" : "workspace.ann.created"));
      }
      onDone();
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, t("forms.genericError")));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <FormAlert>{formError}</FormAlert>}
      {a ? (
        <FormField label={t("workspace.ann.institution")}>{(c) => <Input {...c} value={a.institution.name} readOnly />}</FormField>
      ) : institutions.length > 1 ? (
        <FormField label={t("workspace.ann.institution")} error={errors.institutionSlug?.message}>
          {(c) => (
            <select {...c} {...form.register("institutionSlug")} className={selectClass}>
              {institutions.map((i) => (
                <option key={i.slug} value={i.slug}>
                  {i.name}
                </option>
              ))}
            </select>
          )}
        </FormField>
      ) : null}
      <FormField label={t("workspace.ann.type")} error={errors.type?.message}>
        {(c) => (
          <select {...c} {...form.register("type")} className={selectClass}>
            {ANNOUNCEMENT_TYPES.map((k) => (
              <option key={k} value={k}>
                {t(`news.types.${k}`)}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label={t("workspace.ann.titleLabel")} error={errors.title?.message}>
        {(c) => <Input {...c} {...form.register("title")} maxLength={160} placeholder={t("workspace.ann.titlePlaceholder")} />}
      </FormField>
      <FormField label={t("workspace.ann.body")} error={errors.body?.message}>
        {(c) => <Textarea {...c} {...form.register("body")} rows={5} maxLength={4000} placeholder={t("workspace.ann.bodyPlaceholder")} />}
      </FormField>
      <FormField label={t("workspace.ann.area")} error={errors.affectedArea?.message} optional>
        {(c) => <Input {...c} {...form.register("affectedArea")} maxLength={200} />}
      </FormField>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField label={t("workspace.ann.from")} error={errors.validFrom?.message} optional>
          {(c) => <Input {...c} {...form.register("validFrom")} type="datetime-local" />}
        </FormField>
        <FormField label={t("workspace.ann.until")} error={errors.validUntil?.message} optional>
          {(c) => <Input {...c} {...form.register("validUntil")} type="datetime-local" />}
        </FormField>
      </div>
      <p className="-mt-2 text-caption text-ink-600">{t("workspace.ann.rangeHint")}</p>
      {!a && (
        <div className="flex items-start gap-3 rounded-2xl bg-ink-50 p-4">
          <Controller
            control={form.control}
            name="publish"
            render={({ field }) => (
              <Checkbox id="ann-publish" checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} onBlur={field.onBlur} aria-describedby="ann-publish-hint" />
            )}
          />
          <label htmlFor="ann-publish" className="cursor-pointer">
            <span className="block text-body font-bold text-ink-900">{t("workspace.ann.publishNow")}</span>
            <span id="ann-publish-hint" className="mt-0.5 block text-body-sm text-ink-600">
              {t("workspace.ann.publishNowHint")}
            </span>
          </label>
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onDone} disabled={form.formState.isSubmitting}>
          {t("actions.cancel")}
        </Button>
        <Button type="submit" loading={form.formState.isSubmitting}>
          {a ? t("workspace.ann.save") : t("workspace.ann.create")}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

/** `/radni-prostor/obavjestenja`: staff write, publish and take down their institution's announcements. */
export function Component() {
  const { t } = useTranslation();
  const ctx = useWorkspaceContext();
  const { city } = useWorkspaceCity();
  const list = useWorkspaceAnnouncements();
  const save = useSaveAnnouncement();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [now] = useState(() => Date.now());
  // Publishing swaps "Objavi" for "Povuci objavu" (and back), so the focused button disappears.
  // Once the refreshed list renders, keyboard focus moves to that item's heading instead of <body>.
  const focusAfter = useRef<string | null>(null);
  useEffect(() => {
    if (!focusAfter.current) return;
    document.getElementById(`ann-${focusAfter.current}`)?.focus();
    focusAfter.current = null;
  }, [list.dataUpdatedAt]);

  const institutions = [...new Map((ctx.data?.memberships ?? []).filter((m) => m.city.slug === city).map((m) => [m.institution.slug, m.institution])).values()];
  const items = (list.data ?? []).filter((a) => a.city.slug === city);

  const setPublished = (a: Announcement, published: boolean) =>
    save.mutateAsync(
      { slug: a.institution.slug, id: a.id, body: { published } },
      {
        onSuccess: () => {
          focusAfter.current = a.id;
          toast.success(t(published ? "workspace.ann.publishedDone" : "workspace.ann.unpublishedDone"));
        },
      },
    );

  return (
    <div>
      <title>{`${t("workspace.ann.title")} · MojGrad.ba`}</title>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-h1 text-ink-900">{t("workspace.ann.title")}</h1>
          <p className="mt-2 text-body-lg text-ink-700">{t("workspace.ann.lead")}</p>
        </div>
        <Button onClick={() => setEditing({ mode: "create" })} disabled={institutions.length === 0}>
          <Plus className="size-5" aria-hidden="true" />
          {t("workspace.ann.new")}
        </Button>
      </div>

      <div className="mt-6">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.isPending || ctx.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-32 rounded-[28px]" />
            <Skeleton className="h-32 rounded-[28px]" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={Megaphone} title={t("workspace.ann.empty")} />
        ) : (
          <ul className="space-y-3">
            {items.map((a) => {
              const phase = announcementPhase(a, now);
              const busy = save.isPending && save.variables?.id === a.id && "published" in save.variables.body;
              return (
                <li key={a.id} className="surface-card p-5">
                  <div className="flex items-start gap-3">
                    <AnnouncementTypeIcon type={a.type} />
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption font-bold text-ink-600 uppercase">
                        {t(`news.types.${a.type}`)}
                        {a.publishedAt ? (
                          <span className="rounded-full bg-success-tint px-2 py-0.5 normal-case text-success-fg">
                            {t("workspace.ann.publishedAt", { time: formatRelative(a.publishedAt) })}
                          </span>
                        ) : (
                          <span className="rounded-full bg-ink-100 px-2 py-0.5 normal-case text-ink-700">{t("workspace.ann.draft")}</span>
                        )}
                        {phase && <PhasePill phase={phase} />}
                      </p>
                      <h2 id={`ann-${a.id}`} tabIndex={-1} className="mt-1 rounded-sm text-title text-ink-900 outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300">
                        {a.title}
                      </h2>
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-ink-600">
                        <span className="font-semibold text-ink-800">{a.institution.name}</span>
                        {a.institution.verification === "SIMULATED" && <SimulationBadge />}
                        {a.affectedArea && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5" aria-hidden="true" />
                            {a.affectedArea}
                          </span>
                        )}
                        {(a.validFrom || a.validUntil) && (
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-3.5" aria-hidden="true" />
                            <ValidityRange from={a.validFrom} until={a.validUntil} />
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing({ mode: "edit", announcement: a })}>
                      <Pencil className="size-4" aria-hidden="true" />
                      {t("actions.edit")}
                    </Button>
                    {a.publishedAt ? (
                      <ConfirmDialog
                        trigger={
                          <Button size="sm" variant="tertiary" loading={busy}>
                            {t("workspace.ann.unpublish")}
                          </Button>
                        }
                        title={t("workspace.ann.unpublishTitle")}
                        description={t("workspace.ann.unpublishBody")}
                        confirmLabel={t("workspace.ann.unpublish")}
                        onConfirm={() => setPublished(a, false)}
                      />
                    ) : (
                      <Button
                        size="sm"
                        loading={busy}
                        onClick={() => void setPublished(a, true).catch((err: unknown) => toast.error((isApiError(err) && err.detail) || t("forms.genericError")))}
                      >
                        {t("workspace.ann.publish")}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.mode === "edit" ? t("workspace.ann.edit") : t("workspace.ann.new")}</DialogTitle>
            <DialogDescription>{t("workspace.ann.lead")}</DialogDescription>
          </DialogHeader>
          {editing && <AnnouncementForm key={editing.mode === "edit" ? editing.announcement.id : "new"} editing={editing} institutions={institutions} onDone={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
