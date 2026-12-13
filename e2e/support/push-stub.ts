// A stand-in for the page's PushManager (Phase 14.6, docs/TESTING.md §6.2): a real subscription would reach a
// browser vendor's push service, which no automated test may contact. The stub hands out an endpoint on the local
// fake push service (e2e/support/fake-push.mjs) with keys the test holds, so the test can decrypt what the API sent.
// Pass it to page.addInitScript: it runs in the page, so it must not use anything from this module's scope.

export interface StubConfig {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Runs in the page before the app: PushManager answers from localStorage instead of a real push service. */
export function stubPushManager({ endpoint, p256dh, auth }: StubConfig) {
  const STORE = "mg.e2e.push";
  const fromBase64Url = (value: string) =>
    Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=")), (c) => c.charCodeAt(0));
  const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const subscription = (serverKey: string) => ({
    endpoint,
    expirationTime: null,
    options: { userVisibleOnly: true, applicationServerKey: fromBase64Url(serverKey).buffer },
    getKey: (name: string) => fromBase64Url(name === "p256dh" ? p256dh : auth).buffer,
    toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh, auth } }),
    unsubscribe: async () => {
      localStorage.removeItem(STORE);
      return true;
    },
  });
  PushManager.prototype.subscribe = async function (options?: PushSubscriptionOptionsInit) {
    const key = options?.applicationServerKey;
    if (!key || typeof key === "string") throw new Error("expected the server key as bytes");
    const bytes = key instanceof ArrayBuffer ? new Uint8Array(key) : new Uint8Array(key.buffer, key.byteOffset, key.byteLength);
    localStorage.setItem(STORE, toBase64Url(bytes));
    return subscription(toBase64Url(bytes)) as unknown as PushSubscription;
  };
  PushManager.prototype.getSubscription = async function () {
    const serverKey = localStorage.getItem(STORE);
    return (serverKey ? subscription(serverKey) : null) as unknown as PushSubscription | null;
  };
}
