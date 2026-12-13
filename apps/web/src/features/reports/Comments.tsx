import type { Comment } from "@mojgrad/shared";
import { LIMITS } from "@mojgrad/shared";
import { BadgeCheck, CornerDownRight, Flag, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { toast } from "@/lib/toast";
import { applyServerErrors, FormAlert } from "@/components/forms/FormField";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { EmptyState } from "@/components/patterns/EmptyState";
import { ErrorState } from "@/components/patterns/ErrorState";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FlagDialog } from "@/features/moderation/FlagDialog";
import { useSession } from "@/features/session/session";
import { Avatar } from "@/layouts/TopBars";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useComments, useCreateComment, useDeleteComment, useUpdateComment } from "./engagement-api";

type ReportRef = { id: string; number: number };

function Composer({
  report,
  parentId,
  onDone,
  focusOnMount,
  officialInstitutionId,
}: {
  report: ReportRef;
  parentId?: string;
  onDone?: () => void;
  focusOnMount?: boolean;
  /** Staff posting on behalf of their institution (Službeni odgovor). */
  officialInstitutionId?: string | undefined;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The reply box the user just opened takes focus (no autoFocus attribute on page load).
  useEffect(() => {
    if (focusOnMount) inputRef.current?.focus();
  }, [focusOnMount]);
  const create = useCreateComment(report);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      await create.mutateAsync({
        body,
        ...(parentId ? { parentId } : {}),
        ...(officialInstitutionId ? { asOfficial: true, institutionId: officialInstitutionId } : {}),
      });
      setBody("");
      onDone?.();
    } catch (err) {
      setError(applyServerErrors(err, () => undefined, t("forms.genericError")));
    }
  };
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {error && <FormAlert>{error}</FormAlert>}
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={LIMITS.comment.max}
        rows={parentId ? 2 : 3}
        placeholder={t("comments.placeholder")}
        aria-label={parentId ? t("comments.reply") : t("comments.placeholder")}
        ref={inputRef}
      />
      <div className="flex justify-end gap-2">
        {onDone && parentId && (
          <Button type="button" variant="tertiary" size="sm" onClick={onDone}>
            {t("actions.cancel")}
          </Button>
        )}
        <Button type="submit" size="sm" loading={create.isPending} disabled={body.trim().length < LIMITS.comment.min}>
          {officialInstitutionId ? t("comments.submitOfficial") : t("comments.submit")}
        </Button>
      </div>
    </form>
  );
}

