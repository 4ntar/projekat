// Service-worker caching rules (docs/ARCHITECTURE.md §8.7, AC-PWA-03). vite.config.ts hands these to
// Workbox, which serialises them into the generated sw.js: keep them self-contained (no imports, no
// outer variables), or they break at runtime in the worker.
//
// Cached at runtime: only public, unauthenticated reference data (cities, one city, categories).
// Never cached: any other API response (sessions, reports, notifications, workspace…), /api/v1/auth/*,
// uploads under /media, and map tiles (OSM tile policy). The precache holds only the built app shell.

/** Workbox match callback for public reference data (stale-while-revalidate). */
export const isPublicReferenceRequest = ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }): boolean =>
  sameOrigin && /^\/api\/v1\/(?:cities(?:\/[a-z0-9-]+)?|categories)$/.test(url.pathname);

/** Hashed build assets (route chunks, images) not in the precached shell: immutable, so cache-first. */
export const isHashedAsset = ({ url, sameOrigin }: { url: URL; sameOrigin: boolean }): boolean =>
  sameOrigin && url.pathname.startsWith("/assets/");

/** Navigations that must reach the network, never the cached SPA shell. */
export const NAVIGATE_FALLBACK_DENYLIST: RegExp[] = [/^\/api\//, /^\/media\//];
