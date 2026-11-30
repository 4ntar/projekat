// Photo uploads and media delivery (docs/API_DESIGN.md §5.9, §8; docs/SECURITY.md §7; TESTING.md §4.7).
// Images are generated with sharp at runtime; storage is a temporary directory per test file.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { LIMITS, PENDING_UPLOAD_TTL_HOURS, uploadedImageSchema } from "@mojgrad/shared";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createLocalDiskStorage } from "../src/core/storage/storage.ts";
import { HOUR_MS } from "../src/core/time/clock.ts";
import { purgeExpiredPendingUploads } from "../src/modules/media/media.service.ts";
import { truncateAllTables } from "./helpers/db-reset.ts";
import { createCategory, createCity, createInstitution, createMembership, createUser, type TestUser } from "./helpers/fixtures.ts";
import { API, browser, expectProblem, signIn } from "./helpers/http.ts";
import { exifHasGps, insertReport, makeJpeg, makePixelBombPng, makePng, tempStorageDir, uploadImage } from "./helpers/report-fixtures.ts";
import { createTestApp } from "./helpers/test-app.ts";

const START = "2026-11-29T12:00:00.000Z";
const tmp = tempStorageDir();
const storage = createLocalDiskStorage(tmp.dir);
const t = createTestApp({ TRUST_PROXY: "1" }, { storage });

let citizen: TestUser;
let staff: TestUser;
let city: { id: string };
let category: { id: string };

beforeAll(async () => {
  await truncateAllTables(process.env.MIGRATOR_DATABASE_URL!);
  citizen = await createUser(t.db);
  staff = await createUser(t.db);
  const admin = await createUser(t.db, { role: "SUPER_ADMIN" });
  city = await createCity(t.db);
  category = await createCategory(t.db);
  const institution = await createInstitution(t.db, { cityId: city.id });
  await createMembership(t.db, { userId: staff.id, institutionId: institution.id, grantedById: admin.id });
});
beforeEach(() => t.clock.set(START));
afterAll(async () => {
  await t.close();
  tmp.cleanup();
});

async function signedIn(user: TestUser) {
  const agent = browser(t.app);
  const { csrfToken } = await signIn(agent, user);
  return { agent, csrfToken };
}

/** Absolute path of a stored variant from its public URL (`/media/<key>/<w>.webp`). */
const fileOf = (url: string) => path.join(tmp.dir, url.replace(`${t.config.MEDIA_PUBLIC_PATH}/`, ""));

