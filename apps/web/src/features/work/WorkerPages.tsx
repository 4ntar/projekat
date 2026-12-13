// The field worker's pages (Phase 14.4): `/zadaci` lists their tasks, `/zadaci/:taskId` shows one with
// everything needed on site and the form that sends the finished work. Phones first: one column, big targets.
import type { MyWorkTask } from "@mojgrad/shared";
import { LIMITS } from "@mojgrad/shared";
import { ArrowLeft, ClipboardCheck, ExternalLink, MapPin, Navigation, SearchX, Send } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { CategoryGlyph } from "@/components/patterns/CategoryGlyph";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { isApiError } from "@/lib/api/client";
import { formatDateTime, formatRelative } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { CompletionPhotos, isUploading, readyImageIds, type PhotoItem } from "./CompletionPhotos";
import { useMyTask, useMyTasks, useSubmitTask } from "./work-api";
import { DueLine, PhotoStrip, WorkStatePill } from "./work-ui";
import "@/i18n/areas/work";

/** Directions in the phone's maps app (the report's location is public). */
const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;

function TaskCard({ task, now }: { task: MyWorkTask; now: Date }) {
  return (
    <Link
      to={`/zadaci/${task.id}`}
      className="surface-card flex gap-3.5 p-4 transition-[transform,box-shadow] duration-200 outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:p-5"
    >
      <CategoryGlyph iconKey={task.report.category.iconKey} group={task.report.category.group} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-bold text-ink-900">
          #{task.report.number} · {task.report.title}
        </span>
        {task.report.addressText && <span className="mt-0.5 block truncate text-caption text-ink-600">{task.report.addressText}</span>}
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <WorkStatePill state={task.state} />
          <DueLine task={task} now={now} />
        </span>
        <span className="mt-2 flex flex-wrap items-center gap-2 text-caption text-ink-600">
          {task.institution.name}
          {task.simulated && <SimulationBadge />}
        </span>
      </span>
    </Link>
  );
}

