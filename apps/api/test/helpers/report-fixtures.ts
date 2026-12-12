// Phase 3 test data: cities with real-looking bounding boxes, units with centres, reports with
// explicit timestamps/counters, generated images (sharp at runtime) and an upload helper.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { normalizeForSearch, type CategoryGroup, type ContentState, type ReportStatus } from "@mojgrad/shared";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import sharp from "sharp";
import type { Agent } from "supertest";
import type { Db, DbClient } from "../../src/core/db/database.ts";
import { PrismaClient } from "../../src/generated/prisma/client.ts";
import { API } from "./http.ts";

let seq = 0;
const next = () => ++seq;

export interface BboxInput {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

/** Roughly Sarajevo and Tuzla, as in the seed (approximate, for coverage checks only). */
export const SARAJEVO = { center: { lat: 43.8563, lng: 18.4131 }, bbox: { minLat: 43.78, minLng: 18.2, maxLat: 43.93, maxLng: 18.5 } };
export const TUZLA = { center: { lat: 44.5384, lng: 18.6671 }, bbox: { minLat: 44.49, minLng: 18.6, maxLat: 44.59, maxLng: 18.74 } };

export async function createCityAt(
  db: DbClient,
  input: { name: string; slug?: string; code?: string; center: { lat: number; lng: number }; bbox: BboxInput; isActive?: boolean },
) {
  const n = next();
  return db.city.create({
    data: {
      slug: input.slug ?? `grad-${n}-${Date.now().toString(36)}`,
      code: input.code ?? `Z${n.toString(36)}`.slice(0, 3).toUpperCase(),
      kind: "CITY",
      name: input.name,
      localizedNames: { bs: { nom: input.name, gen: input.name, acc: input.name, loc: input.name, gender: "n" } },
      description: `${input.name} (testni grad).`,
      centerLat: input.center.lat,
      centerLng: input.center.lng,
      defaultZoom: 13,
      bboxMinLat: input.bbox.minLat,
      bboxMinLng: input.bbox.minLng,
      bboxMaxLat: input.bbox.maxLat,
      bboxMaxLng: input.bbox.maxLng,
      isActive: input.isActive ?? true,
    },
    select: { id: true, slug: true, name: true, code: true },
  });
}

export async function createUnitAt(
  db: DbClient,
  input: { cityId: string; name: string; lat: number; lng: number; isActive?: boolean; type?: "MUNICIPALITY" | "LOCAL_COMMUNITY"; parentId?: string },
) {
  const n = next();
  return db.administrativeUnit.create({
    data: {
      cityId: input.cityId,
      parentId: input.parentId ?? null,
      name: input.name,
      slug: `jedinica-${n}`,
      type: input.type ?? "LOCAL_COMMUNITY",
      centerLat: input.lat,
      centerLng: input.lng,
      isActive: input.isActive ?? true,
    },
    select: { id: true, name: true },
  });
}

export async function createCategoryIn(db: DbClient, input: { name: string; group?: CategoryGroup; isActive?: boolean; slug?: string }) {
  const n = next();
  return db.category.create({
    data: {
      slug: input.slug ?? `kat-${n}-${Date.now().toString(36)}`,
      group: input.group ?? "ROADS_TRAFFIC",
      name: input.name,
      description: `${input.name}: opis kategorije za testove.`,
      iconKey: "pothole",
      defaultSeverity: "MEDIUM",
      isActive: input.isActive ?? true,
    },
    select: { id: true, slug: true, name: true, group: true },
  });
}

export interface ReportFixture {
  cityId: string;
  categoryId: string;
  authorId: string;
  title?: string;
  description?: string;
  lat?: number;
  lng?: number;
  status?: ReportStatus;
  contentState?: ContentState;
  hiddenReason?: string | null;
  isAnonymousPublic?: boolean;
  createdAt?: Date;
  resolvedAt?: Date | null;
  upvotes?: number;
  downvotes?: number;
  adminUnitId?: string | null;
  addressText?: string | null;
}

/** Inserts a report directly (bypassing the API) with explicit timestamps and counters. */
export async function insertReport(db: DbClient, input: ReportFixture) {
  const title = input.title ?? `Oštećen kolovoz broj ${next()}`;
  const description = input.description ?? "Ulegnuće na kolovozu koje se širi nakon kiše, opasno za bicikliste.";
  const status = input.status ?? "SUBMITTED";
  const createdAt = input.createdAt ?? new Date("2026-11-20T10:00:00.000Z");
  return db.report.create({
    data: {
      cityId: input.cityId,
      categoryId: input.categoryId,
      authorId: input.authorId,
      adminUnitId: input.adminUnitId ?? null,
      title,
      description,
      searchText: normalizeForSearch(`${title} ${description}`),
      latitude: input.lat ?? SARAJEVO.center.lat,
      longitude: input.lng ?? SARAJEVO.center.lng,
      addressText: input.addressText ?? null,
      status,
      statusChangedAt: createdAt,
      contentState: input.contentState ?? "VISIBLE",
      hiddenReason: input.hiddenReason ?? null,
      isAnonymousPublic: input.isAnonymousPublic ?? false,
      createdAt,
      resolvedAt: input.resolvedAt ?? (status === "RESOLVED" ? new Date(createdAt.getTime() + 86_400_000) : null),
      resolutionCycle: status === "RESOLVED" ? 1 : 0,
      upvoteCount: input.upvotes ?? 0,
      downvoteCount: input.downvotes ?? 0,
    },
    select: { id: true, number: true, title: true },
  });
}

/** Offsets a point by metres (north, east). Precise enough at city scale. */
export function offset(point: { lat: number; lng: number }, northM: number, eastM: number) {
  const dLat = northM / 111_320;
  const dLng = eastM / (111_320 * Math.cos((point.lat * Math.PI) / 180));
  return { lat: point.lat + dLat, lng: point.lng + dLng };
}

// ───────────────────────── images ─────────────────────────

/** A JPEG with a coloured stripe (so orientation is checkable) and optional EXIF incl. GPS. */
export async function makeJpeg(input: { width: number; height: number; gps?: boolean; orientation?: number } = { width: 1200, height: 800 }): Promise<Buffer> {
  let img = sharp({ create: { width: input.width, height: input.height, channels: 3, background: { r: 210, g: 40, b: 40 } } })
    .composite([{ input: { create: { width: Math.max(1, Math.floor(input.width / 6)), height: input.height, channels: 3, background: { r: 20, g: 20, b: 230 } } }, left: 0, top: 0 }])
    .jpeg({ quality: 85 });
  if (input.orientation) img = img.withMetadata({ orientation: input.orientation });
  if (input.gps) {
    img = img.withExif({
      IFD0: { Make: "MojGradTestCam", Model: "T-1" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "43/1 51/1 2268/100", GPSLongitudeRef: "E", GPSLongitude: "18/1 24/1 4716/100" },
    });
  }
  return img.toBuffer();
}

export const makePng = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 4, background: { r: 20, g: 160, b: 60, alpha: 1 } } }).png().toBuffer();

