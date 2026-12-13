// `/radni-prostor/radnici` („Terenski rad", Phase 14.4): the field tasks of the officer's institutions in the
// workspace city (work waiting for review first) and, per institution, its workers and open invitations.
// Admins of an institution add workers (a made account with a temporary password, ADR 030, or an e-mail invitation)
// and remove them; officers see them. A task opens the report sheet on its „Teren" tab (`?prijava=`), where tasks are
// given, reviewed and cancelled.
import type { Worker, WorkerAccountCredentials, WorkTask, WorkTaskState } from "@mojgrad/shared";
import { workerAccountBodySchema, workerInvitationBodySchema } from "@mojgrad/shared";
import { ClipboardCheck, Copy, KeyRound, MailPlus, Send, Trash2, UserMinus, UserPlus, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { SimulationBadge } from "@/components/brand/SimulationBadge";
import { FormAlert } from "@/components/forms/FormField";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Segmented } from "@/components/patterns/Segmented";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ReportSheet } from "@/features/workspace/ReportSheet";
import { useWorkspaceCity, useWorkspaceContext } from "@/features/workspace/workspace-api";
import { isApiError } from "@/lib/api/client";
import { formatDate, formatDateTime, formatRelative } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  useCreateWorkerAccount,
  useInstitutionWorkers,
  useInviteWorker,
  useNewTemporaryPassword,
  useRevokeInvitation,
  useRevokeWorker,
  useWorkspaceTasks,
} from "./work-api";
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

/** The invitation form (14.4). `initialEmail` comes from „Napravi račun" when the address already had an account. */
function InviteForm({ slug, initialEmail = "" }: { slug: string; initialEmail?: string }) {
  const { t } = useTranslation();
  const invite = useInviteWorker(slug);
  const [email, setEmail] = useState(initialEmail);
  const [error, setError] = useState<string | null>(null);
  const valid = workerInvitationBodySchema.safeParse({ email }).success;
  const send = useRef<HTMLButtonElement>(null);
  // Handed over from „Napravi račun": the button that did it is gone, so focus lands on the next step.
  useEffect(() => {
    if (initialEmail) send.current?.focus();
  }, [initialEmail]);
  return (
    <form
      className="mt-3"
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
        <Button ref={send} type="submit" loading={invite.isPending} disabled={!valid}>
          <Send aria-hidden="true" />
          {t("work.field.inviteSubmit")}
        </Button>
      </div>
    </form>
  );
}

/** „Napravi račun" (ADR 030): name and e-mail; the answer's temporary password goes to the dialog, shown once. */
function AccountForm({
  slug,
  onCreated,
  onInvite,
}: {
  slug: string;
  onCreated: (made: WorkerAccountCredentials) => void;
  /** The address already has an account: invite it instead (ADR 030). */
  onInvite: (email: string) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateWorkerAccount(slug);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const valid = workerAccountBodySchema.safeParse({ displayName, email }).success;
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        setError(null);
        setTaken(null);
        create.mutate(
          { displayName, email },
          {
            onSuccess: (made) => {
              // The password lives on only in the dialog's state.
              create.reset();
              setDisplayName("");
              setEmail("");
              onCreated(made);
            },
            onError: (err) => {
              setError((isApiError(err) && (err.fieldErrors[0]?.message ?? err.detail)) || t("forms.genericError"));
              if (isApiError(err) && err.code === "EMAIL_TAKEN") setTaken(email);
            },
          },
        );
      }}
    >
      <p className="text-caption text-ink-600">{t("work.field.accountHint")}</p>
      {error && <FormAlert>{error}</FormAlert>}
      {taken && (
        <Button type="button" variant="secondary" size="sm" onClick={() => onInvite(taken)}>
          <MailPlus aria-hidden="true" />
          {t("work.field.inviteInstead")}
        </Button>
      )}
      <div>
        <label htmlFor={`account-name-${slug}`} className="text-body-sm font-bold text-ink-900">
          {t("work.field.accountName")}
        </label>
        <Input id={`account-name-${slug}`} autoComplete="off" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="mt-1" />
      </div>
      <div>
        <label htmlFor={`account-email-${slug}`} className="text-body-sm font-bold text-ink-900">
          {t("work.field.accountEmail")}
        </label>
        <p id={`account-email-${slug}-hint`} className="mt-0.5 text-caption text-ink-600">
          {t("work.field.accountEmailHint")}
        </p>
        <Input
          id={`account-email-${slug}`}
          aria-describedby={`account-email-${slug}-hint`}
          type="email"
          autoComplete="off"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1"
        />
      </div>
      <Button type="submit" loading={create.isPending} disabled={!valid}>
        <UserPlus aria-hidden="true" />
        {t("work.field.accountSubmit")}
      </Button>
    </form>
  );
}

