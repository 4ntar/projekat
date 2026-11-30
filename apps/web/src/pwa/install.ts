// Install prompt (Chromium's `beforeinstallprompt`). The event fires once, often before React renders the
// page that offers installation, so it is captured here at startup (imported from main.tsx) and read later.
import { useSyncExternalStore } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // we offer installation ourselves, where it makes sense
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const isStandalone = () =>
  installed || window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
// iPhone/iPad Safari has no install prompt; it installs through Share → "Add to Home Screen".
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export type InstallState = "installed" | "available" | "ios" | "unsupported";

const snapshot = (): InstallState => (isStandalone() ? "installed" : deferred ? "available" : isIos() ? "ios" : "unsupported");

export function useInstallState(): InstallState {
  return useSyncExternalStore(subscribe, snapshot, () => "unsupported");
}

/** Shows the browser's own install dialog. Resolves to the person's choice. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferred;
  if (!event) return "unavailable";
  deferred = null; // the event can be used only once
  emit();
  await event.prompt();
  const { outcome } = await event.userChoice;
  return outcome;
}
