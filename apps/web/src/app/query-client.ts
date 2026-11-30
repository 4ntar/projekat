import { QueryClient } from "@tanstack/react-query";
import { isApiError } from "@/lib/api/client";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      // Try once even when the browser says offline: the service worker may answer from its cache
      // (cities, categories). Only if that fails does the query pause until the connection returns.
      networkMode: "offlineFirst",
      // Retry network blips, never client errors (4xx are definitive).
      retry: (count, error) => {
        if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
        return count < 2;
      },
    },
    mutations: { retry: false },
  },
});
