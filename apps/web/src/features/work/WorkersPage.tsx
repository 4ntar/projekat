// `/radni-prostor/radnici` („Terenski rad", Phase 14.4): the field tasks of the officer's institutions in the
// workspace city (work waiting for review first) and, per institution, its workers and open invitations.
// Admins of an institution invite and remove workers; officers see them. A task opens the report sheet on
// its „Teren" tab (`?prijava=`), where tasks are given, reviewed and cancelled.
import type { WorkTask, WorkTaskState } from "@mojgrad/shared";
import { workerInvitationBodySchema } from "@mojgrad/shared";
import { ClipboardCheck, MailPlus, Send, Trash2, UserMinus, Users } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { FormAlert } from "@/components/forms/FormField";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportSheet } from "@/features/workspace/ReportSheet";
import { useWorkspaceCity, useWorkspaceContext } from "@/features/workspace/workspace-api";
import { isApiError } from "@/lib/api/client";
import { formatDate, formatDateTime, formatRelative } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useInstitutionWorkers, useInviteWorker, useRevokeInvitation, useRevokeWorker, useWorkspaceTasks } from "./work-api";
import { DueLine, WorkStatePill } from "./work-ui";
import "@/i18n/areas/work";

type View = "active" | "APPROVED" | "CANCELLED";
const VIEWS: readonly View[] = ["active", "APPROVED", "CANCELLED"];

function TaskRow({ task, now, onOpen }: { task: WorkTask; now: Date; onOpen: (n: number) => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => onOpen(task.report.number)}
      className="flex w-full flex-col gap-1.5 py-3.5 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300 sm:flex-row sm:items-center sm:gap-4"
    >
      <WorkStatePill state={task.state} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-sm font-bold text-ink-900">
          #{task.report.number} · {task.report.title}
        </span>
        <span className="block truncate text-caption text-ink-600">
          {t("work.field.worker", { name: task.worker.displayName })}
          {!task.worker.active && ` (${t("work.sheet.workerInactive")})`} · {formatRelative(task.createdAt, now)}
        </span>
      </span>
      <DueLine task={task} now={now} className="shrink-0" />
    </button>
  );
}

function InviteForm({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const invite = useInviteWorker(slug);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const valid = workerInvitationBodySchema.safeParse({ email }).success;
  return (
    <form
      className="mt-5 rounded-3xl bg-ink-50 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        setError(null);
        invite.mutate(email, {
          onSuccess: (inv) => {
            toast.success(t("work.field.invited", { email: inv.email }));
            setEmail("");
          },
          onError: (err) => setError((isApiError(err) && err.detail) || t("forms.genericError")),
        });
      }}
    >
      <label htmlFor={`invite-${slug}`} className="text-body-sm font-bold text-ink-900">
        {t("work.field.inviteLabel")}
      </label>
      <p id={`invite-${slug}-hint`} className="mt-0.5 text-caption text-ink-600">
        {t("work.field.inviteHint")}
      </p>
      {error && (
        <div className="mt-3">
          <FormAlert>{error}</FormAlert>
        </div>
      )}
      {/* Side by side only while the card spans the page: from xl it sits in the 26 rem column, where the row
          left the address field about 160 px wide (VA-46). */}
      <div className="mt-2 flex flex-col gap-2 sm:flex-row xl:flex-col">
        <Input
          id={`invite-${slug}`}
          aria-describedby={`invite-${slug}-hint`}
          type="email"
          autoComplete="off"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="sm:flex-1 xl:flex-none"
        />
        <Button type="submit" loading={invite.isPending} disabled={!valid}>
          <Send aria-hidden="true" />
          {t("work.field.inviteSubmit")}
        </Button>
      </div>
    </form>
  );
}

