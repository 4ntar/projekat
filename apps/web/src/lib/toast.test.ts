import { describe, expect, it, vi } from "vitest";
import type { connectToaster as Connect } from "./toast";

// The Toaster loads after the first render (docs/PERFORMANCE.md §1); a toast raised before that, such as
// the PWA update prompt or an early error, must still be shown.
describe("toast before the Toaster has loaded", () => {
  it("T-TOAST-01 holds toasts until the Toaster connects, in order, then passes new ones straight through", async () => {
    vi.resetModules();
    const { toast, connectToaster } = await import("./toast");
    const calls: string[] = [];
    const sonner = Object.assign((m: string) => void calls.push(`default:${m}`), {
      success: (m: string) => void calls.push(`success:${m}`),
      error: (m: string) => void calls.push(`error:${m}`),
    });

    toast.error("Glas nije sačuvan");
    toast("Dostupna je nova verzija", { id: "pwa" });
    expect(calls).toEqual([]);

    connectToaster(sonner as unknown as Parameters<typeof Connect>[0]);
    expect(calls).toEqual(["error:Glas nije sačuvan", "default:Dostupna je nova verzija"]);

    toast.success("Sačuvano");
    expect(calls.at(-1)).toBe("success:Sačuvano");
  });
});