type AddMode = "account" | "invite";

/** „Dodaj radnika" (Phase 15.3): a made account with a temporary password (ADR 030) or an e-mail invitation (14.4). */
function AddWorker({ slug, onCreated }: { slug: string; onCreated: (made: WorkerAccountCredentials) => void }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<AddMode>("account");
  const [handedOver, setHandedOver] = useState("");
  return (
    <section className="mt-5 rounded-3xl bg-ink-50 p-4" aria-labelledby={`add-${slug}`}>
      <h3 id={`add-${slug}`} className="text-body font-bold text-ink-900">
        {t("work.field.add")}
      </h3>
      {/* Chips wrap: side by side the two choices are wider than the card on a 320 px phone. */}
      <Segmented
        className="mt-2"
        variant="chips"
        label={t("work.field.addMode")}
        value={mode}
        options={[
          { value: "account", label: t("work.field.modes.account") },
          { value: "invite", label: t("work.field.modes.invite") },
        ]}
        onChange={(next) => {
          setHandedOver("");
          setMode(next);
        }}
      />
      {mode === "account" ? (
        <AccountForm
          slug={slug}
          onCreated={onCreated}
          onInvite={(email) => {
            setHandedOver(email);
            setMode("invite");
          }}
        />
      ) : (
        <InviteForm key={handedOver} slug={slug} initialEmail={handedOver} />
      )}
    </section>
  );
}

