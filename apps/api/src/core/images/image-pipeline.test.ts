import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { AppError } from "../errors/app-error.ts";
import { processUploadedImage, sniffImageFormat } from "./image-pipeline.ts";

const solid = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#4a8" } });

describe("sniffImageFormat", () => {
  it("recognises the four allowed containers from their magic bytes", async () => {
    expect(sniffImageFormat(await solid(10, 10).jpeg().toBuffer())).toBe("jpeg");
    expect(sniffImageFormat(await solid(10, 10).png().toBuffer())).toBe("png");
    expect(sniffImageFormat(await solid(10, 10).webp().toBuffer())).toBe("webp");
    expect(sniffImageFormat(await solid(10, 10).avif().toBuffer())).toBe("avif");
  });

  it("returns null for everything else", async () => {
    expect(sniffImageFormat(await solid(10, 10).gif().toBuffer())).toBeNull();
    expect(sniffImageFormat(await solid(10, 10).tiff().toBuffer())).toBeNull();
    expect(sniffImageFormat(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(sniffImageFormat(Buffer.from("%PDF-1.7 ......"))).toBeNull();
    expect(sniffImageFormat(Buffer.alloc(4))).toBeNull();
  });
});

describe("processUploadedImage", () => {
  it("never upscales: a narrow photo gets only the 400 slot, at its own width", async () => {
    const out = await processUploadedImage(await solid(300, 250).jpeg().toBuffer(), "image/jpeg");
    expect(out.variants.map((v) => [v.slot, v.width, v.height])).toEqual([[400, 300, 250]]);
    expect({ width: out.width, height: out.height }).toEqual({ width: 300, height: 250 });
  });

  it("writes the next slot only when the photo is wider than the previous one", async () => {
    const out = await processUploadedImage(await solid(1200, 900).png().toBuffer(), "image/png");
    expect(out.variants.map((v) => [v.slot, v.width])).toEqual([
      [400, 400],
      [800, 800],
      [1600, 1200],
    ]);
  });

  it("refuses a declared type outside the allow-list even for a valid image", async () => {
    await expect(processUploadedImage(await solid(400, 400).jpeg().toBuffer(), "image/gif")).rejects.toMatchObject({ status: 415 });
    await expect(processUploadedImage(await solid(400, 400).jpeg().toBuffer(), undefined)).rejects.toBeInstanceOf(AppError);
  });
});