/** A PNG whose header claims 30 000 × 30 000 pixels (a decompression bomb) in a few hundred bytes. */
export function makePixelBombPng(side = 30_000): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // greyscale
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(Buffer.alloc(side + 1))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** True when an EXIF block carries a GPS IFD pointer (tag 0x8825), in either byte order. */
export const exifHasGps = (exif: Buffer | undefined): boolean =>
  !!exif && (exif.includes(Buffer.from([0x88, 0x25])) || exif.includes(Buffer.from([0x25, 0x88])));

export function tempStorageDir(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(tmpdir(), "mojgrad-media-"));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export function uploadImage(
  agent: Agent,
  csrfToken: string,
  file: Buffer,
  options: { filename?: string; contentType?: string; kind?: string } = {},
) {
  return agent
    .post(`${API}/uploads/images${options.kind ? `?kind=${options.kind}` : ""}`)
    .set("X-CSRF-Token", csrfToken)
    .attach("file", file, { filename: options.filename ?? "fotografija.jpg", contentType: options.contentType ?? "image/jpeg" });
}

/** A second Prisma client on the test database that counts the SQL statements it sends. */
export function createCountingDb(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 8 });
  const client = new PrismaClient({ adapter: new PrismaPg(pool), log: [{ emit: "event", level: "query" }] });
  let count = 0;
  client.$on("query", () => {
    count += 1;
  });
  return {
    db: client as unknown as Db,
    reset: () => {
      count = 0;
    },
    count: () => count,
    close: async () => {
      await client.$disconnect();
      await pool.end().catch(() => undefined);
    },
  };
}
