// Uploads and image references (docs/API_DESIGN.md §5.9, §8; docs/SECURITY.md §7). Images start
// PENDING (owned by the uploader, expiring after PENDING_UPLOAD_TTL_HOURS) and become ATTACHED when
// a report (or later a status change or feedback) claims them. Expired PENDING rows are purged.
import { randomUUID } from "node:crypto";
import { PENDING_UPLOAD_TTL_HOURS, type ImageKind, type ImageRef, type UploadedImage } from "@mojgrad/shared";
import type { AppConfig } from "../../config/env.ts";
import type { DbClient } from "../../core/db/database.ts";
import { processUploadedImage } from "../../core/images/image-pipeline.ts";
import type { Logger } from "../../core/logging/logger.ts";
import type { MediaStorage } from "../../core/storage/storage.ts";
import { mediaUrl } from "../../core/storage/urls.ts";
import { HOUR_MS, type Clock } from "../../core/time/clock.ts";

type UrlConfig = Pick<AppConfig, "STORAGE_DRIVER" | "MEDIA_PUBLIC_PATH" | "S3_PUBLIC_BASE_URL">;

export interface StoredImageRow {
  id: string;
  storageKey: string;
  widths: number[];
  width: number;
  height: number;
  placeholder: string;
  altText: string | null;
}

export const imageRowSelect = {
  id: true,
  storageKey: true,
  widths: true,
  width: true,
  height: true,
  placeholder: true,
  altText: true,
} as const;

export function imageUrls(config: UrlConfig, storageKey: string, widths: readonly number[]): ImageRef["urls"] {
  const urls: ImageRef["urls"] = {};
  for (const w of widths) {
    if (w === 400 || w === 800 || w === 1600) urls[`${w}`] = mediaUrl(config, storageKey, `${w}.webp`);
  }
  return urls;
}

export function toImageRef(config: UrlConfig, img: StoredImageRow, fallbackAlt: string): ImageRef {
  return {
    id: img.id,
    urls: imageUrls(config, img.storageKey, img.widths),
    width: img.width,
    height: img.height,
    placeholder: img.placeholder,
    alt: img.altText?.trim() || fallbackAlt,
  };
}

export function createMediaService(deps: { db: DbClient; config: AppConfig; clock: Clock; storage: MediaStorage; logger: Logger }) {
  const { db, config, clock, storage, logger } = deps;

  return {
    async upload(input: { uploaderId: string; kind: ImageKind; file: Buffer; mimeType: string }): Promise<UploadedImage> {
      const processed = await processUploadedImage(input.file, input.mimeType);
      const now = clock.now();
      const key = `reports/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}`;
      try {
        for (const v of processed.variants) await storage.put(`${key}/${v.slot}.webp`, v.body, "image/webp");
        const expiresAt = new Date(now.getTime() + PENDING_UPLOAD_TTL_HOURS * HOUR_MS);
        const widths = processed.variants.map((v) => v.slot);
        const row = await db.reportImage.create({
          data: {
            uploaderId: input.uploaderId,
            kind: input.kind,
            state: "PENDING",
            storageKey: key,
            widths,
            width: processed.width,
            height: processed.height,
            sizeBytes: processed.sizeBytes,
            placeholder: processed.placeholder,
            expiresAt,
          },
          select: { id: true },
        });
        return {
          imageId: row.id,
          kind: input.kind,
          urls: imageUrls(config, key, widths),
          width: processed.width,
          height: processed.height,
          placeholder: processed.placeholder,
          expiresAt: expiresAt.toISOString(),
        };
      } catch (err) {
        await storage.deletePrefix(key).catch((cleanupErr: unknown) => logger.warn({ err: cleanupErr, key }, "upload cleanup failed"));
        throw err;
      }
    },
  };
}

/**
 * Deletes PENDING uploads whose `expires_at` has passed (rows first, then their files), in batches.
 * Rows locked by a concurrent attach are skipped and picked up by the next run.
 */
export async function purgeExpiredPendingUploads(
  deps: { db: DbClient; storage: MediaStorage; logger: Logger },
  now: Date,
  batchSize = 200,
): Promise<{ deleted: number; fileErrors: number }> {
  let deleted = 0;
  let fileErrors = 0;
  for (;;) {
    const rows = await deps.db.$queryRaw<{ id: string; storage_key: string }[]>`
      DELETE FROM report_images
      WHERE id IN (
        SELECT id FROM report_images
        WHERE state = 'PENDING' AND report_id IS NULL AND expires_at <= ${now}
        ORDER BY expires_at
        LIMIT ${batchSize}
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, storage_key`;
    for (const row of rows) {
      try {
        await deps.storage.deletePrefix(row.storage_key);
      } catch (err) {
        fileErrors += 1;
        deps.logger.warn({ err, imageId: row.id }, "could not delete the files of an expired upload");
      }
    }
    deleted += rows.length;
    if (rows.length < batchSize) break;
  }
  return { deleted, fileErrors };
}