/** One institution's crew: workers (with their active tasks), open invitations and, for admins, the invite form. */
function WorkersCard({ institution }: { institution: { slug: string; name: string; verification: string } }) {
  const { t } = useTranslation();
  const list = useInstitutionWorkers(institution.slug);
  const revokeWorker = useRevokeWorker(institution.slug);
  const revokeInvitation = useRevokeInvitation(institution.slug);
  const resend = useInviteWorker(institution.slug);
  const d = list.data;
  return (
    <section className="surface-card p-5 sm:p-6" aria-labelledby={`crew-${institution.slug}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={`crew-${institution.slug}`} className="text-h3 text-ink-900">
          {t("work.field.workers")}: {institution.name}
        </h2>
        {institution.verification === "SIMULATED" && <SimulationBadge />}
      </div>
      {list.isError ? (
        <ErrorState className="mt-4" compact error={list.error} onRetry={() => void list.refetch()} />
      ) : !d ? (
        <Skeleton className="mt-4 h-32 rounded-3xl" />
      ) : (
        <>
          {d.workers.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={Users}
              title={t("work.field.noWorkers")}
              description={d.canManage ? t("work.field.noWorkersAdmin") : t("work.field.noWorkersOfficer")}
            />
          ) : (
            <ul className="mt-3 divide-y divide-ink-100">
              {d.workers.map((w) => (
                <li key={w.membershipId} className="flex items-center gap-3 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body-sm font-bold text-ink-900">{w.displayName}</span>
                    <span className="block text-caption text-ink-600">
                      {t("work.field.joined", { date: formatDate(w.joinedAt) })} · {t("work.activeTasks", { count: w.activeTasks })}
                    </span>
                  </span>
                  {d.canManage && (
                    <ConfirmDialog
                      trigger={
                        <Button variant="tertiary" size="sm" aria-label={t("work.field.removeLabel", { name: w.displayName })}>
                          <UserMinus aria-hidden="true" />
                          <span className="hidden sm:inline">{t("work.field.remove")}</span>
                        </Button>
                      }
                      title={t("work.field.removeTitle", { name: w.displayName })}
                      description={t("work.field.removeText")}
                      confirmLabel={t("work.field.remove")}
                      variant="danger"
                      onConfirm={async () => {
                        await revokeWorker.mutateAsync(w.membershipId);
                        toast.success(t("work.field.removed"));
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {d.canManage && d.invitations.length > 0 && (
            <>
              <h3 className="mt-5 text-body-sm font-bold text-ink-900">{t("work.field.invitations")}</h3>
              <ul className="mt-1 divide-y divide-ink-100">
                {d.invitations.map((inv) => (
                  <li key={inv.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-sm font-semibold text-ink-900">{inv.email}</span>
                      <span className="block text-caption text-ink-600">
                        {inv.expired ? (
                          <span className="font-bold text-danger-fg">{t("work.field.expired")}</span>
                        ) : (
                          t("work.field.invitationMeta", { name: inv.invitedBy, date: formatDateTime(inv.expiresAt) })
                        )}
                      </span>
                    </span>
                    {inv.expired && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={resend.isPending && resend.variables === inv.email}
                        onClick={() =>
                          resend.mutate(inv.email, {
                            onSuccess: () => toast.success(t("work.field.invited", { email: inv.email })),
                            onError: (err) => toast.error((isApiError(err) && err.detail) || t("forms.genericError")),
                          })
                        }
                      >
                        <MailPlus aria-hidden="true" />
                        {t("work.field.resend")}
                      </Button>
                    )}
                    <ConfirmDialog
                      trigger={
                        <Button variant="tertiary" size="sm" aria-label={t("work.field.revokeLabel", { email: inv.email })}>
                          <Trash2 aria-hidden="true" />
                          <span className="hidden sm:inline">{t("work.field.revoke")}</span>
                        </Button>
                      }
                      title={t("work.field.revokeTitle", { email: inv.email })}
                      description={t("work.field.revokeText")}
                      confirmLabel={t("work.field.revoke")}
                      onConfirm={async () => {
                        await revokeInvitation.mutateAsync(inv.id);
                        toast.success(t("work.field.revoked"));
                      }}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
          {d.canManage && <InviteForm slug={institution.slug} />}
        </>
      )}
    </section>
  );
}

export function Component() {
  const { t } = useTranslation();
  const { city } = useWorkspaceCity();
  const ctx = useWorkspaceContext();
  const [params, setParams] = useSearchParams();
  const [now] = useState(() => new Date());
  const view: View = VIEWS.find((v) => v === params.get("prikaz")) ?? "active";
  const tasks = useWorkspaceTasks(city, view === "active" ? null : (view satisfies WorkTaskState));
  // The open sheet lives in the URL (?prijava=123), like the queue: notifications link to it.
  const open = Number(params.get("prijava")) || null;
  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };
  // One crew per institution the officer belongs to in this city.
  const institutions = [...new Map((ctx.data?.memberships ?? []).filter((m) => m.city.slug === city).map((m) => [m.institution.slug, m.institution])).values()];
  return (
    <div className="space-y-6">
      <title>{`${t("work.field.title")} · MojGrad.ba`}</title>
      <div>
        <h1 className="text-h1 text-ink-900">{t("work.field.title")}</h1>
        <p className="mt-2 text-body-lg text-ink-700">{t("work.field.lead")}</p>
      </div>
      {/* grid-cols-1 (minmax(0, 1fr)): an implicit auto column grew to the longest unbroken line, a truncated
          invitation address, and pushed the page wider than 320 px (VA-43). */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <section className="surface-card p-5 sm:p-6" aria-labelledby="field-tasks">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="field-tasks" className="text-h3 text-ink-900">
              {t("work.field.tasks")}
            </h2>
            <Segmented
              label={t("work.field.filter")}
              value={view}
              options={VIEWS.map((v) => ({ value: v, label: t(`work.field.filters.${v}`) }))}
              onChange={(v) => update("prikaz", v === "active" ? null : v)}
            />
          </div>
          {tasks.isError ? (
            <ErrorState className="mt-4" compact error={tasks.error} onRetry={() => void tasks.refetch()} />
          ) : !tasks.data ? (
            <div className="mt-4 space-y-2" aria-busy="true">
              <Skeleton className="h-14 rounded-2xl" />
              <Skeleton className="h-14 rounded-2xl" />
              <Skeleton className="h-14 rounded-2xl" />
            </div>
          ) : tasks.data.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={ClipboardCheck}
              title={view === "active" ? t("work.field.empty") : t("work.field.emptyFiltered")}
              {...(view === "active" ? { description: t("work.field.emptyText") } : {})}
            />
          ) : (
            <ul className="mt-2 divide-y divide-ink-100">
              {tasks.data.map((task) => (
                <li key={task.id}>
                  <TaskRow task={task} now={now} onOpen={(n) => update("prijava", String(n))} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="space-y-6">
          {ctx.isError ? (
            <ErrorState compact error={ctx.error} onRetry={() => void ctx.refetch()} />
          ) : !ctx.data ? (
            <Skeleton className="h-48 rounded-[28px]" />
          ) : (
            institutions.map((inst) => <WorkersCard key={inst.slug} institution={inst} />)
          )}
        </div>
      </div>
      <ReportSheet number={open} initialTab="field" onClose={() => update("prijava", null)} />
    </div>
  );
}
