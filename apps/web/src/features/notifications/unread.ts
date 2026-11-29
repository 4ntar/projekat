import { useQuery } from "@tanstack/react-query";
import { useSession } from "@/features/session/session";
import { api } from "@/lib/api/client";

export const unreadQueryKey = ["notifications", "unread"] as const;

/** Cheap unread counter, polled every 60 s while the tab is visible (docs/ARCHITECTURE.md §8.3). */
export function useUnreadCount(): number {
  const { user } = useSession();
  const { data } = useQuery({
    queryKey: unreadQueryKey,
    queryFn: () => api<{ data: { count: number } }>("/notifications/unread-count").then((r) => r.data.count),
    enabled: !!user,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  return data ?? 0;
}
