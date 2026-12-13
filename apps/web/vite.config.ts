import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { cn as cnTables } from "cn/vite";
import { defineConfig, loadEnv } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { DEFAULT_MAP_TILE_URL, tileImageSource, webSecurityHeaders } from "../../packages/shared/src/web-security.ts";
import { isHashedAsset, isPublicReferenceRequest, NAVIGATE_FALLBACK_DENYLIST } from "./src/pwa/cache-policy.ts";

// The e2e stack runs its own API (and database) on another port; dev uses :4000.
const apiTarget = process.env.MG_API_PROXY_TARGET ?? "http://localhost:4000";
const apiProxy = {
  // Same-origin in development too: the browser talks to the web origin only (docs/SECURITY.md §4).
  "/api": { target: apiTarget, changeOrigin: false },
  "/media": { target: apiTarget, changeOrigin: false },
};

// `vite preview` (what the e2e suite and Lighthouse run against) sends the production web headers, so
// every E2E test runs under the production CSP. The dev server does not: its HMR client needs inline code.
const envDir = fileURLToPath(new URL("../..", import.meta.url));
const tileUrl = loadEnv("production", envDir, "VITE_").VITE_MAP_TILE_URL || DEFAULT_MAP_TILE_URL;
const previewHeaders = webSecurityHeaders({ https: false, imageSources: [tileImageSource(tileUrl)] });

// Fonts are not preloaded: measured in docs/PERFORMANCE.md (LCP unchanged, Speed Index ~0.3 s worse,
// and Apple devices, which render SF Pro, would download ~150 kB of Inter they never use).

/**
 * Precache only the app shell: what index.html loads statically, plus the two Inter files Bosnian needs.
 * Route chunks are cached on first use instead (isHashedAsset), so a first visit on mobile data does
 * not download every page of the app and seven font subsets in the background.
 */
function shellOnly(entries: { url: string; revision: string | null; size: number }[]) {
  let manifest: Record<string, { file: string; css?: string[]; imports?: string[] }>;
  try {
    manifest = JSON.parse(readFileSync(fileURLToPath(new URL("./dist/.vite/manifest.json", import.meta.url)), "utf8"));
  } catch {
    return { manifest: entries, warnings: ["Vite manifest not found: precaching every asset."] };
  }
  const shell = new Set<string>();
  const visit = (key: string) => {
    const chunk = manifest[key];
    if (!chunk || shell.has(chunk.file)) return;
    shell.add(chunk.file);
    chunk.css?.forEach((file) => shell.add(file));
    chunk.imports?.forEach(visit);
  };
  visit("index.html");
  const seen = new Set<string>(); // manifest icons arrive twice (glob + includeManifestIcons)
  const keep = entries.filter(({ url }) => {
    if (seen.has(url)) return false;
    seen.add(url);
    return !url.startsWith("assets/") || shell.has(url) || /inter-latin(?:-ext)?-standard-normal-[\w-]+\.woff2$/.test(url);
  });
  return { manifest: keep, warnings: [] };
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // Class-merge tables fitted to our sources (src/lib/utils.ts); regenerated on start and on change.
    cnTables({ content: ["src/**/*.{ts,tsx}", "index.html"], out: "src/lib/cn-tables.ts", css: "src/styles/index.css" }),
    VitePWA({
      // Ask before activating a new version (a reload could interrupt a half-written report).
      registerType: "prompt",
      // Registered from src/pwa/PwaUpdater.tsx: no inline script, so the CSP keeps script-src 'self'.
      injectRegister: false,
      // The precache glob already holds the icons; the plugin's own list would add them a second time.
      includeManifestIcons: false,
      manifest: {
        id: "/",
        name: "MojGrad.ba",
        short_name: "MojGrad",
        description: "Prijavi probleme u svom gradu, podrži promjene i prati kako se rješavaju.",
        lang: "bs",
        dir: "ltr",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#f3f4f9",
        theme_color: "#f3f4f9",
        categories: ["government", "utilities"],
        icons: [
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "/maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // App shell and hashed build assets only. No source maps, no test tiles, nothing from /api or /media.
        globPatterns: ["**/*.{js,css,html,svg,png,webp,woff2}"],
        globIgnores: ["**/test-tiles/**", "**/*.map"],
        manifestTransforms: [shellOnly],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: NAVIGATE_FALLBACK_DENYLIST,
        cleanupOutdatedCaches: true,
        // The push handlers (Phase 14.6, ADR 028): a plain script in public/, registered alone in development.
        importScripts: ["/push-sw.js"],
        // The first install controls the open tab at once, so runtime caching starts on the first visit.
        // Updates still wait for the person's "Osvježi" (registerType: "prompt").
        clientsClaim: true,
        runtimeCaching: [
          {
            urlPattern: isHashedAsset,
            handler: "CacheFirst",
            options: {
              cacheName: "mg-assets",
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 24 * 3600 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: isPublicReferenceRequest,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "mg-public-reference",
              expiration: { maxEntries: 40, maxAgeSeconds: 7 * 24 * 3600 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  envDir,
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: Number(process.env.MG_WEB_PORT ?? 5173), strictPort: true, proxy: apiProxy },
  preview: { port: Number(process.env.MG_PREVIEW_PORT ?? 4173), strictPort: true, proxy: apiProxy, headers: previewHeaders },
  build: {
    target: "es2022",
    sourcemap: true,
    // No inline polyfill script, so the CSP can stay script-src 'self'.
    modulePreload: { polyfill: false },
    // Lets scripts/bundle-report.mjs measure route chunks against the budgets (ARCHITECTURE §8.8).
    manifest: true,
  },
});
