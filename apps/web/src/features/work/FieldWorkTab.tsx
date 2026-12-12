// The report sheet's „Teren" tab (Phase 14.4): give the report's field task to a worker of the assigned
// institution, review the submitted work (approve = resolve the report with the worker's photos, or send it
// back with a note) and cancel. Rules come from the API (`canCreate`, `permissions`); hints say why not.
import type { ReportDetail, WorkTask } from "@mojgrad/shared";
import { isActiveWorkTask, LIMITS, reportAcceptsWork, workStartsProgress } from "@mojgrad/shared";
import { Ban, CheckCheck, Undo2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { applyServerErrors, FormAlert, FormField } from "@/components/forms/FormField";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Input, fieldControlClasses } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspaceContext } from "@/features/workspace/workspace-api";
import { formatDateTime, formatRelative } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { useApproveTask, useCancelTask, useCreateTask, useReportTasks, useReturnTask } from "./work-api";
import { DueLine, PhotoStrip, WorkStatePill } from "./work-ui";
import "@/i18n/areas/work";

const selectClass = cn(fieldControlClasses, "h-12 px-4 pr-10 text-body");

/** `datetime-local` wants local wall time without a zone. */
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function CreateTask({ r, workers }: { r: ReportDetail; workers: { membershipId: string; displayName: string; activeTasks: number }[] }) {
  const { t } = useTranslation();
  const create = useCreateTask();
  const [workerId, setWorkerId] = useState(workers[0]?.membershipId ?? "");
  const [instructions, setInstructions] = useState("");
  const [due, setDue] = useState("");
  const [startWork, setStartWork] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [minDue] = useState(() => toLocalInput(new Date()));
  const canStart = workStartsProgress(r.status);
  return (
    <div className="space-y-4">
      <h3 className="text-body font-bold text-ink-900">{t("work.sheet.newTask")}</h3>
      {error && <FormAlert>{error}</FormAlert>}
      <FormField label={t("work.sheet.worker")}>
        {(c) => (
          <select {...c} value={workerId} onChange={(e) => setWorkerId(e.target.value)} className={selectClass}>
            {workers.map((w) => (
              <option key={w.membershipId} value={w.membershipId}>
                {`${w.displayName} · ${t("work.activeTasks", { count: w.activeTasks })}`}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label={t("work.instructions")} hint={t("work.sheet.instructionsHint")}>
        {(c) => (
          <Textarea
            {...c}
            rows={3}
            maxLength={LIMITS.workTaskInstructions.max}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={t("work.sheet.instructionsPlaceholder")}
          />
        )}
      </FormField>
      <FormField label={t("work.sheet.due")} hint={t("work.sheet.dueHint")} optional>
        {(c) => <Input {...c} type="datetime-local" min={minDue} value={due} onChange={(e) => setDue(e.target.value)} />}
      </FormField>
      {canStart && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-ink-50 p-3">
          <label htmlFor="work-start" className="text-body-sm">
            <span className="block font-semibold text-ink-800">{t("work.sheet.startWork")}</span>
            <span className="block text-caption text-ink-600">{t("work.sheet.startWorkHint")}</span>
          </label>
          <Switch id="work-start" checked={startWork} onCheckedChange={setStartWork} />
        </div>
      )}
      <Button
        className="w-full"
        loading={create.isPending}
        disabled={!workerId || instructions.trim().length < LIMITS.workTaskInstructions.min}
        onClick={() => {
          setError(null);
          create.mutate(
            {
              reportId: r.id,
              reportNumber: r.number,
              body: {
                workerMembershipId: workerId,
                instructions: instructions.trim(),
                expectedStatus: r.status,
                ...(due ? { dueAt: new Date(due).toISOString() } : {}),
                ...(canStart && startWork ? { startWork: true } : {}),
              },
            },
            {
              onSuccess: () => {
                toast.success(t("work.sheet.created"));
                setInstructions("");
                setDue("");
              },
              onError: (err) => setError(applyServerErrors(err, () => undefined, t("forms.genericError"))),
            },
          );
        }}
      >
        {t("work.sheet.create")}
      </Button>
    </div>
  );
}

type Mode = "approve" | "return" | "cancel" | null;

function TaskCard({ task, r, now }: { task: WorkTask; r: ReportDetail; now: Date }) {
  const { t } = useTranslation();
  const approve = useApproveTask();
  const sendBack = useReturnTask();
  const cancel = useCancelTask();
  const [mode, setMode] = useState<Mode>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const open = (m: Mode) => {
    setMode(m);
    setNote("");
    setError(null);
  };
  const onError = (err: unknown) => setError(applyServerErrors(err, () => undefined, t("forms.genericError")));
  const done = (message: string) => () => {
    toast.success(message);
    open(null);
  };
  const pending = approve.isPending || sendBack.isPending || cancel.isPending;
  const noteMin = mode === "approve" ? 1 : mode === "return" ? LIMITS.workTaskReturnNote.min : 0;
  return (
    <li className="rounded-3xl bg-white p-4 ring-1 ring-ink-900/[0.06]">
      <div className="flex flex-wrap items-center gap-2">
        <WorkStatePill state={task.state} />
        <span className="text-body-sm font-bold text-ink-900">
          {task.worker.displayName}
          {!task.worker.active && <span className="font-semibold text-ink-600"> ({t("work.sheet.workerInactive")})</span>}
        </span>
      </div>
      <DueLine task={task} now={now} className="mt-2" />
      <p className="mt-2 text-body-sm whitespace-pre-line text-ink-800">{task.instructions}</p>
      <p className="mt-1.5 text-caption text-ink-600">{t("work.sheet.givenBy", { when: formatRelative(task.createdAt, now), name: task.createdBy })}</p>

      {task.photos.length > 0 && <PhotoStrip photos={task.photos} className="mt-3" />}
      {task.submittedAt && task.state !== "CANCELLED" && <p className="mt-2 text-caption text-ink-600">{t("work.sheet.submittedAt", { when: formatRelative(task.submittedAt, now) })}</p>}
      {task.completionNote && (
        <p className="mt-2 rounded-2xl bg-ink-50 p-3 text-body-sm whitespace-pre-line text-ink-800">
          <span className="block text-caption font-bold text-ink-700">{t("work.completionNote")}</span>
          {task.completionNote}
        </p>
      )}
      {task.reviewNote && (
        <p className="mt-2 rounded-2xl bg-warning-tint p-3 text-body-sm whitespace-pre-line text-warning-fg">
          <span className="block text-caption font-bold">
            {t("work.reviewNote")}
            {task.reviewedBy && ` · ${t("work.sheet.reviewedBy", { name: task.reviewedBy })}`}
          </span>
          {task.reviewNote}
        </p>
      )}
      {task.state === "CANCELLED" && (
        <p className="mt-2 text-caption text-ink-700">
          {task.cancelReason && t(`work.cancelReasons.${task.cancelReason}`)} {task.cancelledAt && formatDateTime(task.cancelledAt)}
          {task.cancelNote && <span className="mt-1 block whitespace-pre-line text-ink-800">{task.cancelNote}</span>}
        </p>
      )}

      {mode === null && (task.permissions.canReview || task.permissions.canCancel) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {task.permissions.canReview && (
            <>
              <Button size="sm" onClick={() => open("approve")}>
                <CheckCheck aria-hidden="true" />
                {t("work.sheet.approve")}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => open("return")}>
                <Undo2 aria-hidden="true" />
                {t("work.sheet.return")}
              </Button>
            </>
          )}
          {task.permissions.canCancel && (
            <Button size="sm" variant="tertiary" onClick={() => open("cancel")}>
              <Ban aria-hidden="true" />
              {t("work.sheet.cancel")}
            </Button>
          )}
        </div>
      )}

      {mode !== null && (
        <div className="mt-4 space-y-3 rounded-2xl bg-ink-50 p-4">
          <p className="text-body-sm font-bold text-ink-900">{t(mode === "approve" ? "work.sheet.approveTitle" : mode === "return" ? "work.sheet.returnTitle" : "work.sheet.cancelTitle")}</p>
          <p className="text-caption text-ink-700">{t(mode === "approve" ? "work.sheet.approveText" : mode === "return" ? "work.sheet.returnText" : "work.sheet.cancelText")}</p>
          {error && <FormAlert>{error}</FormAlert>}
          <FormField label={t(mode === "approve" ? "work.sheet.resolutionNote" : mode === "return" ? "work.sheet.returnNote" : "work.sheet.cancelNote")} optional={mode === "cancel"}>
            {(c) => (
              <Textarea
                {...c}
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                {...(mode === "approve" ? { placeholder: t("work.sheet.resolutionNotePlaceholder") } : {})}
              />
            )}
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={mode === "cancel" ? "danger" : "primary"}
              loading={pending}
              disabled={note.trim().length < noteMin}
              onClick={() => {
                setError(null);
                const text = note.trim();
                if (mode === "approve") {
                  approve.mutate(
                    { taskId: task.id, reportNumber: r.number, body: { expectedStatus: r.status, resolutionNote: text } },
                    { onSuccess: done(t("work.sheet.approved")), onError },
                  );
                } else if (mode === "return") {
                  sendBack.mutate({ taskId: task.id, reportNumber: r.number, body: { note: text } }, { onSuccess: done(t("work.sheet.returned")), onError });
                } else {
                  cancel.mutate({ taskId: task.id, reportNumber: r.number, body: text ? { note: text } : {} }, { onSuccess: done(t("work.sheet.cancelled")), onError });
                }
              }}
            >
              {t(mode === "approve" ? "work.sheet.approve" : mode === "return" ? "work.sheet.return" : "work.sheet.cancel")}
            </Button>
            <Button size="sm" variant="tertiary" disabled={pending} onClick={() => open(null)}>
              {t("actions.cancel")}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

export function FieldWorkTab({ r }: { r: ReportDetail }) {
  const { t } = useTranslation();
  const list = useReportTasks(r.id);
  const ctx = useWorkspaceContext();
  const [now] = useState(() => new Date());
  if (list.isError) return <ErrorState compact error={list.error} onRetry={() => void list.refetch()} />;
  const d = list.data;
  if (!d) return <Skeleton className="h-48 rounded-3xl" aria-busy="true" />;
  const assigned = r.assignment?.institution.slug;
  const holds = !!assigned && (ctx.data?.memberships ?? []).some((m) => m.institution.slug === assigned);
  const hasActive = d.tasks.some((x) => isActiveWorkTask(x.state));
  const hint = !holds
    ? t("work.sheet.notAssigned")
    : !reportAcceptsWork(r.status)
      ? t("work.sheet.notReady")
      : hasActive
        ? t("work.sheet.activeExists")
        : d.workers.length === 0
          ? t("work.sheet.noWorkers")
          : null;
  return (
    <div className="space-y-5">
      {d.canCreate ? <CreateTask key={d.workers.map((w) => w.membershipId).join()} r={r} workers={d.workers} /> : hint && <FormAlert tone="info">{hint}</FormAlert>}
      <section aria-labelledby="field-history">
        <h3 id="field-history" className="text-body font-bold text-ink-900">
          {t("work.sheet.history")}
        </h3>
        {d.tasks.length === 0 ? (
          <p className="mt-2 text-body-sm text-ink-600">{t("work.sheet.none")}</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {d.tasks.map((task) => (
              <TaskCard key={task.id} task={task} r={r} now={now} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
