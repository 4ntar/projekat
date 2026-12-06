// Security headers for the web app (index.html, the service worker and the static build), shared by
// the API's production web handler and the Vite preview the e2e suite runs against, so every E2E test
// runs under the production Content Security Policy (docs/SECURITY.md §9).
// No imports on purpose: apps/web/vite.config.ts loads this file directly.

/** Development and demo tiles (docs/ARCHITECTURE.md §11.1). Another provider is a build-time setting. */
export const DEFAULT_MAP_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/**
 * The CSP source that allows map tiles from `tileUrl`: its scheme and host, with a `{s}` subdomain
 * placeholder widened to a wildcard (`https://{s}.tile.example.org/{z}/…` → `https://*.tile.example.org`).
 * Same-origin tiles (a path such as the e2e blank tile) need no extra source and give null.
 */
export function tileImageSource(tileUrl: string): string | null {
  const match = /^(https?):\/\/([^/?#]+)/i.exec(tileUrl.trim());
  if (!match) return null;
  const host = match[2]!.replace(/\{s\}/gi, "*").toLowerCase();
  if (!/^(?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*(?::\d{1,5})?$/.test(host)) {
    throw new Error(`Unsupported map tile host "${host}": use a plain host, optionally starting with {s}.`);
  }
  return `${match[1]!.toLowerCase()}://${host}`;
}

export interface WebSecurityHeaderOptions {
  /** The app is served over https: adds HSTS and upgrade-insecure-requests (both break plain-http previews). */
  https: boolean;
  /** Extra image sources, e.g. the map tile origin from tileImageSource(). */
  imageSources?: readonly (string | null)[];
}

export function webSecurityHeaders(options: WebSecurityHeaderOptions): Record<string, string> {
  const imageSources = ["'self'", "data:", "blob:", ...(options.imageSources ?? []).filter((s): s is string => !!s)];
  const csp = [
    "default-src 'self'",
    // No inline scripts: Vite's modulepreload polyfill is off and the service worker registers from a module.
    "script-src 'self'",
    // Runtime-injected styles (toasts, motion, Leaflet). Nonces are a later hardening.
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imageSources.join(" ")}`,
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(options.https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  return {
    "Content-Security-Policy": csp,
    "Permissions-Policy": "geolocation=(self), camera=(self), microphone=(), payment=(), usb=(), browsing-topics=()",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    ...(options.https ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" } : {}),
  };
}