describe("POST /uploads/images", () => {
  it("T-UPLOAD-01 stores WebP variants without EXIF/GPS, applies the orientation and never upscales", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    // 1200 × 800 landscape with EXIF orientation 6 → displayed as an 800 × 1200 portrait.
    const original = await makeJpeg({ width: 1200, height: 800, gps: true, orientation: 6 });
    const before = await sharp(original).metadata();
    expect(before.orientation).toBe(6);
    expect(exifHasGps(before.exif)).toBe(true);

    const res = await uploadImage(agent, csrfToken, original);
    expect(res.status).toBe(201);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    const image = uploadedImageSchema.parse(res.body.data);
    expect(image.kind).toBe("EVIDENCE");
    expect(Object.keys(image.urls).sort()).toEqual(["400", "800"]); // 800 px wide: no 1600 variant (no upscaling)
    expect({ width: image.width, height: image.height }).toEqual({ width: 800, height: 1200 });
    expect(image.placeholder).toMatch(/^data:image\/webp;base64,/);
    expect(image.placeholder.length).toBeLessThanOrEqual(600);
    expect(image.expiresAt).toBe(new Date(Date.parse(START) + PENDING_UPLOAD_TTL_HOURS * HOUR_MS).toISOString());

    // Random, unguessable key; the original file name is not used anywhere.
    expect(image.urls["400"]).toMatch(/^\/media\/reports\/2026\/11\/[0-9a-f-]{36}\/400\.webp$/);
    for (const [slot, url] of Object.entries(image.urls)) {
      const meta = await sharp(readFileSync(fileOf(url!))).metadata();
      expect(meta.format).toBe("webp");
      expect(meta.width).toBe(Number(slot) === 400 ? 400 : 800);
      expect(meta.height).toBeGreaterThan(meta.width); // rotated to portrait
      expect(meta.exif).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
    }

    const row = await t.db.reportImage.findUniqueOrThrow({ where: { id: image.imageId } });
    expect(row).toMatchObject({ uploaderId: citizen.id, state: "PENDING", reportId: null, kind: "EVIDENCE", widths: [400, 800], width: 800, height: 1200 });
    expect(row.expiresAt?.toISOString()).toBe(image.expiresAt);
    expect(row.storageKey).not.toContain("fotografija");
  });

  it("writes all three variants for a large photo and serves them as immutable files", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const res = await uploadImage(agent, csrfToken, await makePng(2400, 1600), { filename: "slika.png", contentType: "image/png" });
    expect(res.status).toBe(201);
    const image = uploadedImageSchema.parse(res.body.data);
    expect(Object.keys(image.urls).sort()).toEqual(["1600", "400", "800"]);
    expect({ width: image.width, height: image.height }).toEqual({ width: 1600, height: 1067 });

    const media = await request(t.app).get(image.urls["1600"]!);
    expect(media.status).toBe(200);
    expect(media.headers["content-type"]).toBe("image/webp");
    expect(media.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(media.headers["x-content-type-options"]).toBe("nosniff");
    expect((await sharp(media.body as Buffer).metadata()).width).toBe(1600);
  });

  it("accepts AVIF", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const avif = await sharp({ create: { width: 500, height: 400, channels: 3, background: "#3a7" } }).avif().toBuffer();
    const res = await uploadImage(agent, csrfToken, avif, { filename: "a.avif", contentType: "image/avif" });
    expect(res.status).toBe(201);
    expect(Object.keys(res.body.data.urls).sort()).toEqual(["400", "800"]);
  });

  it("T-UPLOAD-07 re-encodes a JPEG with an appended HTML/JS payload, dropping the trailing bytes", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const payload = "<html><script>alert('xss')</script></html>";
    const polyglot = Buffer.concat([await makeJpeg({ width: 600, height: 400 }), Buffer.from(payload)]);
    const res = await uploadImage(agent, csrfToken, polyglot);
    expect(res.status).toBe(201);
    for (const url of Object.values(res.body.data.urls as Record<string, string>)) {
      const stored = readFileSync(fileOf(url));
      expect(stored.includes(Buffer.from("<script>"))).toBe(false);
    }
  });

  it("T-UPLOAD-02 rejects a text file named .jpg with 415", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const before = await t.db.reportImage.count();
    const res = await uploadImage(agent, csrfToken, Buffer.from("Ovo nije fotografija, nego obični tekst.\n".repeat(20)));
    expectProblem(res, 415, "IMAGE_UNSUPPORTED_FORMAT");
    expect(await t.db.reportImage.count()).toBe(before);
  });

  it("T-UPLOAD-03 rejects SVG even when declared as image/png", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><script>alert(1)</script><rect width="400" height="400"/></svg>');
    const res = await uploadImage(agent, csrfToken, svg, { filename: "slika.png", contentType: "image/png" });
    expectProblem(res, 415, "IMAGE_UNSUPPORTED_FORMAT");
  });

  it("rejects formats outside the allow-list (GIF) and undeclared types", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const gif = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#123456" } }).gif().toBuffer();
    expectProblem(await uploadImage(agent, csrfToken, gif, { filename: "a.gif", contentType: "image/gif" }), 415, "IMAGE_UNSUPPORTED_FORMAT");
    // A real JPEG under a non-image MIME type is refused as well (declared type must be allowed).
    expectProblem(
      await uploadImage(agent, csrfToken, await makeJpeg({ width: 400, height: 400 }), { filename: "a.bin", contentType: "application/octet-stream" }),
      415,
      "IMAGE_UNSUPPORTED_FORMAT",
    );
  });

  it("T-UPLOAD-06 rejects a truncated JPEG", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const jpeg = await makeJpeg({ width: 1000, height: 800 });
    const res = await uploadImage(agent, csrfToken, jpeg.subarray(0, Math.floor(jpeg.length / 2)));
    expectProblem(res, 415, "IMAGE_UNSUPPORTED_FORMAT");
  });

  it("T-UPLOAD-05 rejects a pixel bomb with 422 before decoding it", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const res = await uploadImage(agent, csrfToken, makePixelBombPng(), { filename: "bomb.png", contentType: "image/png" });
    expectProblem(res, 422, "IMAGE_DIMENSIONS_EXCEEDED");
    expect(res.body.meta).toMatchObject({ maxPixels: LIMITS.uploadMaxPixels, width: 30_000, height: 30_000 });
  });

  it("rejects images smaller than 200 px on a side", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const res = await uploadImage(agent, csrfToken, await makeJpeg({ width: 600, height: 150 }));
    expectProblem(res, 422, "IMAGE_DIMENSIONS_EXCEEDED");
    expect(res.body.detail).toBe("Fotografija je premala (najmanje 200 px po strani).");
  });

  it("T-UPLOAD-04 rejects files over 10 MB with 413", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const big = Buffer.alloc(LIMITS.uploadMaxBytes + 1024 * 1024, 0xff);
    const res = await uploadImage(agent, csrfToken, big);
    expectProblem(res, 413, "IMAGE_TOO_LARGE");
  });

  it("requires a file part, multipart encoding and a valid kind", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const noFile = await agent.post(`${API}/uploads/images`).set("X-CSRF-Token", csrfToken).field("note", "bez datoteke");
    expectProblem(noFile, 400, "VALIDATION_FAILED");

    const empty = await agent.post(`${API}/uploads/images`).set("X-CSRF-Token", csrfToken).attach("other", Buffer.from("x"), "x.jpg");
    expectProblem(empty, 400, "MALFORMED_REQUEST"); // unexpected file field

    const json = await agent.post(`${API}/uploads/images`).set("X-CSRF-Token", csrfToken).send({ file: "abc" });
    expectProblem(json, 415, "UNSUPPORTED_MEDIA_TYPE");

    const kind = await uploadImage(agent, csrfToken, await makeJpeg({ width: 400, height: 400 }), { kind: "SELFIE" });
    expectProblem(kind, 400, "VALIDATION_FAILED");
    expect(kind.body.errors[0].path).toBe("query.kind");
  });

  it("PROGRESS and RESOLUTION photos are for institution staff only", async () => {
    const jpeg = await makeJpeg({ width: 400, height: 400 });
    const asCitizen = await signedIn(citizen);
    expectProblem(await uploadImage(asCitizen.agent, asCitizen.csrfToken, jpeg, { kind: "PROGRESS" }), 403, "FORBIDDEN");
    expectProblem(await uploadImage(asCitizen.agent, asCitizen.csrfToken, jpeg, { kind: "RESOLUTION" }), 403, "FORBIDDEN");

    const asStaff = await signedIn(staff);
    const res = await uploadImage(asStaff.agent, asStaff.csrfToken, jpeg, { kind: "RESOLUTION" });
    expect(res.status).toBe(201);
    expect(res.body.data.kind).toBe("RESOLUTION");
  });

  it("requires a session and the CSRF token", async () => {
    const jpeg = await makeJpeg({ width: 400, height: 400 });
    const guest = await browser(t.app).post(`${API}/uploads/images`).attach("file", jpeg, { filename: "a.jpg", contentType: "image/jpeg" });
    expectProblem(guest, 401, "UNAUTHENTICATED");

    const { agent } = await signedIn(citizen);
    const noCsrf = await agent.post(`${API}/uploads/images`).attach("file", jpeg, { filename: "a.jpg", contentType: "image/jpeg" });
    expectProblem(noCsrf, 403, "CSRF_INVALID");
  });
});

