// Renders the app-icon tile (docs/DESIGN_SYSTEM.md §1.5) into the files the web manifest, iOS and the
// browser tab need, plus the blank map tile automated tests use instead of OpenStreetMap (CLAUDE.md rule 5).
// Run from the repo root: node apps/web/scripts/generate-icons.mjs   (sharp comes from the API workspace)
import { mkdir, writeFile } from "node:fs/promises";
import sharp from "sharp";

const PUBLIC = new URL("../public/", import.meta.url);

// Brand 500 → Iris 500 → Aqua 400, as in components/brand/Logo.tsx (static hex: no CSS variables here).
// User space, so the tile and the home cut-out take the same colour at the same spot.
const STOPS = `<stop offset="0" stop-color="#a163f7"/><stop offset=".6" stop-color="#6881f4"/><stop offset="1" stop-color="#01b9d2"/>`;
const defs = (homeTransform) => `<defs>
  <linearGradient id="t" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="32" y2="32">${STOPS}</linearGradient>
  <linearGradient id="h" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="32" y2="32"${homeTransform ? ` gradientTransform="${homeTransform}"` : ""}>${STOPS}</linearGradient>
  <linearGradient id="s" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/>
  </linearGradient>
</defs>`;
// The tree-and-home mark (ADR 025): CROWN_CIRCLES, HOME_PATH, WINDOW_PATH and TRUNK_PATH in
// components/brand/Logo.tsx (keep them identical). The home takes the tile's gradient (#h), so it reads as a cut-out.
const MARK = `<circle cx="16" cy="10.8" r="6.8" fill="#fff"/><circle cx="10.9" cy="15" r="5" fill="#fff"/><circle cx="21.1" cy="15" r="5" fill="#fff"/><circle cx="16" cy="15.8" r="5" fill="#fff"/><path fill="url(#h)" d="M17 9.8L19.9 12.5H18.9V16.4H15.1V12.5H14.1Z"/><path fill="#fff" d="M16.2 13.5H17.8V15.1H16.2Z"/><path fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M16 19.6C16 22 13.4 22.2 13.4 24.5C13.4 26.2 15.2 26.8 17.4 26.8M7.6 26.8H24.4"/>`;
// The mark's centre: crown top 4.0 to ground 27.9, crown 5.9 to 26.1.
const CY = 15.95;

/** Rounded tile with transparent corners: favicon, "any" manifest icons, e-mail. The sheen goes last. */
const tile = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${defs()}
  <rect width="32" height="32" rx="9" fill="url(#t)"/>${MARK}<rect width="32" height="32" rx="9" fill="url(#s)"/></svg>`;

/** Full-bleed square; the platform applies its own mask. `scale` keeps the mark inside the safe zone. */
const fullBleed = (scale) => {
  // The home's gradient undoes the group's transform, so the cut-out still matches the tile behind it.
  const undo = `translate(16 ${CY}) scale(${1 / scale}) translate(-16 -16)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${defs(undo)}
  <rect width="32" height="32" fill="url(#t)"/>
  <g transform="translate(16 16) scale(${scale}) translate(-16 -${CY})">${MARK}</g><rect width="32" height="32" fill="url(#s)"/></svg>`;
};

const png = (svg, size) => sharp(Buffer.from(svg), { density: 72 * (size / 32) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

await mkdir(new URL("test-tiles/", PUBLIC), { recursive: true });
await writeFile(new URL("favicon.svg", PUBLIC), `${tile.replace(/\n\s*/g, "")}\n`);
await writeFile(new URL("pwa-192x192.png", PUBLIC), await png(tile, 192));
await writeFile(new URL("pwa-512x512.png", PUBLIC), await png(tile, 512));
// Maskable safe zone: a centred circle of 80 % diameter. At 0.72 the mark's farthest point (a ground-line end)
// sits at 65 % of the diameter.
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
// The e-mail logo (docs/IMPLEMENTATION_PLAN.md 14.1): the tile at 96 px, shown at 48. It travels inside each
// message as an inline image, so the API carries it as a module: its bundle has no asset files.
await writeFile(
  new URL("../../api/src/core/mail/brand-logo.ts", import.meta.url),
  `// Generated by apps/web/scripts/generate-icons.mjs from the brand mark (components/brand/Logo.tsx). Do not edit.\nexport const BRAND_LOGO_PNG_BASE64 =\n  "${(await png(tile, 96)).toString("base64")}";\n`,
);
console.log("Icons, the test tile and the e-mail logo written");
