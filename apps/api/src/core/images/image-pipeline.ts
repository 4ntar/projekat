// Upload image pipeline (docs/SECURITY.md §7, docs/API_DESIGN.md §8): sniff the real format,
// check dimensions before decoding, decode once with sharp (pixel limit, strict failOn), apply the
// EXIF orientation, then re-encode WebP variants. Re-encoding drops every metadata block (EXIF/GPS,
// XMP, IPTC, ICC) and any bytes appended to the file, which neutralises polyglot payloads.
import { LIMITS } from "@mojgrad/shared";
import sharp, { type Metadata, type OutputInfo, type SharpOptions } from "sharp";
import { AppError } from "../errors/app-error.ts";

export const VARIANT_WIDTHS = [400, 800, 1600] as const;
export type VariantWidth = (typeof VARIANT_WIDTHS)[number];

export type ImageFormat = "jpeg" | "png" | "webp" | "avif";

export const ALLOWED_UPLOAD_MIME_TYPES: Readonly<Record<string, ImageFormat>> = {
  "image/jpeg": "jpeg",
  "image/jpg": "jpeg",
  "image/pjpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

export interface ImageVariant {
  /** Slot name used in URLs and srcset (`400.webp`, `800.webp`, `1600.webp`). */
  slot: VariantWidth;
  width: number;
  height: number;
  body: Buffer;
}

export interface ProcessedImage {
  format: ImageFormat;
  variants: ImageVariant[];
  /** Dimensions and size of the largest variant. */
  width: number;
  height: number;
  sizeBytes: number;
  /** Tiny blurred WebP as a data URI, for blur-up placeholders. */
  placeholder: string;
}

const PLACEHOLDER_MAX_CHARS = 600;
const WEBP_QUALITY = 80;

const unsupported = (detail = "Format fotografije nije podržan. Koristi JPEG, PNG, WebP ili AVIF.") =>
  new AppError(415, "IMAGE_UNSUPPORTED_FORMAT", detail);

/** Identifies the container from its magic bytes. Anything else never reaches the decoder. */
export function sniffImageFormat(buf: Buffer): ImageFormat | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.toString("latin1", 0, 4) === "RIFF" && buf.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (buf.toString("latin1", 4, 8) === "ftyp") {
    // ISO-BMFF: brands live in the ftyp box (major brand + compatible brands).
    const boxSize = Math.min(buf.readUInt32BE(0), buf.length, 64);
    const brands: string[] = [];
    for (let offset = 8; offset + 4 <= boxSize; offset += 4) {
      if (offset === 12) continue; // minor version
      brands.push(buf.toString("latin1", offset, offset + 4));
    }
    if (brands.includes("avif") || brands.includes("avis")) return "avif";
  }
  return null;
}

/** sharp reports AVIF as "heif" with AV1 compression; HEIC (HEVC) is not accepted. */
function decodedFormat(meta: Metadata): ImageFormat | null {
  switch (meta.format) {
    case "jpeg":
    case "png":
    case "webp":
      return meta.format;
    case "heif":
      return meta.compression === "av1" ? "avif" : null;
    default:
      return null;
  }
}

/**
 * Validates and re-encodes one uploaded image. Throws AppError 415 (format), 422 (dimensions).
 * The declared MIME type must be on the allow-list, but the sniffed and decoded format wins.
 */
export async function processUploadedImage(input: Buffer, declaredMime: string | undefined): Promise<ProcessedImage> {
  const declared = (declaredMime ?? "").toLowerCase().split(";")[0]!.trim();
  if (!ALLOWED_UPLOAD_MIME_TYPES[declared]) throw unsupported();

  const sniffed = sniffImageFormat(input);
  if (!sniffed) throw unsupported();

  // Header-only read (no pixel decoding), so a decompression bomb is rejected before any work.
  let meta: Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: false, failOn: "error" }).metadata();
  } catch {
    throw unsupported();
  }
  // The decoder must agree with the magic bytes: a disagreement means a crafted (polyglot) file.
  if (decodedFormat(meta) !== sniffed) throw unsupported();
  if ((meta.pages ?? 1) > 1) throw unsupported("Animirane fotografije nisu podržane.");

  const { width, height } = meta;
  if (!width || !height) throw unsupported();
  if (width * height > LIMITS.uploadMaxPixels) {
    throw new AppError(422, "IMAGE_DIMENSIONS_EXCEEDED", "Fotografija ima previše piksela (najviše 40 megapiksela).", {
      meta: { maxPixels: LIMITS.uploadMaxPixels, width, height },
    });
  }
  if (Math.min(width, height) < LIMITS.uploadMinDimension) {
    throw new AppError(422, "IMAGE_DIMENSIONS_EXCEEDED", `Fotografija je premala (najmanje ${LIMITS.uploadMinDimension} px po strani).`, {
      meta: { minDimension: LIMITS.uploadMinDimension, width, height },
    });
  }

  // Decode exactly once: orient, convert to sRGB and shrink to the largest variant we need.
  let base: { data: Buffer; info: OutputInfo };
  try {
    base = await sharp(input, { limitInputPixels: LIMITS.uploadMaxPixels, failOn: "error" })
      .autoOrient()
      .resize({ width: VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1], withoutEnlargement: true })
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw unsupported("Fotografija je oštećena ili nepotpuna.");
  }
  const raw: SharpOptions = {
    raw: { width: base.info.width, height: base.info.height, channels: base.info.channels, premultiplied: base.info.premultiplied },
  };
  const orientedWidth = meta.autoOrient?.width ?? width;

  // Never upscale: a slot is written when the image is wider than the previous slot. The smallest
  // slot always exists (at the original width when the photo is narrower than 400 px).
  const slots = VARIANT_WIDTHS.filter((slot, i) => i === 0 || orientedWidth > VARIANT_WIDTHS[i - 1]!);
  const variants: ImageVariant[] = [];
  for (const slot of slots) {
    const out = await sharp(base.data, raw)
      .resize({ width: slot, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer({ resolveWithObject: true });
    variants.push({ slot, width: out.info.width, height: out.info.height, body: out.data });
  }

  const largest = variants[variants.length - 1]!;
  return {
    format: sniffed,
    variants,
    width: largest.width,
    height: largest.height,
    sizeBytes: largest.body.length,
    placeholder: await placeholderFor(base.data, raw),
  };
}

async function placeholderFor(data: Buffer, raw: SharpOptions): Promise<string> {
  for (const [size, quality] of [
    [16, 40],
    [12, 30],
    [8, 20],
  ] as const) {
    const buf = await sharp(data, raw).resize({ width: size, height: size, fit: "inside" }).webp({ quality }).toBuffer();
    const uri = `data:image/webp;base64,${buf.toString("base64")}`;
    if (uri.length <= PLACEHOLDER_MAX_CHARS) return uri;
  }
  return "";
}
