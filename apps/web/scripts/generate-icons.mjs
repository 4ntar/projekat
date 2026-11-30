// Renders the app-icon tile (docs/DESIGN_SYSTEM.md §1.5) into the files the web manifest, iOS and the
// browser tab need, plus the blank map tile automated tests use instead of OpenStreetMap (CLAUDE.md rule 5).
// Run from the repo root: node apps/web/scripts/generate-icons.mjs   (sharp comes from the API workspace)
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const PUBLIC = new URL("../public/", import.meta.url);

// Brand 500 → Iris 500 → Aqua 400, as in components/brand/Logo.tsx (static hex: no CSS variables here).
const DEFS = `<defs>
  <linearGradient id="t" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#a163f7"/><stop offset=".6" stop-color="#6881f4"/><stop offset="1" stop-color="#01b9d2"/>
  </linearGradient>
  <linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
</defs>`;
const PIN = `<path fill="#fff" fill-rule="evenodd" d="M16 27.6c-1.1 0-8.9-9-8.9-15a8.9 8.9 0 0 1 17.8 0c0 6-7.8 15-8.9 15ZM12.4 16.6v-3.3a3.6 3.6 0 0 1 7.2 0v3.3Z"/>`;

/** Rounded tile with transparent corners: favicon and "any" manifest icons. */
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${DEFS}
  <rect width="32" height="32" rx="9" fill="url(#t)"/><rect width="32" height="32" rx="9" fill="url(#s)"/>${PIN}</svg>`;

/** Full-bleed square; the platform applies its own mask. `scale` keeps the pin inside the safe zone. */
const fullBleed = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${DEFS}
  <rect width="32" height="32" fill="url(#t)"/><rect width="32" height="32" fill="url(#s)"/>
  <g transform="translate(16 16) scale(${scale}) translate(-16 -15.65)">${PIN}</g></svg>`;

const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * (size / 32) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

await mkdir(new URL("test-tiles/", PUBLIC), { recursive: true });
await writeFile(new URL("favicon.svg", PUBLIC), `${tile.replace(/\n\s*/g, "")}\n`);
await writeFile(new URL("pwa-192x192.png", PUBLIC), await png(tile, 192));
await writeFile(new URL("pwa-512x512.png", PUBLIC), await png(tile, 512));
// Maskable safe zone: a centred circle of 80 % diameter. At 0.72 the pin's bounding box diagonal is ~70 %.
await writeFile(new URL("maskable-512x512.png", PUBLIC), await png(fullBleed(0.72), 512));
await writeFile(new URL("apple-touch-icon.png", PUBLIC), await png(fullBleed(0.86), 180));
// The Aurora swirl (components/effects/Aurora.tsx), pre-blurred once here instead of a CSS blur(72px)
// on a ~1500 px element, which every paint had to rasterize (Lighthouse: ~1.6 s of main-thread work on
// the landing page). Conic gradient from 12 o'clock, clockwise: Brand 400, Iris 400, Aqua 300, Coral 300.
{
  const S = 320; // canvas
  const R = 120; // circle radius: the swirl is 240 px of 320, the margin holds the blurred edge
  const stops = [
    [0xb5, 0x89, 0xfe],
    [0x6f, 0x88, 0xfc],
    [0x45, 0xe3, 0xff],
    [0xfe, 0xa4, 0xa9],
    [0xb5, 0x89, 0xfe],
  ];
  const px = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - S / 2;
      const dy = y + 0.5 - S / 2;
      const turn = ((Math.atan2(dx, -dy) / (2 * Math.PI)) + 1) % 1; // 0 at the top, clockwise
      const pos = turn * (stops.length - 1);
      const i = Math.floor(pos);
      const f = pos - i;
      const o = (y * S + x) * 4;
      // Colour everywhere (also outside the circle) so the blur never mixes in black at the edge.
      for (let c = 0; c < 3; c++) px[o + c] = Math.round(stops[i][c] * (1 - f) + stops[i + 1][c] * f);
      px[o + 3] = Math.hypot(dx, dy) <= R ? 255 : 0;
    }
  }
  // CSS blur(72px) on a ~1200 px swirl is 6 % of its diameter; 6 % of 240 px ≈ 14.
  const swirl = await sharp(px, { raw: { width: S, height: S, channels: 4 } }).blur(14).webp({ quality: 82, alphaQuality: 90 }).toBuffer();
  await writeFile(new URL("aurora-swirl.webp", PUBLIC), swirl);
}

// Neutral 256 px tile for Playwright and visual capture (VITE_MAP_TILE_URL in e2e).
await writeFile(
  new URL("test-tiles/blank.png", PUBLIC),
  await sharp({ create: { width: 256, height: 256, channels: 3, background: "#e8ebf2" } }).png({ compressionLevel: 9 }).toBuffer(),
);
console.log("Icons and the test tile written to apps/web/public/");
