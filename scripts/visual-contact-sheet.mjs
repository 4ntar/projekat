// Builds the visual QA contact sheets (docs/TESTING.md §8.3) from a capture run:
//   node scripts/visual-contact-sheet.mjs <tag> [--pages id1,id2] [--widths 390,1440] [--crop <viewports>] [--tile <px>] [--per <n>] [--cols <n>]
// Writes artifacts/visual/<tag>/index.html (every page × width with its check results) and
// review sheets sheet-<width>-<n>.png (downscaled tops of pages, labelled) and prints a defect summary.
// Before/after evidence for docs/VISUAL_AUDIT.md (one image per selected page and width, before left):
//   node scripts/visual-contact-sheet.mjs <after-tag> --compare <before-tag> --pages a,b --widths 390 [--crop 1] [--out docs/visual-audit]
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const tag = process.argv[2] ?? "latest";
const dir = `artifacts/visual/${tag}`;
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const only = arg("--pages")?.split(",");
const onlyWidths = arg("--widths")?.split(",").map(Number);
const cropViewports = Number(arg("--crop") ?? 1.6);
const tileOverride = arg("--tile") ? Number(arg("--tile")) : undefined;
const perOverride = arg("--per") ? Number(arg("--per")) : undefined;
// A filtered or re-tiled run writes "sheet-sel-*" and leaves the full index and sheets alone.
const selection = !!(only || onlyWidths || tileOverride || perOverride);

const results = readdirSync(dir)
  .filter((f) => f.startsWith("report-") && f.endsWith(".json"))
  .flatMap((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")));
const shots = readdirSync(dir)
  .filter((f) => f.endsWith(".png") && f.includes("@"))
  .map((f) => ({
    file: f,
    id: f.slice(0, f.lastIndexOf("@")),
    width: Number(f.slice(f.lastIndexOf("@") + 1, -4)),
  }))
  .filter((s) => (!only || only.includes(s.id)) && (!onlyWidths || onlyWidths.includes(s.width)));

// ── defect summary ────────────────────────────────────────────────────────
const lines = [];
for (const r of results) {
  if (r.overflow)
    lines.push(
      `${r.id}@${r.width}  overflow ${r.overflow.scrollWidth}px ${(r.overflow.culprits ?? []).join(" | ")}`,
    );
  for (const h of r.textHits) lines.push(`${r.id}@${r.width}  raw text "${h}"`);
  for (const t of r.smallKeyTargets) lines.push(`${r.id}@${r.width}  key target < 44: ${t}`);
  for (const e of r.consoleErrors) lines.push(`${r.id}@${r.width}  console: ${e}`);
  for (const e of r.failedRequests) lines.push(`${r.id}@${r.width}  request: ${e}`);
  for (const e of r.clientErrors ?? []) lines.push(`${r.id}@${r.width}  4xx: ${e}`);
  if (r.flowError) lines.push(`${r.id}@${r.width}  could not complete: ${r.flowError}`);
  for (const a of r.axe) lines.push(`${r.id}@${r.width}  axe: ${a}`);
  for (const f of r.hiddenFocus) lines.push(`${r.id}@${r.width}  focus hidden: ${f}`);
}
const small = new Map();
for (const r of results)
  for (const t of r.smallTargets ?? [])
    small.set(`${r.id}: ${t}`, (small.get(`${r.id}: ${t}`) ?? 0) + 1);
console.log(
  `${shots.length} screenshots, ${results.length} checked page states, ${lines.length} defects`,
);
for (const l of lines) console.log(`  ${l}`);
if (small.size) {
  console.log(`\ncontrols under 24 × 24 (WCAG 2.5.8, informational):`);
  for (const [k] of [...small].slice(0, 30)) console.log(`  ${k}`);
}

// ── index.html ────────────────────────────────────────────────────────────
const ids = [...new Set(shots.map((s) => s.id))].sort();
const widths = [...new Set(shots.map((s) => s.width))].sort((a, b) => a - b);
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const cell = (id, w) => {
  const s = shots.find((x) => x.id === id && x.width === w);
  const r = results.find((x) => x.id === id && x.width === w);
  const issues = r
    ? [
        r.overflow && "overflow",
        ...r.textHits,
        ...r.smallKeyTargets,
        ...r.consoleErrors,
        ...r.failedRequests,
        ...(r.clientErrors ?? []),
        r.flowError,
        ...r.axe,
        ...r.hiddenFocus,
      ].filter(Boolean)
    : [];
  return `<td>${s ? `<a href="${esc(s.file)}"><img loading="lazy" src="${esc(s.file)}" alt="${esc(id)} at ${w}px"></a>` : "—"}${issues.length ? `<ul>${issues.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}</td>`;
};
if (!selection)
  writeFileSync(
    `${dir}/index.html`,
    `<!doctype html><meta charset="utf-8"><title>Visual QA ${esc(tag)}</title>
<style>body{font:14px system-ui;margin:16px}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:6px;vertical-align:top}
img{width:220px;height:320px;object-fit:cover;object-position:top}ul{color:#a1293c;margin:4px 0 0;padding-left:16px;max-width:220px}</style>
<h1>Visual QA: ${esc(tag)}</h1><p>${shots.length} screenshots · ${lines.length} automated defects</p>
<table><tr><th>Page</th>${widths.map((w) => `<th>${w}px</th>`).join("")}</tr>
${ids.map((id) => `<tr><th>${esc(id)}</th>${widths.map((w) => cell(id, w)).join("")}</tr>`).join("\n")}</table>`,
  );

// ── before/after evidence (--compare) ────────────────────────────────────
const compareTag = arg("--compare");
if (compareTag) {
  const out = arg("--out") ?? "docs/visual-audit";
  mkdirSync(out, { recursive: true });
  const VIEW_H = { 320: 844, 390: 844, 768: 1024, 1440: 900, 1920: 900 };
  const MAX_W = 720; // per side, so a pair stays readable in a Markdown preview and small on disk
  const side = async (file, label) => {
    const img = sharp(file);
    const meta = await img.metadata();
    const width = meta.width ?? 0;
    const cropH = Math.min(
      meta.height ?? 0,
      Math.round((VIEW_H[width] ?? 900) * Number(arg("--crop") ?? 1)),
    );
    const w = Math.min(MAX_W, width);
    const body = await img
      .extract({ left: 0, top: 0, width, height: cropH })
      .resize({ width: w })
      .png()
      .toBuffer();
    const h = (await sharp(body).metadata()).height ?? 0;
    const head = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="28"><rect width="100%" height="100%" fill="#182232"/><text x="10" y="19" font-family="Segoe UI, Arial" font-size="14" fill="#fff">${label}</text></svg>`,
    );
    return {
      w,
      h: h + 28,
      input: await sharp({
        create: { width: w, height: h + 28, channels: 3, background: "#ffffff" },
      })
        .composite([
          { input: head, top: 0, left: 0 },
          { input: body, top: 28, left: 0 },
        ])
        .png()
        .toBuffer(),
    };
  };
  for (const s of shots) {
    const before = `artifacts/visual/${compareTag}/${s.file}`;
    if (!existsSync(before)) {
      console.log(`skip ${s.file}: not in ${compareTag}`);
      continue;
    }
    const [a, b] = await Promise.all([
      side(before, `Before · ${s.id} @${s.width}`),
      side(`${dir}/${s.file}`, `After · ${s.id} @${s.width}`),
    ]);
    const gap = 12;
    await sharp({
      create: {
        width: a.w + b.w + 3 * gap,
        height: Math.max(a.h, b.h) + 2 * gap,
        channels: 3,
        background: "#c9ced8",
      },
    })
      .composite([
        { input: a.input, top: gap, left: gap },
        { input: b.input, top: gap, left: a.w + 2 * gap },
      ])
      .png({ compressionLevel: 9, palette: true })
      .toFile(`${out}/${s.id}@${s.width}.png`);
    console.log(`wrote ${out}/${s.id}@${s.width}.png`);
  }
  process.exit(0);
}