function Section({ title, tasks, now }: { title: string; tasks: MyWorkTask[]; now: Date }) {
  if (!tasks.length) return null;
  return (
    <section className="mt-8">
      <h2 className="text-h3 text-ink-900">
        {title} <span className="text-ink-500 tabular">({tasks.length})</span>
      </h2>
      <ul className="mt-3 space-y-3">
        {tasks.map((task) => (
          <li key={task.id}>
            <TaskCard task={task} now={now} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** `/zadaci`: what to do, what waits for review, what was finished lately. */
export function ListComponent() {
  const { t } = useTranslation();
  const tasks = useMyTasks();
  const [now] = useState(() => new Date());
  const d = tasks.data;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
      <title>{`${t("work.mine.title")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("work.mine.title")}</h1>
      <p className="mt-2 text-body-lg text-ink-700">{t("work.mine.lead")}</p>
      {tasks.isError ? (
        <ErrorState className="mt-8" error={tasks.error} onRetry={() => void tasks.refetch()} />
      ) : !d ? (
        <div className="mt-8 space-y-3" aria-busy="true">
          <Skeleton className="h-28 rounded-[28px]" />
          <Skeleton className="h-28 rounded-[28px]" />
        </div>
      ) : d.active.length + d.recent.length === 0 ? (
        <EmptyState className="mt-8" icon={ClipboardCheck} title={t("work.mine.empty")} description={t("work.mine.emptyText")} />
      ) : (
        <>
          {d.active.length === 0 && <EmptyState className="mt-8" icon={ClipboardCheck} title={t("work.mine.empty")} description={t("work.mine.emptyText")} />}
          <Section title={t("work.mine.todo")} tasks={d.active.filter((x) => x.canSubmit)} now={now} />
          <Section title={t("work.mine.waiting")} tasks={d.active.filter((x) => !x.canSubmit)} now={now} />
          <Section title={t("work.mine.recent")} tasks={d.recent} now={now} />
        </>
      )}
    </div>
  );
}

function Callout({ tone, title, children }: { tone: "warning" | "info" | "success" | "neutral"; title: string; children?: ReactNode }) {
  const styles = {
    warning: "bg-warning-tint text-warning-fg",
    info: "bg-info-tint text-info-fg",
    success: "bg-success-tint text-success-fg",
    neutral: "bg-ink-100 text-ink-800",
  };
  return (
    <section className={cn("rounded-[28px] p-5", styles[tone])}>
      <h2 className="text-body-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function SubmitWork({ task }: { task: MyWorkTask }) {
  const { t } = useTranslation();
  const submit = useSubmitTask(task.id);
  const [items, setItems] = useState<PhotoItem[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const imageIds = readyImageIds(items);
  const uploading = isUploading(items);
  return (
    <section aria-labelledby="finish-title" className="surface-card space-y-5 p-5 sm:p-6">
      <div>
        <h2 id="finish-title" className="text-h3 text-ink-900">
          {t("work.task.finish")}
        </h2>
        <p id="finish-lead" className="mt-1.5 text-body-sm text-ink-700">
          {t("work.task.finishLead")}
        </p>
      </div>
      {error && <FormAlert>{error}</FormAlert>}
      <CompletionPhotos items={items} setItems={setItems} describedBy="finish-lead" />
      <FormField label={t("work.task.note")} optional>
        {(c) => <Textarea {...c} rows={3} maxLength={LIMITS.workTaskNote.max} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("work.task.notePlaceholder")} />}
      </FormField>
      <Button
        size="lg"
        className="w-full"
        loading={submit.isPending}
        disabled={imageIds.length < LIMITS.workTaskImages.min || uploading}
        onClick={() => {
          setError(null);
          submit.mutate(
            { imageIds, ...(note.trim() ? { note: note.trim() } : {}) },
            {
              onSuccess: () => {
                toast.success(t("work.task.sent"));
                items.forEach((p) => URL.revokeObjectURL(p.preview));
                setItems([]);
                setNote("");
              },
              onError: (err) => setError(applyServerErrors(err, () => undefined, t("forms.genericError"))),
            },
          );
        }}
      >
        <Send aria-hidden="true" />
        {t("work.task.submit")}
      </Button>
    </section>
  );
}

/** `/zadaci/:taskId`: one task with the report, its photos and location, and the form that sends the work. */
export function TaskComponent() {
  const { t } = useTranslation();
  const { taskId } = useParams();
  const task = useMyTask(taskId);
  const [now] = useState(() => new Date());
  const back = (
    <Button asChild variant="tertiary" size="sm" className="-ml-2">
      <Link to="/zadaci">
        <ArrowLeft aria-hidden="true" />
        {t("work.task.back")}
      </Link>
    </Button>
  );
  if (task.isError) {
    const missing = isApiError(task.error) && (task.error.status === 404 || task.error.status === 403);
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
        <title>{`${t(missing ? "work.task.notFound" : "work.mine.title")} · MojGrad.ba`}</title>
        {back}
        {missing ? (
          <EmptyState className="mt-6" icon={SearchX} title={t("work.task.notFound")} description={t("work.task.notFoundText")} />
        ) : (
          <ErrorState className="mt-6" error={task.error} onRetry={() => void task.refetch()} />
        )}
      </div>
    );
  }
  const d = task.data;
  if (!d) {
    return (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-6 pb-12 sm:px-6 sm:pt-8" aria-busy="true">
        {back}
        <Skeleton className="h-10 w-3/4 rounded-xl" />
        <Skeleton className="h-40 rounded-[28px]" />
        <Skeleton className="h-64 rounded-[28px]" />
      </div>
    );
  }
  const r = d.report;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 sm:px-6 sm:pt-8">
      <title>{`#${r.number} · ${r.title} · MojGrad.ba`}</title>
      {back}
      <header className="mt-3">
        <div className="flex flex-wrap items-center gap-2">
          <WorkStatePill state={d.state} />
          {d.simulated && <SimulationBadge />}
        </div>
        <h1 className="mt-3 text-h1 text-ink-900">
          #{r.number} · {r.title}
        </h1>
        <p className="mt-1.5 text-body-sm font-semibold text-ink-700">{d.institution.name}</p>
        <DueLine task={d} now={now} className="mt-2 text-body-sm" />
      </header>

      <div className="mt-6 space-y-4">
        {d.state === "RETURNED" && (
          <Callout tone="warning" title={t("work.task.returnedTitle")}>
            <p className="mt-1 text-body-sm">{t("work.task.returnedText")}</p>
            {d.reviewNote && (
              <blockquote className="mt-3 rounded-2xl bg-white/70 p-3 text-body-sm whitespace-pre-line text-ink-900">
                <span className="block text-caption font-bold text-ink-700">{t("work.reviewNote")}</span>
                {d.reviewNote}
              </blockquote>
            )}
          </Callout>
        )}
        {d.state === "SUBMITTED" && (
          <Callout tone="info" title={t("work.task.submittedTitle")}>
            <p className="mt-1 text-body-sm">{t("work.task.submittedText")}</p>
            {d.submittedAt && <p className="mt-1 text-caption">{formatRelative(d.submittedAt, now)}</p>}
          </Callout>
        )}
        {d.state === "APPROVED" && (
          <Callout tone="success" title={t("work.task.approvedTitle")}>
            <p className="mt-1 text-body-sm">{t("work.task.approvedText")}</p>
          </Callout>
        )}
        {d.state === "CANCELLED" && (
          <Callout tone="neutral" title={t("work.task.cancelledTitle")}>
            {d.cancelReason && <p className="mt-1 text-body-sm">{t(`work.cancelReasons.${d.cancelReason}`)}</p>}
            {d.cancelledAt && <p className="mt-1 text-caption">{formatDateTime(d.cancelledAt)}</p>}
          </Callout>
        )}

        <section className="surface-card p-5 sm:p-6">
          <h2 className="text-h3 text-ink-900">{t("work.instructions")}</h2>
          <p className="mt-2 text-body whitespace-pre-line text-ink-800">{d.instructions}</p>
        </section>

        {(d.photos.length > 0 || d.completionNote) && (
          <section className="surface-card p-5 sm:p-6">
            <h2 className="text-h3 text-ink-900">{t("work.photos")}</h2>
            <PhotoStrip photos={d.photos} className="mt-3" />
            {d.completionNote && (
              <p className="mt-3 rounded-2xl bg-ink-50 p-3 text-body-sm whitespace-pre-line text-ink-800">
                <span className="block text-caption font-bold text-ink-700">{t("work.completionNote")}</span>
                {d.completionNote}
              </p>
            )}
          </section>
        )}

        {d.canSubmit && <SubmitWork task={d} />}

        <section className="surface-card p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <CategoryGlyph iconKey={r.category.iconKey} group={r.category.group} size="sm" />
            <div className="min-w-0">
              <h2 className="text-h3 text-ink-900">{t("work.task.report")}</h2>
              <p className="text-caption font-semibold text-ink-600">{r.category.name}</p>
            </div>
          </div>
          <p className="mt-3 text-body-sm whitespace-pre-line text-ink-800">{r.description}</p>
          {r.images.length > 0 && (
            <>
              <h3 className="mt-5 text-body-sm font-bold text-ink-900">{t("work.task.reportPhotos")}</h3>
              <PhotoStrip photos={r.images} altKey="work.task.reportPhotoAlt" className="mt-2" />
            </>
          )}
          <h3 className="mt-5 text-body-sm font-bold text-ink-900">{t("work.task.location")}</h3>
          <p className="mt-1 flex items-start gap-2 text-body-sm text-ink-800">
            <MapPin className="mt-0.5 size-4 shrink-0 text-ink-500" aria-hidden="true" />
            <span>
              {r.addressText ?? `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`}
              {r.locationNote && <span className="block text-ink-600">{r.locationNote}</span>}
            </span>
          </p>
          {/* The hint sits under the button it describes, not under the public page link (VA-45). */}
          <div className="mt-4 grid gap-2 sm:grid-cols-2 sm:items-start">
            <div>
              <Button asChild size="lg" variant="secondary" className="w-full">
                <a href={directionsUrl(r.latitude, r.longitude)} target="_blank" rel="noopener noreferrer" aria-describedby="directions-hint">
                  <Navigation aria-hidden="true" />
                  {t("work.task.directions")}
                </a>
              </Button>
              <p id="directions-hint" className="mt-2 text-caption text-ink-600">
                {t("work.task.directionsHint")}
              </p>
            </div>
            <Button asChild size="lg" variant="tertiary">
              <Link to={`/prijave/${r.number}`}>
                <ExternalLink aria-hidden="true" />
                {t("work.task.publicPage")}
              </Link>
            </Button>
          </div>
        </section>
      </div>
    </div>
  );
}
