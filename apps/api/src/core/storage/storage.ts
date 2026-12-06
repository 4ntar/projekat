// Media storage behind one interface (docs/ARCHITECTURE.md §7.3). Keys are random paths such as
// "reports/2026/11/<uuid>/800.webp"; user file names are never used. The local driver serves
// development and tests; the database driver keeps the bytes in Postgres for hosts without a
// persistent disk, such as Render's free plan (ADR 024). Both serve media on this origin.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import express, { type RequestHandler, type Response } from "express";
import type { AppConfig } from "../../config/env.ts";
import type { DbClient } from "../db/database.ts";
import { sendProblem } from "../http/problem.ts";

export interface MediaStorage {
  readonly driver: AppConfig["STORAGE_DRIVER"];
  /** Writes one object (overwrites). */
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  /** Removes every object under `prefix` (one image's variants). Missing objects are ignored. */
  deletePrefix(prefix: string): Promise<void>;
  /** Serves stored objects at MEDIA_PUBLIC_PATH. */
  staticHandler(): RequestHandler;
}

const KEY_PATTERN = /^[a-z0-9][a-z0-9/_.-]*$/;
/** Only variant files are ever served (no listings, no other types): "<key>/<width>.webp". */
const VARIANT_ROUTE = /^\/[a-z0-9][a-z0-9/_-]*\/(?:\d{2,4})\.webp$/;

/** Keys come from the server only, but are still checked so a bug can never escape the root. */
function assertSafeKey(key: string): void {
  if (!KEY_PATTERN.test(key) || key.includes("..") || key.includes("//")) {
    throw new Error(`unsafe storage key: ${key}`);
  }
}

export const IMMUTABLE_CACHE = "public, max-age=31536000, immutable";

function setMediaHeaders(res: Response): void {
  res.setHeader("Cache-Control", IMMUTABLE_CACHE);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Disposition", "inline");
  // Media are displayed by the SPA on the same origin; nothing else needs them.
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
}

const notFound: RequestHandler = (_req, res) => {
  sendProblem(res, { status: 404, code: "NOT_FOUND", detail: "Datoteka ne postoji." });
};

export function createLocalDiskStorage(rootDir: string): MediaStorage {
  const root = path.resolve(rootDir);
  const resolve = (key: string) => {
    assertSafeKey(key);
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw new Error(`storage key escapes the root: ${key}`);
    return full;
  };

  return {
    driver: "local",
    async put(key, body) {
      const full = resolve(key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, body);
    },
    async deletePrefix(prefix) {
      await rm(resolve(prefix.replace(/\/+$/, "")), { recursive: true, force: true });
    },
    staticHandler() {
      const serve = express.static(root, {
        dotfiles: "deny",
        index: false,
        redirect: false,
        fallthrough: true,
        etag: true,
        lastModified: false,
        setHeaders: setMediaHeaders,
      });
      const router = express.Router();
      router.get(VARIANT_ROUTE, serve, notFound);
      router.use(notFound);
      return router;
    },
  };
}

/**
 * Bytes in the media_objects table. Fine at demo scale (a photo's three WebP variants are a few
 * hundred kB) and included in every database backup; object storage is the upgrade path.
 */
export function createDatabaseStorage(db: DbClient): MediaStorage {
  return {
    driver: "database",
    async put(key, body, contentType) {
      assertSafeKey(key);
      const bytes = new Uint8Array(body);
      await db.mediaObject.upsert({ where: { key }, create: { key, contentType, body: bytes }, update: { contentType, body: bytes } });
    },
    async deletePrefix(prefix) {
      const base = prefix.replace(/\/+$/, "");
      assertSafeKey(base);
      // starts_with, not LIKE: "_" in a key would be a LIKE wildcard.
      await db.$executeRaw`DELETE FROM media_objects WHERE key = ${base} OR starts_with(key, ${`${base}/`})`;
    },
    staticHandler() {
      const router = express.Router();
      router.get(VARIANT_ROUTE, async (req, res, next) => {
        try {
          const row = await db.mediaObject.findUnique({ where: { key: req.path.slice(1) }, select: { contentType: true, body: true } });
          if (!row) {
            notFound(req, res, next);
            return;
          }
          setMediaHeaders(res);
          // res.send adds an ETag and answers conditional requests with 304.
          res.type(row.contentType).send(Buffer.from(row.body.buffer, row.body.byteOffset, row.body.byteLength));
        } catch (err) {
          next(err);
        }
      });
      router.use(notFound);
      return router;
    },
  };
}

export function createStorage(config: Pick<AppConfig, "STORAGE_DRIVER" | "STORAGE_LOCAL_DIR">, db: DbClient): MediaStorage {
  return config.STORAGE_DRIVER === "database" ? createDatabaseStorage(db) : createLocalDiskStorage(config.STORAGE_LOCAL_DIR);
}
