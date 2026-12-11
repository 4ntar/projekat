import type { Board, BoardQuery } from "@mojgrad/shared";
import { useQuery, type QueryKey } from "@tanstack/react-query";
import { newsKeys } from "@/features/news/news-api";
import { api } from "@/lib/api/client";

/**
 * The city notice board (`GET /cities/{citySlug}/board`). Its key sits under the news keys, so the workspace's
 * invalidation after publishing or withdrawing an announcement refreshes the board too. While a new filter
 * loads, the same city's previous board stays on screen (never another city's).
 */
export function useBoard(citySlug: string, filters: BoardQuery = {}) {
  const type = filters.type ?? "";
  const institution = filters.institution ?? "";
  return useQuery<Board, Error, Board, QueryKey>({
    queryKey: newsKeys.board(citySlug, type, institution),
    enabled: !!citySlug,
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === citySlug ? previous : undefined),
    queryFn: ({ signal }) =>
      api<{ data: Board }>(`/cities/${encodeURIComponent(citySlug)}/board`, { signal, query: { type: type || undefined, institution: institution || undefined } }).then((r) => r.data),
  });
}
