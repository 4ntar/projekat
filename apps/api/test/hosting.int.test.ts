// Production hosting (Phase 13, ADR 024): the API serving the built web app on the same origin with
// the web security headers, and media kept in Postgres for hosts without a persistent disk.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { uploadedImageSchema } from "@mojgrad/shared";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabaseStorage } from "../src/core/storage/storage.ts";
import { purgeExpiredPendingUploads } from "../src/modules/media/media.service.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createUser, type TestUser } from "./helpers/fixtures.ts";
import { expectProblem, nextIp, signIn } from "./helpers/http.ts";
import { makeJpeg, makePng, tempStorageDir, uploadImage } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const dist = tempStorageDir();
writeFileSync(path.join(dist.dir, "index.html"), '<!doctype html><html lang="bs"><body><div id="root"></div><script type="module" src="/assets/index-abc123.js"></script></body></html>');
mkdirSync(path.join(dist.dir, "assets"));
writeFileSync(path.join(dist.dir, "assets", "index-abc123.js"), 'console.log("MojGrad.ba");');
writeFileSync(path.join(dist.dir, "sw.js"), "self.addEventListener('install', () => {});");
writeFileSync(path.join(dist.dir, "manifest.webmanifest"), '{"name":"MojGrad.ba"}');
mkdirSync(path.join(dist.dir, ".vite"));
writeFileSync(path.join(dist.dir, ".vite", "manifest.json"), "{}");

// A database-backed app on an https origin that also serves the web build.
const t = createTestApp({
  TRUST_PROXY: "1",
  STORAGE_DRIVER: "database",
  WEB_DIST_DIR: dist.dir,
  APP_ORIGIN: "https://mojgrad.example.org",
  VITE_MAP_TILE_URL: "https://{s}.tiles.example.org/{z}/{x}/{y}.png",
});
const storage = createDatabaseStorage(t.db);
/** Like helpers/http.ts browser(), but on this app's https origin (the origin guard compares Origin with APP_ORIGIN). */
const httpsBrowser = () => request.agent(t.app).set("Origin", t.config.APP_ORIGIN).set("X-Forwarded-For", nextIp());

let citizen: TestUser;
beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  citizen = await createUser(t.db);
});
afterAll(async () => {
  await t.close();
  dist.cleanup();
});

