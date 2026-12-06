// Serves the built web app (apps/web/dist) from the API process when WEB_DIST_DIR is set (the Docker
// image), so the SPA, the API and the media share one origin without a separate web server
// (docs/ARCHITECTURE.md §6.2, ADR 024). Response compression is the platform's job (Render's load
// balancer compresses with Brotli or gzip; another host needs a compressing proxy in front).
import { existsSync } from "node:fs";
import path from "node:path";
import express, { Router } from "express";
import { webSecurityHeaders } from "@mojgrad/shared";

/** Hashed build output under /assets never changes under the same name. */
export const WEB_IMMUTABLE_CACHE = "public, max-age=31536000, immutable";
/** index.html, the service worker, the manifest and icons: revalidate every time (ETag). */
export const WEB_REVALIDATE_CACHE = "no-cache";

export interface WebAppOptions {
  distDir: string;
  /** APP_ORIGIN is https: adds HSTS and upgrade-insecure-requests. */
  https: boolean;
  /** Extra CSP image sources (the map tile origin). */
  imageSources: readonly (string | null)[];
  /** Path prefixes that belong to the API and media and never fall back to index.html. */
  reservedPrefixes: readonly string[];
}

export function createWebAppHandler(options: WebAppOptions): Router {
  const root = path.resolve(options.distDir);
  const indexFile = path.join(root, "index.html");
  if (!existsSync(indexFile)) throw new Error(`WEB_DIST_DIR has no index.html: ${root}`);
  const headers = Object.entries(webSecurityHeaders({ https: options.https, imageSources: options.imageSources }));
  const isReserved = (p: string) => options.reservedPrefixes.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));

  const router = Router();
  router.use((req, res, next) => {
    if (isReserved(req.path)) return next();
    for (const [name, value] of headers) res.setHeader(name, value);
    next();
  });
  router.use(
    express.static(root, {
      index: false,
      redirect: false,
      // Dot-files and dot-directories (e.g. .vite/manifest.json) are not served.
      dotfiles: "ignore",
      fallthrough: true,
      etag: true,
      lastModified: true,
      setHeaders: (res, filePath) => {
        const relative = path.relative(root, filePath).split(path.sep).join("/");
        res.setHeader("Cache-Control", relative.startsWith("assets/") ? WEB_IMMUTABLE_CACHE : WEB_REVALIDATE_CACHE);
      },
    }),
  );
  // Client-side routes get index.html. A missing file (a path with an extension, e.g. an old chunk)
  // is a plain 404, never HTML that a browser would try to run as a script.
  router.use((req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || isReserved(req.path)) return next();
    res.setHeader("Cache-Control", WEB_REVALIDATE_CACHE);
    if (path.posix.extname(req.path) !== "") {
      res.status(404).type("text/plain").send("Not found");
      return;
    }
    res.sendFile(indexFile, (err) => {
      // An aborted download needs no error response; anything else goes to the error handler.
      if (err && !res.headersSent) next(err);
    });
  });
  return router;
}
