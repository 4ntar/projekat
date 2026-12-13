// Web Push settings (Phase 14.6, API_DESIGN §5.21): the server's key, the person's kinds and devices, and
// this browser's subscription. Server state in TanStack Query; the browser's subscription is a query too,
// read from the service worker registration.
import type { PushConfig, PushPreferences, PushSettings, PushTestResult } from "@mojgrad/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { currentSubscription, endpointHash, pushSupport, subscribeThisBrowser, subscriptionBody } from "./push-device";

export const pushKeys = {
  all: ["push"] as const,
  config: ["push", "config"] as const,
  device: ["push", "device"] as const,
  settings: (hash: string | null) => ["push", "settings", hash] as const,
};

export function usePushConfig() {
  return useQuery({ queryKey: pushKeys.config, queryFn: () => api<{ data: PushConfig }>("/push/config").then((r) => r.data), staleTime: 5 * 60_000 });
}

export interface ThisDevice {
  endpoint: string;
  hash: string;
}

/** This browser's subscription; null without one, or where the browser cannot receive pushes. */
export function useThisDevice() {
  return useQuery({
    queryKey: pushKeys.device,
    queryFn: async (): Promise<ThisDevice | null> => {
      if (pushSupport() !== "supported") return null;
      const subscription = await currentSubscription().catch(() => null);
      return subscription ? { endpoint: subscription.endpoint, hash: await endpointHash(subscription.endpoint) } : null;
    },
  });
}

export function usePushSettings(hash: string | null, enabled: boolean) {
  return useQuery({
    queryKey: pushKeys.settings(hash),
    queryFn: () => api<{ data: PushSettings }>("/push/settings", { query: { endpointHash: hash ?? undefined } }).then((r) => r.data),
    enabled,
  });
}

/** The kinds apply to all the person's devices. Optimistic, rolled back on failure. */
export function useSavePushPreferences(hash: string | null) {
  const qc = useQueryClient();
  const key = pushKeys.settings(hash);
  return useMutation({
    mutationFn: (preferences: PushPreferences) => api<{ data: PushSettings }>("/push/preferences", { method: "PUT", body: preferences }).then((r) => r.data),
    onMutate: async (preferences) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<PushSettings>(key);
      if (previous) qc.setQueryData<PushSettings>(key, { ...previous, preferences });
      return { previous };
    },
    onError: (_error, _preferences, context) => {
      if (context?.previous) qc.setQueryData(key, context.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}

/** Subscribes this browser and tells the API. If the API refuses, the browser's subscription goes too. */
export function useEnablePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (publicKey: string) => {
      const subscription = await subscribeThisBrowser(publicKey);
      try {
        const settings = await api<{ data: PushSettings }>("/push/subscriptions", { method: "POST", body: subscriptionBody(subscription) }).then((r) => r.data);
        return { device: { endpoint: subscription.endpoint, hash: await endpointHash(subscription.endpoint) }, settings };
      } catch (error) {
        await subscription.unsubscribe().catch(() => false);
        throw error;
      }
    },
    onSuccess: ({ device, settings }) => {
      qc.setQueryData(pushKeys.device, device);
      qc.setQueryData(pushKeys.settings(device.hash), settings);
    },
  });
}

/** The API first, so a failure changes nothing; then the browser forgets the subscription. */
export function useDisablePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (device: ThisDevice) => {
      await api<void>("/push/subscriptions", { method: "DELETE", body: { endpoint: device.endpoint } });
      const subscription = await currentSubscription().catch(() => null);
      await subscription?.unsubscribe().catch(() => false);
    },
    onSuccess: () => {
      qc.setQueryData(pushKeys.device, null);
      return qc.invalidateQueries({ queryKey: pushKeys.all });
    },
  });
}

/** A test push to this browser. `gone`: the push service forgot it, so the API removed it; the browser forgets it too. */
export function useTestPush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (device: ThisDevice) => api<{ data: PushTestResult }>("/push/test", { method: "POST", body: { endpoint: device.endpoint } }).then((r) => r.data.result),
    onSuccess: async (result) => {
      if (result !== "gone") return;
      const subscription = await currentSubscription().catch(() => null);
      await subscription?.unsubscribe().catch(() => false);
      qc.setQueryData(pushKeys.device, null);
      await qc.invalidateQueries({ queryKey: pushKeys.all });
    },
  });
}