describe("the web app served by the API (docs/SECURITY.md §9)", () => {
  it("T-DEPLOY-02 serves index.html for client-side routes with the web security headers, revalidated every time", async () => {
    for (const p of ["/", "/sarajevo/mapa", "/prijave/MG-1042"]) {
      const res = await request(t.app).get(p);
      expect(res.status, p).toBe(200);
      expect(res.headers["content-type"], p).toMatch(/^text\/html/);
      expect(res.text).toContain('<div id="root">');
      expect(res.headers["cache-control"], p).toBe("no-cache");
      const csp = res.headers["content-security-policy"] as string;
      expect(csp).toContain("script-src 'self'");
      expect(csp).toContain("img-src 'self' data: blob: https://*.tiles.example.org");
      expect(csp).toContain("upgrade-insecure-requests");
      expect(res.headers["strict-transport-security"]).toBe("max-age=31536000; includeSubDomains");
      expect(res.headers["permissions-policy"]).toContain("geolocation=(self)");
      expect(res.headers["cross-origin-opener-policy"]).toBe("same-origin");
      expect(res.headers["x-frame-options"]).toBe("DENY");
    }
    const head = await request(t.app).head("/");
    expect(head.status).toBe(200);
    expect(head.text ?? "").toBe("");
  });

  it("T-DEPLOY-02 caches hashed assets for a year and the service worker not at all", async () => {
    const asset = await request(t.app).get("/assets/index-abc123.js");
    expect(asset.status).toBe(200);
    expect(asset.headers["content-type"]).toMatch(/javascript/);
    expect(asset.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(asset.headers["content-security-policy"]).toContain("default-src 'self'");

    const sw = await request(t.app).get("/sw.js");
    expect(sw.status).toBe(200);
    expect(sw.headers["cache-control"]).toBe("no-cache");
    const manifest = await request(t.app).get("/manifest.webmanifest");
    expect(manifest.status).toBe(200);
    expect(manifest.headers["content-type"]).toMatch(/^application\/manifest\+json/);
  });

  it("T-DEPLOY-02 answers a missing file with a plain 404, never with index.html", async () => {
    for (const p of ["/assets/index-old999.js", "/favicon.ico", "/.vite/manifest.json"]) {
      const res = await request(t.app).get(p);
      expect(res.status, p).toBe(404);
      expect(res.headers["content-type"], p).toMatch(/^text\/plain/);
      expect(res.text, p).not.toContain("<div id=\"root\">");
    }
    expect((await request(t.app).post("/").send({})).status).toBe(404);
  });

  it("T-DEPLOY-02 keeps API and media responses on the API headers", async () => {
    const health = await request(t.app).get("/api/health");
    expect(health.status).toBe(200);
    expect(health.headers["content-security-policy"]).toBe("default-src 'none';frame-ancestors 'none'");

    const unknown = await request(t.app).get("/api/v1/does-not-exist");
    expectProblem(unknown, 404, "NOT_FOUND");
    expect(unknown.headers["content-security-policy"]).toBe("default-src 'none';frame-ancestors 'none'");

    const media = await request(t.app).get("/media/reports/2026/12/missing/400.webp");
    expectProblem(media, 404, "NOT_FOUND");
  });
});

describe("media stored in Postgres (STORAGE_DRIVER=database)", () => {
  it("T-STORE-01 stores uploaded variants as rows and serves them as immutable same-origin files", async () => {
    const agent = httpsBrowser();
    const { csrfToken } = await signIn(agent, citizen);
    const res = await uploadImage(agent, csrfToken, await makePng(2400, 1600), { filename: "slika.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    const image = uploadedImageSchema.parse(res.body.data);
    const key = image.urls["400"]!.replace(/^\/media\//, "").replace(/\/400\.webp$/, "");
    expect(await t.db.mediaObject.count({ where: { key: { startsWith: `${key}/` } } })).toBe(3);

    const media = await request(t.app).get(image.urls["1600"]!);
    expect(media.status).toBe(200);
    expect(media.headers["content-type"]).toBe("image/webp");
    expect(media.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(media.headers["x-content-type-options"]).toBe("nosniff");
    expect(media.headers["cross-origin-resource-policy"]).toBe("same-origin");
    expect((await sharp(media.body as Buffer).metadata()).width).toBe(1600);

    const again = await request(t.app).get(image.urls["1600"]!).set("If-None-Match", media.headers.etag as string);
    expect(again.status).toBe(304);
    // Only variant files exist under /media.
    expectProblem(await request(t.app).get(`/media/${key}/400.png`), 404, "NOT_FOUND");
  });

  it("T-STORE-02 deletes an image's variants by prefix and purges expired uploads from the table", async () => {
    const agent = httpsBrowser();
    const { csrfToken } = await signIn(agent, citizen);
    t.clock.set("2026-11-28T08:00:00.000Z");
    const expired = uploadedImageSchema.parse((await uploadImage(agent, csrfToken, await makeJpeg({ width: 700, height: 500 }))).body.data);
    t.clock.set("2026-11-29T12:00:00.000Z");
    const prefix = expired.urls["400"]!.replace(/^\/media\//, "").replace(/\/400\.webp$/, "");
    expect(await t.db.mediaObject.count({ where: { key: { startsWith: `${prefix}/` } } })).toBe(2);

    const result = await purgeExpiredPendingUploads({ db: t.db, storage, logger: t.logger }, new Date("2026-11-29T12:00:00.000Z"));
    expect(result).toEqual({ deleted: 1, fileErrors: 0 });
    expect(await t.db.mediaObject.count({ where: { key: { startsWith: `${prefix}/` } } })).toBe(0);
    expectProblem(await request(t.app).get(expired.urls["400"]!), 404, "NOT_FOUND");
  });

  it("T-STORE-02 refuses unsafe keys and treats '_' in a prefix literally", async () => {
    await expect(storage.put("../escape/400.webp", Buffer.from("x"), "image/webp")).rejects.toThrow(/unsafe storage key/);
    await expect(storage.put("a//b/400.webp", Buffer.from("x"), "image/webp")).rejects.toThrow(/unsafe storage key/);
    await storage.put("tests/a_b/400.webp", Buffer.from("one"), "image/webp");
    await storage.put("tests/axb/400.webp", Buffer.from("two"), "image/webp");
    await storage.deletePrefix("tests/a_b/");
    expect((await t.db.mediaObject.findMany({ where: { key: { startsWith: "tests/" } }, select: { key: true } })).map((r) => r.key)).toEqual(["tests/axb/400.webp"]);
  });
});
