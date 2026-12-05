import type { Comment, CreateCommentBody, ReportCard, ReportDetail, ResolutionFeedbackBody, VoteResult } from "@mojgrad/shared";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { reportKeys } from "./reports-api";

type FeedPage = { data: ReportCard[]; meta: { nextCursor: string | null; hasMore: boolean } };
type Patch = Partial<Pick<ReportCard, "myVote" | "support" | "isSaved" | "isFollowing" | "followerCount" | "commentCount">>;

/** Applies the same patch to the detail cache and to every feed page that contains the report. */
function patchReport(qc: QueryClient, report: { id: string; number: number }, patch: Patch | ((r: ReportCard) => Patch)) {
  const apply = <T extends ReportCard>(r: T): T => ({ ...r, ...(typeof patch === "function" ? patch(r) : patch) });
  qc.setQueryData<ReportDetail>(reportKeys.detail(report.number), (r) => (r ? apply(r) : r));
  qc.setQueriesData<InfiniteData<FeedPage>>({ queryKey: ["reports", "feed"] }, (data) =>
    data ? { ...data, pages: data.pages.map((p) => ({ ...p, data: p.data.map((r) => (r.id === report.id ? apply(r) : r)) })) } : data,
  );
}

function snapshot(qc: QueryClient) {
  return [...qc.getQueriesData({ queryKey: reportKeys.all })];
}
function restore(qc: QueryClient, snap: ReturnType<typeof snapshot>) {
  for (const [key, data] of snap) qc.setQueryData(key, data);
}

export function useVote(report: { id: string; number: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (value: 1 | -1 | null) =>
      value === null
        ? api<{ data: VoteResult }>(`/reports/${report.id}/vote`, { method: "DELETE" }).then((r) => r.data)
        : api<{ data: VoteResult }>(`/reports/${report.id}/vote`, { method: "PUT", body: { value } }).then((r) => r.data),
    onMutate: async (value) => {
      await qc.cancelQueries({ queryKey: reportKeys.all });
      const snap = snapshot(qc);
      patchReport(qc, report, (r) => {
        let { up, down } = r.support;
        if (r.myVote === 1) up--;
        if (r.myVote === -1) down--;
        if (value === 1) up++;
        if (value === -1) down++;
        return { myVote: value, support: { up, down, net: up - down } };
      });
      return { snap };
    },
    onError: (_e, _v, ctx) => ctx && restore(qc, ctx.snap),
    onSuccess: (res) => patchReport(qc, report, { myVote: res.myVote, support: { up: res.upvoteCount, down: res.downvoteCount, net: res.net } }),
  });
}

export function useToggleFollow(report: { id: string; number: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (follow: boolean) => api<void>(`/reports/${report.id}/follow`, { method: follow ? "PUT" : "DELETE" }),
    onMutate: async (follow) => {
      await qc.cancelQueries({ queryKey: reportKeys.all });
      const snap = snapshot(qc);
      patchReport(qc, report, (r) => ({
        isFollowing: follow,
        followerCount: Math.max(0, r.followerCount + (follow === !!r.isFollowing ? 0 : follow ? 1 : -1)),
      }));
      return { snap };
    },
    onError: (_e, _v, ctx) => ctx && restore(qc, ctx.snap),
  });
}

export function useToggleSave(report: { id: string; number: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (save: boolean) => api<void>(`/reports/${report.id}/save`, { method: save ? "PUT" : "DELETE" }),
    onMutate: async (save) => {
      await qc.cancelQueries({ queryKey: reportKeys.all });
      const snap = snapshot(qc);
      patchReport(qc, report, { isSaved: save });
      return { snap };
    },
    onError: (_e, _v, ctx) => ctx && restore(qc, ctx.snap),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["me", "saved"] }),
  });
}

type CommentPage = { data: Comment[]; meta: { nextCursor: string | null; hasMore: boolean } };
const commentsKey = (reportId: string) => ["comments", reportId] as const;

export function useComments(reportId: string | undefined) {
  return useInfiniteQuery({
    queryKey: commentsKey(reportId ?? ""),
    enabled: !!reportId,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api<CommentPage>(`/reports/${reportId}/comments`, { signal, query: { cursor: pageParam } }),
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
  });
}

export function useCreateComment(report: { id: string; number: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateCommentBody) => api<{ data: Comment }>(`/reports/${report.id}/comments`, { method: "POST", body }).then((r) => r.data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: commentsKey(report.id) });
      patchReport(qc, report, (r) => ({ commentCount: r.commentCount + 1 }));
    },
  });
}

export function useUpdateComment(reportId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { id: string; body: string }) => api<{ data: Comment }>(`/comments/${p.id}`, { method: "PATCH", body: { body: p.body } }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: commentsKey(reportId) }),
  });
}

export function useDeleteComment(report: { id: string; number: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (commentId: string) => api<void>(`/comments/${commentId}`, { method: "DELETE" }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: commentsKey(report.id) }),
  });
}

/** J8: a citizen confirms the fix or says it is not resolved ("not resolved" waits for staff review). */
export function useResolutionFeedback(report: { id: string; number: number }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ResolutionFeedbackBody) => api<void>(`/reports/${report.id}/resolution-feedback`, { method: "POST", body }),
    onSettled: () => qc.invalidateQueries({ queryKey: reportKeys.detail(report.number) }),
  });
}