// ── review sheets (downscaled page tops, labelled) ───────────────────────
const TILE = { 390: 300, 768: 340, 1440: 560, 1920: 560 };
const PER_SHEET = { 390: 6, 768: 4, 1440: 3, 1920: 3 };
const VIEWPORT_H = { 390: 844, 768: 1024, 1440: 900, 1920: 900 };
for (const w of widths.filter((x) => TILE[x])) {
  const list = shots.filter((s) => s.width === w).sort((a, b) => a.id.localeCompare(b.id));
  const per = perOverride ?? PER_SHEET[w];
  for (let n = 0; n * per < list.length; n++) {
    const group = list.slice(n * per, (n + 1) * per);
    const tileW = tileOverride ?? TILE[w];
    const scale = tileW / w;
    const tileH = Math.round(VIEWPORT_H[w] * cropViewports * scale) + 22;
    const tiles = await Promise.all(
      group.map(async (s) => {
        const img = sharp(`${dir}/${s.file}`);
        const meta = await img.metadata();
        const cropH = Math.min(meta.height, Math.round(VIEWPORT_H[w] * cropViewports));
        const body = await img
          .extract({ left: 0, top: 0, width: meta.width, height: cropH })
          .resize({ width: tileW })
          .png()
          .toBuffer();
        const label = Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${tileW}" height="22"><rect width="100%" height="100%" fill="#182232"/><text x="6" y="15" font-family="Segoe UI, Arial" font-size="13" fill="#fff">${esc(s.id)} @${w}</text></svg>`,
        );
        return sharp({
          create: { width: tileW, height: tileH, channels: 3, background: "#ffffff" },
        })
          .composite([
            { input: label, top: 0, left: 0 },
            { input: body, top: 22, left: 0 },
          ])
          .png()
          .toBuffer();
      }),
    );
    const gap = 8;
    const cols = Math.min(group.length, Number(arg("--cols") ?? group.length)); // --cols wraps tiles into a grid
    const rows = Math.ceil(group.length / cols);
    await sharp({
      create: {
        width: cols * (tileW + gap) + gap,
        height: rows * (tileH + gap) + gap,
        channels: 3,
        background: "#c9ced8",
      },
    })
      .composite(
        tiles.map((input, i) => ({
          input,
          top: gap + Math.floor(i / cols) * (tileH + gap),
          left: gap + (i % cols) * (tileW + gap),
        })),
      )
      .png({ compressionLevel: 9 })
      .toFile(`${dir}/sheet-${selection ? "sel-" : ""}${w}-${String(n + 1).padStart(2, "0")}.png`);
  }
}
console.log(`\nindex: ${dir}/index.html`);
