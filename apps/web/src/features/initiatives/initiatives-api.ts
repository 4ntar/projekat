import type {
  CreateInitiativeBody,
  InitiativeCard,
  InitiativeCategory,
  InitiativeDetail,
  InitiativeEngagement,
  InitiativeListScope,
  UpdateInitiativeBody,
  UploadedInitiativeImage,
} from "@mojgrad/shared";
import { keepPreviousData, queryOptions, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { uploadMultipart } from "@/features/reports/reports-api";
import { api, ApiError } from "@/lib/api/client";

export interface InitiativeFilters {
  city: string;
  status?: InitiativeListScope;
  category?: InitiativeCategory;
  limit?: number;
}

type ListPage = { data: InitiativeCard[]; meta: { nextCursor: string | null; hasMore: boolean } };

export const initiativeKeys = {
  all: ["initiatives"] as const,
  list: (f: InitiativeFilters) => ["initiatives", "list", f] as const,
  detail: (id: string) => ["initiatives", "detail", id] as const,
};

export function useInitiatives(filters: InitiativeFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: initiativeKeys.list(filters),
    enabled,
    initialPageParam: undefined as string | undefined,
    placeholderData: keepPreviousData,
    queryFn: ({ pageParam, signal }) =>
      api<ListPage>("/initiatives", {
        signal,
        query: { city: filters.city, status: filters.status, category: filters.category, limit: filters.limit, cursor: pageParam },
      }),
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
  });
}

/** Shared by useInitiative and the route loader that starts the request while the page's code loads. */
export const initiativeQuery = (id: string) =>
  queryOptions({
    queryKey: initiativeKeys.detail(id),
    queryFn: () => api<{ data: InitiativeDetail }>(`/initiatives/${id}`).then((r) => r.data),
    retry: (count, err) => !(err instanceof ApiError && (err.status === 404 || err.status === 400)) && count < 2,
  });

export function useInitiative(id: string | undefined) {
  return useQuery({ ...initiativeQuery(id ?? ""), enabled: !!id });
}

function useDetailMutation<TBody>(id: string, request: (body: TBody) => Promise<InitiativeDetail>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (detail) => {
      qc.setQueryData(initiativeKeys.detail(id), detail);
      void qc.invalidateQueries({ queryKey: ["initiatives", "list"] });
    },
  });
}

export function useCreateInitiative() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateInitiativeBody) => api<{ data: InitiativeDetail }>("/initiatives", { method: "POST", body }).then((r) => r.data),
    onSuccess: (detail) => {
      qc.setQueryData(initiativeKeys.detail(detail.id), detail);
      void qc.invalidateQueries({ queryKey: ["initiatives", "list"] });
    },
  });
}

export const useUpdateInitiative = (id: string) =>
  useDetailMutation(id, (body: UpdateInitiativeBody) =>
    api<{ data: InitiativeDetail }>(`/initiatives/${id}`, { method: "PATCH", body }).then((r) => r.data),
  );

export const usePostInitiativeUpdate = (id: string) =>
  useDetailMutation(id, (body: { body: string; isImportant: boolean }) =>
    api<{ data: InitiativeDetail }>(`/initiatives/${id}/updates`, { method: "POST", body }).then((r) => r.data),
  );

export const useEndorseInitiative = (id: string) =>
  useDetailMutation(id, (institutionId: string | null) =>
    api<{ data: InitiativeDetail }>(`/initiatives/${id}/endorsement`, institutionId ? { method: "PUT", body: { institutionId } } : { method: "DELETE" }).then(
      (r) => r.data,
    ),
  );

/** Support or sign-up with an optimistic update and rollback (CLAUDE.md frontend conventions). */
export function useInitiativeEngagement(id: string, kind: "support" | "participation") {
  const qc = useQueryClient();
  const key = initiativeKeys.detail(id);
  return useMutation({
    mutationFn: (on: boolean) =>
      api<{ data: InitiativeEngagement }>(`/initiatives/${id}/${kind}`, { method: on ? "PUT" : "DELETE" }).then((r) => r.data),
    onMutate: async (on) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<InitiativeDetail>(key);
      if (previous?.viewer) {
        const was = kind === "support" ? previous.viewer.supported : previous.viewer.participating;
        const delta = on === was ? 0 : on ? 1 : -1;
        qc.setQueryData<InitiativeDetail>(key, {
          ...previous,
          viewer: kind === "support" ? { ...previous.viewer, supported: on } : { ...previous.viewer, participating: on },
          ...(kind === "support" ? { supportCount: previous.supportCount + delta } : { participantCount: previous.participantCount + delta }),
        });
      }
      return { previous };
    },
    onError: (_err, _on, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSuccess: (state) => {
      const current = qc.getQueryData<InitiativeDetail>(key);
      if (current) {
        qc.setQueryData<InitiativeDetail>(key, {
          ...current,
          supportCount: state.supportCount,
          participantCount: state.participantCount,
          viewer: { supported: state.supported, participating: state.participating },
        });
      }
      void qc.invalidateQueries({ queryKey: ["initiatives", "list"] });
    },
  });
}

export const uploadInitiativeImage = (file: Blob, onProgress: (ratio: number) => void, signal?: AbortSignal) =>
  uploadMultipart<UploadedInitiativeImage>("/initiatives/images", undefined, file, onProgress, signal);
