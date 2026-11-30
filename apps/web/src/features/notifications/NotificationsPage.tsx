import type { AppNotification, ReportStatus } from "@mojgrad/shared";
import { REPORT_STATUSES } from "@mojgrad/shared";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, BellOff, Building2, CheckCheck, MessageCircle, RefreshCcw, ShieldAlert, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { formatRelative, TIME_ZONE } from "@/lib/format";
import { STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { unreadQueryKey } from "./unread";

type Page = { data: AppNotification[]; meta: { nextCursor: string | null; hasMore: boolean } };

const isStatus = (v: unknown): v is ReportStatus => typeof v === "string" && (REPORT_STATUSES as readonly string[]).includes(v);
const dayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(iso));

function useNotifications(unreadOnly: boolean) {
  return useInfiniteQuery({
    queryKey: ["notifications", "list", unreadOnly],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api<Page>("/notifications", { signal, query: { cursor: pageParam, unreadOnly: unreadOnly ? "true" : undefined } }),
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
  });
}

function Icon({ n }: { n: AppNotification }) {
  const tile = (children: ReactNode, tone: string) => <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-2xl", tone)}>{children}</span>;
  const status = n.data.toStatus;
  if (n.type === "REPORT_STATUS_CHANGED" && isStatus(status)) {
    const M = STATUS_META[status].icon;
    return tile(<M className="size-5" aria-hidden="true" />, STATUS_META[status].pill);
  }
  switch (n.type) {
    case "REPORT_OFFICIAL_RESPONSE":
      return tile(<BadgeCheck className="size-5" aria-hidden="true" />, "bg-brand-100 text-brand-700");
    case "COMMENT_REPLY":
      return tile(<MessageCircle className="size-5" aria-hidden="true" />, "bg-iris-100 text-iris-700");
    case "REPORT_ASSIGNED":
      return tile(<Building2 className="size-5" aria-hidden="true" />, "bg-aqua-100 text-aqua-700");
    case "CONTENT_MODERATED":
      return tile(<ShieldAlert className="size-5" aria-hidden="true" />, "bg-warning-tint text-warning-fg");
    case "RESOLUTION_FEEDBACK_RECEIVED":
      return tile(<RefreshCcw className="size-5" aria-hidden="true" />, "bg-success-tint text-success-fg");
    default:
      return tile(<Sparkles className="size-5" aria-hidden="true" />, "bg-ink-100 text-ink-700");
  }
}

export function Component() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  // Day labels are relative to when the page opened (render must stay pure).
  const [openedAt] = useState(() => Date.now());
  const list = useNotifications(unreadOnly);
  const markRead = useMutation({
    mutationFn: (id: string) => api<void>(`/notifications/${id}/read`, { method: "POST" }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      void qc.invalidateQueries({ queryKey: unreadQueryKey });
    },
  });
  const markAll = useMutation({
    mutationFn: () => api<void>("/notifications/read-all", { method: "POST" }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const today = dayKey(new Date(openedAt).toISOString());
  const yesterday = dayKey(new Date(openedAt - 86_400_000).toISOString());
  const groups = new Map<string, AppNotification[]>();
  for (const n of items) {
    const k = dayKey(n.createdAt);
    const label = k === today ? t("notifications.today") : k === yesterday ? t("notifications.yesterday") : t("notifications.earlier");
    groups.set(label, [...(groups.get(label) ?? []), n]);
  }
  const text = (n: AppNotification) => {
    const status = n.data.toStatus;
    switch (n.type) {
      case "REPORT_STATUS_CHANGED":
        return isStatus(status) ? t("notifications.types.statusTo", { status: t(`status.${status}`) }) : t("notifications.types.status");
      case "REPORT_OFFICIAL_RESPONSE":
        return typeof n.data.institutionName === "string" ? t("notifications.types.officialFrom", { institution: n.data.institutionName }) : t("notifications.types.official");
      case "COMMENT_REPLY":
        return t("notifications.types.reply");
      case "REPORT_ASSIGNED":
        return typeof n.data.institutionName === "string" ? t("notifications.types.assignedTo", { institution: n.data.institutionName }) : t("notifications.types.assigned");
      case "RESOLUTION_FEEDBACK_RECEIVED":
        return t("notifications.types.feedback");
      case "CONTENT_MODERATED":
        return t("notifications.types.moderated");
      default:
        return t("notifications.types.other");
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-12 sm:px-6 lg:pt-2">
      <title>{`${t("notifications.title")} · MojGrad.ba`}</title>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-h1 text-ink-900">{t("notifications.title")}</h1>
        <Button variant="tertiary" size="sm" loading={markAll.isPending} onClick={() => markAll.mutate()} disabled={!items.some((n) => !n.readAt)}>
          <CheckCheck aria-hidden="true" />
          {t("notifications.markAll")}
        </Button>
      </div>
      <div role="radiogroup" aria-label={t("notifications.title")} className="glass mt-5 inline-flex rounded-full p-1 shadow-xs">
        {[false, true].map((u) => (
          <button
            key={String(u)}
            type="button"
            role="radio"
            aria-checked={unreadOnly === u}
            onClick={() => setUnreadOnly(u)}
            className={cn("h-10 rounded-full px-4 text-body-sm font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-brand-300", unreadOnly === u ? "bg-ink-900 text-white" : "text-ink-700")}
          >
            {u ? t("notifications.unread") : t("notifications.all")}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.isPending ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-20 rounded-3xl" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={BellOff} title={unreadOnly ? t("notifications.emptyUnread") : t("notifications.empty")} description={t("notifications.emptyText")} />
        ) : (
          [...groups].map(([label, group]) => (
            <section key={label} className="mb-6">
              <h2 className="mb-2 px-1 text-overline text-ink-600 uppercase">{label}</h2>
              <ul className="surface-card divide-y divide-ink-100 overflow-hidden">
                {group.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        if (!n.readAt) markRead.mutate(n.id);
                        void navigate(n.href);
                      }}
                      className="flex w-full items-start gap-3 p-4 text-left transition-colors outline-none hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:ring-[3px] focus-visible:ring-brand-300 focus-visible:ring-inset"
                    >
                      <Icon n={n} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-body-sm", n.readAt ? "font-semibold text-ink-800" : "font-bold text-ink-900")}>{text(n)}</span>
                        {n.report && <span className="mt-0.5 block truncate text-body-sm text-ink-600">#{n.report.number} · {n.report.title}</span>}
                        <span className="mt-1 block text-caption text-ink-600">{formatRelative(n.createdAt)}</span>
                      </span>
                      {!n.readAt && (
                        <span className="mt-2 size-2.5 shrink-0 rounded-full bg-brand-600">
                          <span className="sr-only">{t("notifications.unreadDot")}</span>
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
        {list.hasNextPage && (
          <div className="flex justify-center">
            <Button variant="secondary" loading={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              {t("feed.loadMore")}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
