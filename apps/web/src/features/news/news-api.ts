import type { NewsItem } from "@mojgrad/shared";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

/** Only http(s) URLs become links (SECURITY.md: never javascript:, data: or other schemes). */
export const safeHref = (url: string | null | undefined): string | null => (url && /^https?:\/\//i.test(url) ? url : null);

export type NewsFeedType = "all" | "official" | "news";
type FeedPage = { data: NewsItem[]; meta: { nextCursor: string | null; hasMore: boolean } };

export const newsKeys = {
  all: ["news"] as const,
  feed: (city: string, type: NewsFeedType, limit: number) => ["news", "feed", city, type, limit] as const,
  board: (city: string, type: string, institution: string) => ["news", "board", city, type, institution] as const,
  institution: (slug: string) => ["news", "institution", slug] as const,
  sources: ["news", "sources"] as const,
  workspace: ["news", "workspace"] as const,
};

export function useNewsFeed(city: string, type: NewsFeedType, limit = 20) {
  return useInfiniteQuery({
    queryKey: newsKeys.feed(city, type, limit),
    enabled: !!city,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) => api<FeedPage>("/news", { signal, query: { city, type, cursor: pageParam, limit } }),
    getNextPageParam: (last) => (last.meta.hasMore ? (last.meta.nextCursor ?? undefined) : undefined),
  });
}