/** A made account's sign-in details, shown once (ADR 030): the admin gives them to the worker in person. */
function CredentialsDialog({ credentials, onClose }: { credentials: { made: WorkerAccountCredentials; renewed: boolean } | null; onClose: () => void }) {
  const { t } = useTranslation();
  const made = credentials?.made;
  const canCopy = typeof navigator !== "undefined" && !!navigator.clipboard;
  return (
    <Dialog open={!!made} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {made && (
          <>
            <DialogHeader>
              <DialogTitle>{credentials.renewed ? t("work.field.renewedTitle") : t("work.field.madeTitle")}</DialogTitle>
              <DialogDescription>{t("work.field.credentialsText", { name: made.displayName })}</DialogDescription>
            </DialogHeader>
            <dl className="space-y-4 rounded-2xl bg-ink-50 p-4">
              <div>
                <dt className="text-caption font-bold text-ink-600">{t("work.field.signInEmail")}</dt>
                <dd className="mt-0.5 text-body font-semibold break-all text-ink-900">{made.email}</dd>
              </div>
              <div>
                <dt className="text-caption font-bold text-ink-600">{t("work.field.temporaryPassword")}</dt>
                <dd className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="font-mono text-h3 tracking-wide text-ink-900 select-all">{made.temporaryPassword}</span>
                  {canCopy && (
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={t("work.field.copyLabel")}
                      onClick={() =>
                        void navigator.clipboard.writeText(made.temporaryPassword).then(
                          () => toast.success(t("work.field.copied")),
                          () => toast.error(t("work.field.copyFailed")),
                        )
                      }
                    >
                      <Copy aria-hidden="true" />
                      {t("work.field.copy")}
                    </Button>
                  )}
                </dd>
              </div>
            </dl>
            <p className="text-body-sm text-ink-700">{t("work.field.validUntil", { date: formatDateTime(made.expiresAt) })}</p>
            <DialogFooter>
              <DialogClose asChild>
                <Button>{t("work.field.done")}</Button>
              </DialogClose>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A made account that awaits its first sign-in: until when its temporary password works (ADR 030). */
function FirstSignInLine({ account }: { account: NonNullable<Worker["madeAccount"]> }) {
  const { t } = useTranslation();
  if (!account.awaitingFirstSignIn || !account.temporaryPasswordExpiresAt) return null;
  return (
    <span className={cn("block text-caption font-semibold", account.temporaryPasswordExpired ? "text-danger-fg" : "text-ink-700")}>
      {account.temporaryPasswordExpired
        ? t("work.field.temporaryExpired")
        : t("work.field.awaitingFirstSignIn", { date: formatDateTime(account.temporaryPasswordExpiresAt) })}
    </span>
  );
}

/** One institution's crew: workers (with their active tasks), open invitations and, for admins, „Dodaj radnika". */
function WorkersCard({ institution }: { institution: { slug: string; name: string; verification: string } }) {
  const { t } = useTranslation();
  const list = useInstitutionWorkers(institution.slug);
  const revokeWorker = useRevokeWorker(institution.slug);
  const revokeInvitation = useRevokeInvitation(institution.slug);
  const resend = useInviteWorker(institution.slug);
  const renew = useNewTemporaryPassword(institution.slug);
  const [credentials, setCredentials] = useState<{ made: WorkerAccountCredentials; renewed: boolean } | null>(null);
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
                <li key={w.membershipId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
                  <span className="min-w-0 flex-[1_1_12rem]">
                    <span className="block truncate text-body-sm font-bold text-ink-900">{w.displayName}</span>
                    {w.madeAccount && <span className="block truncate text-caption text-ink-600">{w.madeAccount.email}</span>}
                    <span className="block text-caption text-ink-600">
                      {t("work.field.joined", { date: formatDate(w.joinedAt) })} · {t("work.activeTasks", { count: w.activeTasks })}
                    </span>
                    {w.madeAccount && <FirstSignInLine account={w.madeAccount} />}
                  </span>
                  {d.canManage && w.madeAccount?.awaitingFirstSignIn && (
                    <ConfirmDialog
                      trigger={
                        <Button variant="secondary" size="sm" aria-label={t("work.field.newPasswordLabel", { name: w.displayName })}>
                          <KeyRound aria-hidden="true" />
                          <span className="hidden sm:inline">{t("work.field.newPassword")}</span>
                        </Button>
                      }
                      title={t("work.field.newPasswordTitle", { name: w.displayName })}
                      description={t("work.field.newPasswordText")}
                      confirmLabel={t("work.field.newPasswordConfirm")}
                      onConfirm={async () => {
                        const made = await renew.mutateAsync(w.membershipId);
                        renew.reset();
                        setCredentials({ made, renewed: true });
                      }}
                    />
                  )}
                  {d.canManage && (
                    <ConfirmDialog
                      trigger={
                        <Button variant="tertiary" size="sm" aria-label={t("work.field.removeLabel", { name: w.displayName })}>
                          <UserMinus aria-hidden="true" />
                          <span className="hidden sm:inline">{t("work.field.remove")}</span>
                        </Button>
                      }
                      title={t("work.field.removeTitle", { name: w.displayName })}
                      description={w.madeAccount?.awaitingFirstSignIn ? t("work.field.removeUnusedText") : t("work.field.removeText")}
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
          {d.canManage && <AddWorker slug={institution.slug} onCreated={(made) => setCredentials({ made, renewed: false })} />}
        </>
      )}
      <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />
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
