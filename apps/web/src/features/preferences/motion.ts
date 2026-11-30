// Per-device "reduce motion" preference on top of the OS setting (WCAG 2.2.2, 2.3.3).
// Stored locally; applied as html[data-motion="reduced"], which CSS treats like
// prefers-reduced-motion, and passed to Motion's MotionConfig.
import { useSyncExternalStore } from "react";
import { useMediaQuery } from "@/hooks/use-media-query";

const KEY = "mg.motion";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "reduced";
  } catch {
    return false;
  }
}

export function applyMotionPreference(reduced = read()): void {
  if (reduced) document.documentElement.dataset.motion = "reduced";
  else delete document.documentElement.dataset.motion;
}

export function setReducedMotion(reduced: boolean): void {
  try {
    if (reduced) localStorage.setItem(KEY, "reduced");
    else localStorage.removeItem(KEY);
  } catch {
    // storage blocked: the preference lasts for this page view only
  }
  applyMotionPreference(reduced);
  for (const l of listeners) l();
}

export function useReducedMotionPreference(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => document.documentElement.dataset.motion === "reduced",
    () => false,
  );
}

/** True when either the OS or the in-app preference asks for less motion. */
export function prefersLessMotion(): boolean {
  return document.documentElement.dataset.motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Hook form of the combined OS + in-app preference. */
export function useLessMotion(): boolean {
  const os = useMediaQuery("(prefers-reduced-motion: reduce)");
  const app = useReducedMotionPreference();
  return os || app;
}