describe("GET /media/*", () => {
  it("answers 404 for unknown files, other extensions and traversal attempts", async () => {
    for (const p of ["/media/reports/2026/11/nope/400.webp", "/media/reports/x/400.png", "/media/../package.json", "/media/%2e%2e/%2e%2e/package.json", "/media/"]) {
      const res = await request(t.app).get(p);
      expect(res.status, p).toBe(404);
    }
  });
});

describe("purge-pending-uploads job", () => {
  it("deletes expired PENDING uploads and their files, keeping fresh and attached images", async () => {
    const { agent, csrfToken } = await signedIn(citizen);
    const upload = async () => uploadedImageSchema.parse((await uploadImage(agent, csrfToken, await makeJpeg({ width: 500, height: 400 }))).body.data);

    t.clock.set("2026-11-28T08:00:00.000Z");
    const expired = await upload(); // expires 2026-11-29T08:00Z
    const claimed = await upload();
    t.clock.set(START);
    // An attached image is never purged, even with a stale expiry (state, not time, decides).
    const report = await insertReport(t.db, { cityId: city.id, categoryId: category.id, authorId: citizen.id });
    await t.db.reportImage.update({ where: { id: claimed.imageId }, data: { reportId: report.id, state: "ATTACHED" } });
    const fresh = await upload(); // expires 2026-11-30T12:00Z
    const keyDir = (img: { urls: Record<string, string | undefined> }) => path.dirname(fileOf(img.urls["400"]!));
    expect(existsSync(keyDir(expired))).toBe(true);

    const result = await purgeExpiredPendingUploads({ db: t.db, storage, logger: t.logger }, new Date(START));
    expect(result).toEqual({ deleted: 1, fileErrors: 0 });
    expect(await t.db.reportImage.findUnique({ where: { id: expired.imageId } })).toBeNull();
    expect(existsSync(keyDir(expired))).toBe(false);
    expect(await t.db.reportImage.findUnique({ where: { id: fresh.imageId } })).not.toBeNull();
    expect(await t.db.reportImage.findUnique({ where: { id: claimed.imageId } })).toMatchObject({ state: "ATTACHED" });
    expect(existsSync(keyDir(claimed))).toBe(true);
    expect(readdirSync(keyDir(fresh)).sort()).toEqual(["400.webp", "800.webp"]);

    // A second run finds nothing to do.
    expect(await purgeExpiredPendingUploads({ db: t.db, storage, logger: t.logger }, new Date(START))).toEqual({ deleted: 0, fileErrors: 0 });
  });
});
