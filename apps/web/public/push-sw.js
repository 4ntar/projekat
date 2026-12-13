// Web Push in the service worker (Phase 14.6, ADR 028). In builds, the Workbox worker loads this file with
// importScripts (apps/web/vite.config.ts); in development, which has no Workbox worker, the settings page
// registers this file on its own (src/features/push/push-device.ts). It shows what the API pushed
// ({ title, body, path, tag }, apps/api/src/modules/push/push-messages.ts) and opens the path on a click.
"use strict";

const APP_NAME = "MojGrad.ba";
const FALLBACK = { title: APP_NAME, body: "Imaš novu obavijest u aplikaciji.", path: "/aktivnosti", tag: "" };

/** Only a path on this site: anything else opens the home page. */
function sitePath(value) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/";
  try {
    const url = new URL(value, self.location.origin);
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}

function readMessage(data) {
  if (!data) return FALLBACK;
  let message;
  try {
    message = data.json();
  } catch {
    return FALLBACK;
  }
  if (!message || typeof message !== "object") return FALLBACK;
  return {
    title: typeof message.title === "string" && message.title.trim() ? message.title.slice(0, 120) : APP_NAME,
    body: typeof message.body === "string" ? message.body.slice(0, 300) : "",
    path: sitePath(message.path),
    tag: typeof message.tag === "string" ? message.tag.slice(0, 64) : "",
  };
}

self.addEventListener("push", (event) => {
  const message = readMessage(event.data);
  // Every push shows a notification: the subscription promised the browser so (userVisibleOnly).
  const options = { body: message.body, icon: "/pwa-192x192.png", lang: "bs", data: { path: message.path } };
  // A newer message about the same report or task replaces the older one, and still alerts.
  if (message.tag) Object.assign(options, { tag: message.tag, renotify: true });
  event.waitUntil(self.registration.showNotification(message.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(sitePath(event.notification.data && event.notification.data.path), self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        // An open window of the app moves to the page. navigate() needs a window this worker controls.
        const moved = await open.navigate(target).catch(() => null);
        if (moved) {
          await moved.focus().catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
