// This browser's side of Web Push (Phase 14.6, ADR 028): whether it can receive pushes, its subscription and
// the permission. Nothing here asks for permission or subscribes on its own: only the settings switch does.

export type PushSupport =
  /** Service worker, Push API and notifications, on a secure origin. */
  | "supported"
  /** iPhone or iPad in a Safari tab: Web Push works only for the app added to the Home Screen (iOS 16.4+). */
  | "ios-install"
  /** Push needs https (or localhost); a plain-http address such as a LAN IP in development has none of it. */
  | "insecure"
  | "unsupported";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (!window.isSecureContext) return "insecure";
  if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "supported";
  return isIos() && !isStandalone() ? "ios-install" : "unsupported";
}

export type PushPermission = NotificationPermission | "unsupported";

export function pushPermission(): PushPermission {
  return "Notification" in window ? Notification.permission : "unsupported";
}

/** The browser's own prompt. Call it first thing in a click handler: Safari asks only during a user gesture. */
export async function askPushPermission(): Promise<PushPermission> {
  if (!("Notification" in window)) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

/** The SHA-256 (hex) of the endpoint: how the API says whether this browser receives pushes (API_DESIGN §5.21). */
export async function endpointHash(endpoint: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sameBytes(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  const view = new Uint8Array(a);
  return view.every((byte, i) => byte === b[i]);
}

const READY_TIMEOUT_MS = 10_000;

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("service worker not ready")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/** The active service worker. Builds have the Workbox worker (which imports /push-sw.js); development has none, so the push handlers register alone. */
async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  if (import.meta.env.DEV) await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
  return within(navigator.serviceWorker.ready, READY_TIMEOUT_MS);
}

/** This browser's subscription, if it has one. Registers nothing. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration || !("pushManager" in registration)) return null;
  return registration.pushManager.getSubscription();
}

/** Subscribes this browser with the server's key. A subscription made with an older key is replaced. */
export async function subscribeThisBrowser(publicKey: string): Promise<PushSubscription> {
  const registration = await activeRegistration();
  const key = fromBase64Url(publicKey);
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    if (sameBytes(existing.options.applicationServerKey, key)) return existing;
    await existing.unsubscribe();
  }
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

/** What the API stores (POST /push/subscriptions). */
export function subscriptionBody(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    expirationTime: subscription.expirationTime ?? null,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
  };
}
