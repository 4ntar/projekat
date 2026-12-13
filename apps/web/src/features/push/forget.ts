// Signing out or deleting the account (Phase 14.6, ADR 028): this browser drops its push subscription, so
// the next person to sign in here starts without one. The API removes the session's subscriptions itself;
// this only tidies the browser, and never holds up signing out for long.
const FORGET_TIMEOUT_MS = 1500;

export async function forgetThisBrowserPush(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const work = (async () => {
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = await registration?.pushManager?.getSubscription();
    await subscription?.unsubscribe();
  })().catch(() => undefined);
  await Promise.race([work, new Promise<void>((resolve) => setTimeout(resolve, FORGET_TIMEOUT_MS))]);
}
