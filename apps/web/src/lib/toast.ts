// Toasts without sonner in the entry chunk (docs/PERFORMANCE.md §1). The Toaster loads right after the
// first render (App.tsx); a toast raised before it has mounted waits here and is shown once it has.
import type { ExternalToast, toast as SonnerToast } from "sonner";

type Sonner = typeof SonnerToast;
type Message = Parameters<Sonner>[0];

let sonner: Sonner | null = null;
const waiting: ((t: Sonner) => void)[] = [];

function run(call: (t: Sonner) => void): void {
  if (sonner) call(sonner);
  else waiting.push(call);
}

/** Called by the mounted Toaster: from now on toasts go straight to sonner, starting with the queued ones. */
export function connectToaster(t: Sonner): void {
  sonner = t;
  for (const call of waiting.splice(0)) call(t);
}

export const toast = Object.assign(
  (message: Message, data?: ExternalToast): void => run((t) => void t(message, data)),
  {
    success: (message: Message, data?: ExternalToast): void => run((t) => void t.success(message, data)),
    error: (message: Message, data?: ExternalToast): void => run((t) => void t.error(message, data)),
  },
);
