import { describe, expect, it } from "vitest";
import { isHashedAsset, isPublicReferenceRequest, NAVIGATE_FALLBACK_DENYLIST } from "./cache-policy";

const ORIGIN = "https://mojgrad.ba";
const match = (href: string) => {
  const url = new URL(href, ORIGIN);
  return isPublicReferenceRequest({ url, sameOrigin: url.origin === ORIGIN });
};

describe("service worker cache policy (AC-PWA-03)", () => {
  it("caches only public reference data", () => {
    expect(["/api/v1/cities", "/api/v1/cities/sarajevo", "/api/v1/categories"].map(match)).toEqual([true, true, true]);
  });

  it("never caches authenticated or personal API responses, auth, uploads or map tiles", () => {
    const never = [
      "/api/v1/auth/session",
      "/api/v1/auth/login",
      "/api/v1/users/me",
      "/api/v1/notifications/unread-count",
      "/api/v1/reports?city=sarajevo",
      "/api/v1/reports/map?bbox=1,2,3,4",
      "/api/v1/workspace/overview",
      "/api/v1/cities/sarajevo/analytics",
      "/api/v1/news?city=sarajevo",
      "/media/reports/abc-800.webp",
      "https://tile.openstreetmap.org/13/4500/2950.png",
      "https://evil.example/api/v1/cities",
    ];
    expect(never.filter(match)).toEqual([]);
  });

  it("caches hashed build assets on first use, and nothing else under that rule", () => {
    const asset = (href: string) => {
      const url = new URL(href, ORIGIN);
      return isHashedAsset({ url, sameOrigin: url.origin === ORIGIN });
    };
    expect(asset("/assets/MapPage-BxWc21Tr.js")).toBe(true);
    expect(["/api/v1/assets", "/media/assets/x.webp", "https://tile.openstreetmap.org/assets/1.png"].filter(asset)).toEqual([]);
  });

  it("keeps API and media navigations off the cached app shell", () => {
    const denied = (path: string) => NAVIGATE_FALLBACK_DENYLIST.some((re) => re.test(path));
    expect(denied("/api/v1/reports/123")).toBe(true);
    expect(denied("/media/reports/a.webp")).toBe(true);
    expect(denied("/sarajevo/oglasna-ploca")).toBe(false);
  });
});
