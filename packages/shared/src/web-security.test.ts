import { describe, expect, it } from "vitest";
import { DEFAULT_MAP_TILE_URL, tileImageSource, webSecurityHeaders } from "./web-security";

describe("web security headers (docs/SECURITY.md §9)", () => {
  it("T-DEPLOY-01 allows map tiles only from the configured provider's origin", () => {
    expect(tileImageSource(DEFAULT_MAP_TILE_URL)).toBe("https://tile.openstreetmap.org");
    expect(tileImageSource("https://{s}.basemaps.example.org/light/{z}/{x}/{y}{r}.png?key=abc")).toBe("https://*.basemaps.example.org");
    expect(tileImageSource("http://localhost:8080/tiles/{z}/{x}/{y}.png")).toBe("http://localhost:8080");
    // The e2e blank tile is same-origin: 'self' already covers it.
    expect(tileImageSource("/test-tiles/blank.png?z={z}&x={x}&y={y}")).toBeNull();
    expect(() => tileImageSource("https://tiles-{s}.example.org/{z}/{x}/{y}.png")).toThrow(/Unsupported map tile host/);
  });

  it("T-DEPLOY-01 forbids inline scripts, eval, framing and third-party connections", () => {
    const csp = webSecurityHeaders({ https: true, imageSources: ["https://tile.openstreetmap.org"] })["Content-Security-Policy"]!;
    const directives = Object.fromEntries(csp.split("; ").map((d) => [d.split(" ")[0], d]));
    expect(directives["script-src"]).toBe("script-src 'self'");
    expect(directives["connect-src"]).toBe("connect-src 'self'");
    expect(directives["frame-ancestors"]).toBe("frame-ancestors 'none'");
    expect(directives["object-src"]).toBe("object-src 'none'");
    expect(directives["img-src"]).toBe("img-src 'self' data: blob: https://tile.openstreetmap.org");
    expect(directives["upgrade-insecure-requests"]).toBe("upgrade-insecure-requests");
  });

  it("T-DEPLOY-01 adds HSTS and upgrade-insecure-requests only over https", () => {
    const http = webSecurityHeaders({ https: false, imageSources: [null] });
    expect(http["Strict-Transport-Security"]).toBeUndefined();
    expect(http["Content-Security-Policy"]).not.toContain("upgrade-insecure-requests");
    expect(http["Content-Security-Policy"]).toContain("img-src 'self' data: blob:;");
    expect(webSecurityHeaders({ https: true })["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
  });
});
