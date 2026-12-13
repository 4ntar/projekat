// What the settings page says about pushes on this browser (Phase 14.6, docs/TESTING.md §4.3k). The e2e spec
// runs in desktop Chrome, so the iPhone and plain-http cases are pinned here.
import { afterEach, describe, expect, it, vi } from "vitest";
import { endpointHash, pushSupport } from "./push-device";

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const DESKTOP_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function browser({ secure = true, ua = DESKTOP_CHROME, push = true, standalone = false }) {
  vi.stubGlobal("isSecureContext", secure);
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ua);
  if (push) {
    Object.defineProperty(navigator, "serviceWorker", { value: {}, configurable: true });
    vi.stubGlobal("PushManager", function PushManager() {});
    vi.stubGlobal("Notification", { permission: "default" });
  }
  vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: standalone && query.includes("standalone") }) as MediaQueryList);
}

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "serviceWorker");
});

describe("push support on this browser (T-PUSH-WEB-01)", () => {
  it("is supported with a service worker, the Push API and notifications on a secure origin", () => {
    browser({});
    expect(pushSupport()).toBe("supported");
  });

  it("explains Home Screen installation in a Safari tab on iPhone, where there is no Push API", () => {
    browser({ ua: IPHONE_SAFARI, push: false });
    expect(pushSupport()).toBe("ios-install");
    // Opened from the Home Screen on an iOS without Web Push (before 16.4): nothing to explain, it cannot work.
    browser({ ua: IPHONE_SAFARI, push: false, standalone: true });
    expect(pushSupport()).toBe("unsupported");
  });

  it("says push needs https on a plain-http address, such as a LAN IP in development", () => {
    browser({ secure: false });
    expect(pushSupport()).toBe("insecure");
  });

  it("hashes the endpoint as the API does (SHA-256, lowercase hex)", async () => {
    // FIPS 180-2 test vector for "abc".
    expect(await endpointHash("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
