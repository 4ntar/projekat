import type { FlagQueueItem, FlagReason, ModerationSummary } from "@mojgrad/shared";
import { FLAG_REASONS } from "@mojgrad/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOff, Image as ImageIcon, MessageCircle, RotateCcw, ShieldCheck, User, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { toast } from "sonner";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, isApiError } from "@/lib/api/client";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

type Page = { data: FlagQueueItem[]; meta: { page: number; total: number; totalPages: number } };

function Item({ f }: { f: FlagQueueItem }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const done = () => void qc.invalidateQueries({ queryKey: ["moderation"] });
  const fail = (err: unknown) => toast.error(isApiError(err) ? (err.detail ?? t("forms.genericError")) : t("forms.genericError"));
  const act = useMutation({
    mutationFn: (action: "HIDE" | "RESTORE") => api("/moderation/actions", { method: "POST", body: { targetType: f.target.type, targetId: f.target.id, action, reason: note.trim() } }),
    onSuccess: (_r, action) => (toast.success(t(action === "HIDE" ? "moderation.hidden" : "moderation.restored")), done()),
    onError: fail,
  });
  const resolve = useMutation({
    mutationFn: (outcome: "ACTION_TAKEN" | "DISMISSED") => api(`/moderation/flags/${f.id}/resolve`, { method: "POST", body: { outcome, note: note.trim() } }),
    onSuccess: () => (toast.success(t("moderation.resolved")), done()),
    onError: fail,
  });
  const Icon = f.target.type === "comment" ? MessageCircle : f.target.type === "image" ? ImageIcon : f.target.type === "user" ? User : ShieldCheck;
  const hidden = f.target.state === "HIDDEN" || f.target.state === "QUARANTINED";
  const canHide = f.target.type !== "user" && !hidden && f.target.state !== "DELETED";
  return (
    <li className="surface-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full px-3 py-1 text-caption font-bold", f.reason === "PRIVACY" ? "bg-danger-tint text-danger-fg" : "bg-ink-100 text-ink-700")}>{t(`flag.reasons.${f.reason}.label`)}</span>
        <span className="inline-flex items-center gap-1 text-caption font-semibold text-ink-600">
          <Icon className="size-3.5" aria-hidden="true" /> {t(`moderation.types.${f.target.type}`)}
        </span>
        {f.openFlagsOnTarget > 1 && <span className="rounded-full bg-warning-tint px-2.5 py-0.5 text-caption font-bold text-warning-fg">{t("moderation.reports", { count: f.openFlagsOnTarget })}</span>}
        {hidden && <span className="rounded-full bg-ink-900 px-2.5 py-0.5 text-caption font-bold text-white">{t("moderation.isHidden")}</span>}
        <span className="ml-auto text-caption text-ink-600">{formatRelative(f.createdAt)}</span>
      </div>
      <div className="mt-3 flex gap-3">
        {f.target.imageUrl && <img src={f.target.imageUrl} alt="" className="size-20 rounded-2xl object-cover" />}
        <div className="min-w-0">
          {f.target.text && <p className="line-clamp-4 text-body whitespace-pre-line text-ink-900">{f.target.text}</p>}
          {f.target.href && (
            <Link to={f.target.href} target="_blank" rel="noopener" className="mt-1 inline-block text-body-sm font-bold text-brand-700 hover:underline">
              {f.target.reportNumber ? `#${f.target.reportNumber}` : t("moderation.open")}
            </Link>
          )}
        </div>
      </div>
      <p className="mt-3 text-body-sm text-ink-700">
        <span className="font-semibold">{f.reporter.displayName}:</span> {f.details ?? t("moderation.noDetails")}
      </p>
      {f.candidateReport && (
        <p className="mt-1 text-body-sm text-ink-700">
          {t("moderation.candidate")}{" "}
          <Link to={`/prijave/${f.candidateReport.number}`} className="font-bold text-brand-700 hover:underline">
            #{f.candidateReport.number} {f.candidateReport.title}
          </Link>
        </p>
      )}
      {f.status === "OPEN" && (
        <div className="mt-4 space-y-3">
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={t("moderation.notePlaceholder")} aria-label={t("moderation.note")} />
          <div className="flex flex-wrap gap-2">
            {canHide && (
              <Button size="sm" variant="danger" disabled={note.trim().length < 3} loading={act.isPending && act.variables === "HIDE"} onClick={() => act.mutate("HIDE")}>
                <EyeOff aria-hidden="true" />
                {t("moderation.hide")}
              </Button>
            )}
            {hidden && (
              <Button size="sm" variant="secondary" disabled={note.trim().length < 3} loading={act.isPending && act.variables === "RESTORE"} onClick={() => act.mutate("RESTORE")}>
                <RotateCcw aria-hidden="true" />
                {t("moderation.restore")}
              </Button>
            )}
            <Button size="sm" variant="secondary" disabled={!note.trim()} loading={resolve.isPending} onClick={() => resolve.mutate(f.target.type === "user" ? "ACTION_TAKEN" : "DISMISSED")}>
              <X aria-hidden="true" />
              {f.target.type === "user" ? t("moderation.handled") : t("moderation.dismiss")}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

/** `/moderacija`: moderators review flags; privacy complaints first. */
export function Component() {
  const { t } = useTranslation();
  const [reason, setReason] = useState<FlagReason | "">("");
  const [page, setPage] = useState(1);
  const summary = useQuery({ queryKey: ["moderation", "summary"], queryFn: () => api<{ data: ModerationSummary }>("/moderation/summary").then((r) => r.data) });
  const queue = useQuery({
    queryKey: ["moderation", "queue", reason, page],
    placeholderData: keepPreviousData,
    queryFn: () => api<Page>("/moderation/flags", { query: { reason: reason || undefined, page } }),
  });
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-5 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("moderation.title")} · MojGrad.ba`}</title>
      <h1 className="text-h1 text-ink-900">{t("moderation.title")}</h1>
      <p className="mt-2 text-body-lg text-ink-700">{t("moderation.lead")}</p>
      <div role="radiogroup" aria-label={t("flag.reason")} className="mt-5 flex flex-wrap gap-2">
        {(["", ...FLAG_REASONS] as const).map((r) => (
          <button
            key={r || "all"}
            type="button"
            role="radio"
            aria-checked={reason === r}
            onClick={() => (setReason(r), setPage(1))}
            className={cn(
              "h-10 rounded-full px-4 text-body-sm font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300",
              reason === r ? "bg-ink-900 text-white" : "glass text-ink-700 shadow-xs",
            )}
          >
            {r ? t(`flag.reasons.${r}.label`) : t("moderation.all")} <span className="tabular opacity-70">{r ? (summary.data?.byReason[r] ?? 0) : (summary.data?.open ?? 0)}</span>
          </button>
        ))}
      </div>
      <div className="mt-6">
        {queue.isError ? (
          <ErrorState error={queue.error} onRetry={() => void queue.refetch()} />
        ) : !queue.data ? (
          <Skeleton className="h-48 rounded-[28px]" />
        ) : queue.data.data.length === 0 ? (
          <EmptyState icon={ShieldCheck} tone="positive" title={t("moderation.empty")} />
        ) : (
          <>
            <ul className="space-y-3">
              {queue.data.data.map((f) => (
                <Item key={f.id} f={f} />
              ))}
            </ul>
            {queue.data.meta.totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                  {t("actions.back")}
                </Button>
                <span className="text-body-sm text-ink-700">
                  {page} / {queue.data.meta.totalPages}
                </span>
                <Button variant="secondary" size="sm" disabled={page >= queue.data.meta.totalPages} onClick={() => setPage((p) => p + 1)}>
                  {t("actions.next")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