function CommentItem({ comment, report, isReply = false }: { comment: Comment | NonNullable<Comment["replies"]>[number]; report: ReportRef; isReply?: boolean }) {
  const { t } = useTranslation();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body ?? "");
  const update = useUpdateComment(report.id);
  const del = useDeleteComment(report);
  const name =
    comment.author.kind === "user" ? comment.author.displayName : comment.author.kind === "anonymous" ? t("report.anonymous") : t("report.formerUser");

  if (comment.state !== "VISIBLE" || comment.body === null) {
    return <p className="rounded-2xl bg-ink-50 px-4 py-3 text-body-sm text-ink-600 italic">{comment.state === "HIDDEN" ? t("comments.hidden") : t("comments.deleted")}</p>;
  }
  return (
    <div className={cn("rounded-3xl p-4", comment.isOfficial ? "bg-brand-50 ring-1 ring-brand-200" : "bg-white/70 ring-1 ring-ink-900/5")}>
      <div className="flex items-center gap-3">
        <Avatar name={comment.isOfficial && comment.institution ? comment.institution.name : name} className="size-9 text-caption" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 text-body-sm font-bold text-ink-900">
            {comment.isOfficial && comment.institution ? comment.institution.name : name}
            {comment.isOfficial && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white">
                <BadgeCheck className="size-3.5" aria-hidden="true" /> {t("comments.official")}
              </span>
            )}
          </p>
          <p className="text-caption text-ink-600">
            {comment.isOfficial && comment.officerName ? `${comment.officerName} · ` : ""}
            <time dateTime={comment.createdAt}>{formatRelative(comment.createdAt)}</time>
            {comment.editedAt && ` · ${t("report.edited")}`}
          </p>
        </div>
      </div>
      {editing ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate({ id: comment.id, body: draft }, { onSuccess: () => setEditing(false) });
          }}
        >
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={LIMITS.comment.max} rows={3} aria-label={t("comments.edit")} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="tertiary" size="sm" onClick={() => setEditing(false)}>
              {t("actions.cancel")}
            </Button>
            <Button type="submit" size="sm" loading={update.isPending}>
              {t("actions.save")}
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-3 text-body whitespace-pre-line text-ink-800">{comment.body}</p>
      )}
      {!editing && (
        <div className="mt-2 flex flex-wrap gap-1">
          {!isReply && comment.permissions.canReply && (
            <Button variant="tertiary" size="sm" onClick={() => setReplying((v) => !v)} aria-expanded={replying}>
              <CornerDownRight aria-hidden="true" />
              {t("comments.reply")}
            </Button>
          )}
          {comment.permissions.canEdit && (
            <Button variant="tertiary" size="sm" onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              {t("comments.edit")}
            </Button>
          )}
          {comment.permissions.canFlag && (
            <FlagDialog
              targetType="comment"
              targetId={comment.id}
              trigger={
                <Button variant="tertiary" size="sm">
                  <Flag aria-hidden="true" />
                  {t("flag.short")}
                </Button>
              }
            />
          )}
          {comment.permissions.canDelete && (
            <ConfirmDialog
              trigger={
                <Button variant="tertiary" size="sm" className="text-danger-fg">
                  <Trash2 aria-hidden="true" />
                  {t("actions.delete")}
                </Button>
              }
              title={t("comments.deleteConfirm")}
              description={t("comments.deleteText")}
              confirmLabel={t("actions.delete")}
              variant="danger"
              onConfirm={async () => {
                await del.mutateAsync(comment.id);
                toast.success(t("comments.deletedToast"));
              }}
            />
          )}
        </div>
      )}
      {replying && (
        <div className="mt-3">
          <Composer report={report} parentId={comment.id} onDone={() => setReplying(false)} focusOnMount />
        </div>
      )}
    </div>
  );
}

/** Threaded discussion (one reply level). Official responses stand out in brand colours. */
export function Comments({
  report,
  canComment,
  officialInstitutionId,
}: {
  report: ReportRef & { commentCount: number };
  canComment: boolean;
  officialInstitutionId?: string | undefined;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const { user, isInstitutionAccount } = useSession();
  const comments = useComments(report.id);
  const items = comments.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <section id="komentari" aria-labelledby="comments-title" className="surface-card scroll-mt-24 p-6">
      <h2 id="comments-title" className="flex items-center gap-2 text-h3 text-ink-900">
        <MessageCircle className="size-5 text-brand-600" aria-hidden="true" />
        {t("comments.title")}
        <span className="text-body font-semibold text-ink-600 tabular">({report.commentCount})</span>
      </h2>
      <div className="mt-5">
        {canComment ? (
          <Composer report={report} officialInstitutionId={officialInstitutionId} />
        ) : !user ? (
          <Button asChild variant="secondary">
            <Link to={`/prijavi-se?next=${encodeURIComponent(location.pathname)}`}>{t("comments.signIn")}</Link>
          </Button>
        ) : !user.emailVerified && (officialInstitutionId || !isInstitutionAccount) ? (
          // On the public page an institution's account never comments (ADR 029), verified or not.
          <FormAlert tone="info">{t("comments.verify")}</FormAlert>
        ) : null}
      </div>
      <div className="mt-6" aria-live="polite">
        {comments.isError ? (
          <ErrorState compact error={comments.error} onRetry={() => void comments.refetch()} />
        ) : comments.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-24 rounded-3xl" />
            <Skeleton className="h-24 rounded-3xl" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={MessageCircle} title={t("comments.empty")} className="py-6" />
        ) : (
          <ul className="space-y-3">
            {items.map((c) => (
              <li key={c.id} className="space-y-2">
                <CommentItem comment={c} report={report} />
                {!!c.replies?.length && (
                  <ul className="ml-6 space-y-2 border-l-2 border-ink-100 pl-4">
                    {c.replies.map((r) => (
                      <li key={r.id}>
                        <CommentItem comment={r} report={report} isReply />
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
        {comments.hasNextPage && (
          <div className="mt-4 flex justify-center">
            <Button variant="secondary" size="sm" loading={comments.isFetchingNextPage} onClick={() => void comments.fetchNextPage()}>
              {t("comments.loadMore")}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
