// Traces the owner's drawing of the brand mark (white on transparent, ADR 025) into one SVG path on the
// 32-unit tile grid and writes it to src/components/brand/mark-path.ts, which Logo.tsx and
// generate-icons.mjs both read. Then it measures how far the traced outline strays from the drawing's and
// fails above MAX_DEVIATION. After replacing apps/web/brand/mark-source.webp, run from the repo root:
//   node apps/web/scripts/trace-mark.mjs && node apps/web/scripts/generate-icons.mjs
// (sharp comes from the API workspace.)
//
// Method: the outline at half opacity (marching squares, sub-pixel), split at corners (a turn of 15° or
// more across 5 px either side), straight runs as lines through their least-squares fit, everything else
// as cubic Béziers within 0.45 px (Schneider, "An algorithm for automatically fitting digitized curves",
// Graphics Gems, 1990).
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SOURCE = fileURLToPath(new URL("../brand/mark-source.webp", import.meta.url));
const OUT = new URL("../src/components/brand/mark-path.ts", import.meta.url);
const GLYPH_HEIGHT = 24; // grid units: the mark spans y 4 → 28, centred on the 32-unit tile
const LEVEL = 0.5; // opacity of the traced edge
const TOLERANCE = 0.45; // source pixels, per fitted curve
const CORNER_TURN = 15; // degrees
const CORNER_SPAN = 5; // source pixels either side
const MAX_DEVIATION = 0.6; // source pixels, for the whole outline

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const len = (a) => Math.hypot(a[0], a[1]);
const norm = (a) => {
  const l = len(a);
  return l === 0 ? [0, 0] : [a[0] / l, a[1] / l];
};

// ---- The outline: closed loops of sub-pixel points at half opacity ----
function outline(data, width, height) {
  const alpha = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : data[(y * width + x) * 4 + 3] / 255);
  const inside = (v) => v >= LEVEL;
  const points = new Map(); // edge id → point; samples sit at pixel centres
  const touching = new Map(); // edge id → segment indices
  const segments = [];
  const crossing = (x, y, horizontal) => {
    const id = `${horizontal ? "h" : "v"}${x},${y}`;
    if (!points.has(id)) {
      const v0 = alpha(x, y);
      const t = (LEVEL - v0) / ((horizontal ? alpha(x + 1, y) : alpha(x, y + 1)) - v0);
      points.set(id, horizontal ? [x + 0.5 + t, y + 0.5] : [x + 0.5, y + 0.5 + t]);
    }
    return id;
  };
  const link = (a, b) => {
    for (const id of [a, b]) {
      if (!touching.has(id)) touching.set(id, []);
      touching.get(id).push(segments.length);
    }
    segments.push([a, b]);
  };
  for (let y = -1; y < height; y++) {
    for (let x = -1; x < width; x++) {
      const v = [alpha(x, y), alpha(x + 1, y), alpha(x + 1, y + 1), alpha(x, y + 1)]; // tl tr br bl
      const s = v.map(inside);
      const top = s[0] !== s[1] ? crossing(x, y, true) : null;
      const right = s[1] !== s[2] ? crossing(x + 1, y, false) : null;
      const bottom = s[3] !== s[2] ? crossing(x, y + 1, true) : null;
      const left = s[0] !== s[3] ? crossing(x, y, false) : null;
      const edges = [top, right, bottom, left].filter(Boolean);
      if (edges.length === 2) link(edges[0], edges[1]);
      if (edges.length === 4) {
        // Saddle: cut off the corners whose side differs from the cell's centre.
        const centre = inside((v[0] + v[1] + v[2] + v[3]) / 4);
        if (s[0] !== centre) link(top, left);
        if (s[1] !== centre) link(top, right);
        if (s[2] !== centre) link(right, bottom);
        if (s[3] !== centre) link(bottom, left);
      }
    }
  }
  const used = new Uint8Array(segments.length);
  const loops = [];
  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const ids = [segments[i][0]];
    let at = segments[i][1];
    while (at !== ids[0]) {
      ids.push(at);
      const next = touching.get(at).find((j) => !used[j]);
      if (next === undefined) break;
      used[next] = 1;
      at = segments[next][0] === at ? segments[next][1] : segments[next][0];
    }
    const pts = ids.map((id) => points.get(id));
    let area = 0;
    pts.forEach((a, k) => {
      const b = pts[(k + 1) % pts.length];
      area += (a[0] * b[1] - b[0] * a[1]) / 2;
    });
    if (Math.abs(area) >= 30) loops.push(pts); // drops compression specks
  }
  return loops;
}

// ---- Corners: local maxima of the turn across CORNER_SPAN either side ----
function stepAlong(pts, i, distance, dir) {
  const n = pts.length;
  let walked = 0;
  let j = i;
  while (walked < distance) {
    const k = (j + dir + n) % n;
    walked += len(sub(pts[k], pts[j]));
    j = k;
    if (j === i) break;
  }
  return j;
}
function corners(pts) {
  const turn = pts.map((p, i) => {
    const a = norm(sub(p, pts[stepAlong(pts, i, CORNER_SPAN, -1)]));
    const b = norm(sub(pts[stepAlong(pts, i, CORNER_SPAN, 1)], p));
    return (Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180) / Math.PI;
  });
  const n = pts.length;
  return turn.flatMap((t, i) => {
    if (t < CORNER_TURN) return [];
    for (const dir of [-1, 1]) {
      let walked = 0;
      let j = i;
      while (walked < CORNER_SPAN) {
        const k = (j + dir + n) % n;
        walked += len(sub(pts[k], pts[j]));
        j = k;
        if (turn[j] > t || (turn[j] === t && j < i)) return [];
      }
    }
    return [i];
  });
}

// ---- Lines ----
function lineFit(pts) {
  // Total least squares through the run, away from the rounded corners at its ends.
  const inner = pts.filter((p) => len(sub(p, pts[0])) > 1.6 && len(sub(p, pts[pts.length - 1])) > 1.6);
  const use = inner.length >= 2 ? inner : pts;
  const m = mul(use.reduce((acc, p) => add(acc, p), [0, 0]), 1 / use.length);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of use) {
    const d = sub(p, m);
    sxx += d[0] * d[0];
    sxy += d[0] * d[1];
    syy += d[1] * d[1];
  }
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return { p: m, d: [Math.cos(theta), Math.sin(theta)] };
}
const offLine = (l, p) => Math.abs((p[0] - l.p[0]) * l.d[1] - (p[1] - l.p[1]) * l.d[0]);
function straight(pts) {
  const a = pts[0];
  const b = pts[pts.length - 1];
  if (len(sub(b, a)) < 8) return null;
  const inner = pts.filter((p) => len(sub(p, a)) > 2.5 && len(sub(p, b)) > 2.5);
  if (inner.length < 3) return null;
  const l = lineFit(pts);
  return inner.every((p) => offLine(l, p) < 0.35) ? l : null;
}
function intersect(l1, l2) {
  const den = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0];
  if (Math.abs(den) < 1e-3) return null;
  const w = sub(l2.p, l1.p);
  return add(l1.p, mul(l1.d, (w[0] * l2.d[1] - w[1] * l2.d[0]) / den));
}
const project = (l, p) => add(l.p, mul(l.d, dot(sub(p, l.p), l.d)));

// ---- Cubic Béziers (Schneider) ----
const bezier = (b, t) => {
  const m = 1 - t;
  return add(add(mul(b[0], m * m * m), mul(b[1], 3 * m * m * t)), add(mul(b[2], 3 * m * t * t), mul(b[3], t * t * t)));
};
const bezierD1 = (b, t) => {
  const m = 1 - t;
  return add(add(mul(sub(b[1], b[0]), 3 * m * m), mul(sub(b[2], b[1]), 6 * m * t)), mul(sub(b[3], b[2]), 3 * t * t));
};
const bezierD2 = (b, t) => add(mul(add(sub(b[2], mul(b[1], 2)), b[0]), 6 * (1 - t)), mul(add(sub(b[3], mul(b[2], 2)), b[1]), 6 * t));
function chordParameters(pts) {
  const u = [0];
  for (let i = 1; i < pts.length; i++) u.push(u[i - 1] + len(sub(pts[i], pts[i - 1])));
  return u.map((v) => v / u[u.length - 1]);
}
function leastSquares(pts, u, t1, t2) {
  const first = pts[0];
  const last = pts[pts.length - 1];
  let c00 = 0;
  let c01 = 0;
  let c11 = 0;
  let x0 = 0;
  let x1 = 0;
  pts.forEach((p, i) => {
    const t = u[i];
    const m = 1 - t;
    const a1 = mul(t1, 3 * m * m * t);
    const a2 = mul(t2, 3 * m * t * t);
    c00 += dot(a1, a1);
    c01 += dot(a1, a2);
    c11 += dot(a2, a2);
    const rest = sub(p, add(mul(first, m * m * m + 3 * m * m * t), mul(last, 3 * m * t * t + t * t * t)));
    x0 += dot(a1, rest);
    x1 += dot(a2, rest);
  });
  const det = c00 * c11 - c01 * c01;
  let alpha1 = Math.abs(det) > 1e-12 ? (x0 * c11 - x1 * c01) / det : 0;
  let alpha2 = Math.abs(det) > 1e-12 ? (c00 * x1 - c01 * x0) / det : 0;
  const chord = len(sub(last, first));
  if (alpha1 < 1e-6 * chord || alpha2 < 1e-6 * chord) alpha1 = alpha2 = chord / 3;
  return [first, add(first, mul(t1, alpha1)), add(last, mul(t2, alpha2)), last];
}
function worstPoint(pts, b, u) {
  let worst = 0;
  let at = Math.floor(pts.length / 2);
  for (let i = 1; i < pts.length - 1; i++) {
    const d = len(sub(bezier(b, u[i]), pts[i]));
    if (d > worst) [worst, at] = [d, i];
  }
  return [worst, at];
}
function newton(b, p, t) {
  const d = sub(bezier(b, t), p);
  const d1 = bezierD1(b, t);
  const den = dot(d1, d1) + dot(d, bezierD2(b, t));
  return Math.abs(den) < 1e-12 ? t : Math.min(1, Math.max(0, t - dot(d, d1) / den));
}
/** Unit vector from pts[i] towards the point `distance` px away in direction `dir` (±1). */
function tangent(pts, i, dir, distance = 3.5) {
  let j = i;
  while (j + dir >= 0 && j + dir < pts.length && len(sub(pts[j], pts[i])) < distance) j += dir;
  return norm(sub(pts[j], pts[i]));
}
function fitCubics(pts, t1, t2, out) {
  if (pts.length === 2) {
    const third = len(sub(pts[1], pts[0])) / 3;
    out.push([pts[0], add(pts[0], mul(t1, third)), add(pts[1], mul(t2, third)), pts[1]]);
    return;
  }
  let u = chordParameters(pts);
  let b = leastSquares(pts, u, t1, t2);
  let [error, split] = worstPoint(pts, b, u);
  for (let round = 0; error >= TOLERANCE && error < TOLERANCE * 6 && round < 30; round++) {
    u = u.map((t, i) => newton(b, pts[i], t));
    b = leastSquares(pts, u, t1, t2);
    [error, split] = worstPoint(pts, b, u);
  }
  if (error < TOLERANCE) {
    out.push(b);
    return;
  }
  split = Math.min(pts.length - 2, Math.max(1, split));
  const centre = norm(sub(tangent(pts, split, -1, 2.5), tangent(pts, split, 1, 2.5)));
  fitCubics(pts.slice(0, split + 1), t1, centre, out);
  fitCubics(pts.slice(split), mul(centre, -1), t2, out);
}

// ---- Trace ----
const { data, info } = await sharp(SOURCE).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const loops = outline(data, info.width, info.height);
const all = loops.flat();
const minX = Math.min(...all.map((p) => p[0]));
const maxX = Math.max(...all.map((p) => p[0]));
const minY = Math.min(...all.map((p) => p[1]));
const maxY = Math.max(...all.map((p) => p[1]));
const scale = GLYPH_HEIGHT / (maxY - minY);
const centre = [(minX + maxX) / 2, (minY + maxY) / 2];
const grid = (p) => add([16, 16], mul(sub(p, centre), scale));
const num = (v) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return (s === "-0" ? "0" : s).replace(/^(-?)0\./, "$1.");
};
const xy = (p) => grid(p).map(num).join(" ");

let d = "";
const traced = []; // [kind, points] in source pixels, for the deviation check
for (const P of loops) {
  const n = P.length;
  const found = corners(P);
  const starts = found.length > 0 ? found : [0];
  const pieces = starts.map((c, k) => {
    const end = starts[(k + 1) % starts.length];
    const pts = [];
    for (let i = c; ; i = (i + 1) % n) {
      pts.push(P[i]);
      if (i === end && pts.length > 1) break;
    }
    return { pts, line: found.length > 0 ? straight(pts) : null };
  });
  // Corners between straight runs sit where the runs' lines meet; a run next to a curve keeps its line.
  const at = starts.map((c, k) => {
    const before = pieces[(k - 1 + pieces.length) % pieces.length].line;
    const after = pieces[k].line;
    if (before && after) return intersect(before, after) ?? P[c];
    if (before ?? after) return project(before ?? after, P[c]);
    return P[c];
  });
  d += `M${xy(at[0])}`;
  pieces.forEach((piece, k) => {
    const a = at[k];
    const b = at[(k + 1) % at.length];
    if (piece.line) {
      traced.push(["L", [a, b]]);
      if (k < pieces.length - 1) d += `L${xy(b)}`;
      return;
    }
    const pts = [a, ...piece.pts.slice(1, -1), b];
    const smooth = found.length === 0;
    const t1 = smooth ? norm(sub(pts[1], pts[pts.length - 2])) : tangent(pts, 0, 1);
    const t2 = smooth ? mul(t1, -1) : tangent(pts, pts.length - 1, -1);
    const cubics = [];
    fitCubics(pts, t1, t2, cubics);
    for (const c of cubics) {
      traced.push(["C", c]);
      d += `C${xy(c[1])} ${xy(c[2])} ${xy(c[3])}`;
    }
  });
  d += "Z";
}

// ---- Deviation: each outline point of the drawing to the nearest point of the traced outline ----
const CELL = 8;
const buckets = new Map();
for (const [kind, c] of traced) {
  const steps = kind === "L" ? Math.ceil(len(sub(c[1], c[0])) * 4) : 2000;
  for (let i = 0; i <= steps; i++) {
    const p = kind === "L" ? add(c[0], mul(sub(c[1], c[0]), i / steps)) : bezier(c, i / steps);
    const key = `${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(p);
  }
}
const deviations = all
  .map((p) => {
    let best = Infinity;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const q of buckets.get(`${Math.floor(p[0] / CELL) + dx},${Math.floor(p[1] / CELL) + dy}`) ?? []) best = Math.min(best, len(sub(p, q)));
      }
    }
    return best;
  })
  .sort((a, b) => a - b);
const median = deviations[Math.floor(deviations.length / 2)];
const worst = deviations[deviations.length - 1];

// ---- Area: the path rendered back onto the drawing's canvas ----
const viewBox = [16 - centre[0] * scale, 16 - centre[1] * scale, info.width * scale, info.height * scale].join(" ");
const back = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}" viewBox="${viewBox}"><path fill="#fff" d="${d}"/></svg>`))
  .ensureAlpha()
  .raw()
  .toBuffer();
let area = 0;
let differs = 0;
for (let i = 0; i < info.width * info.height; i++) {
  area += data[i * 4 + 3] / 255;
  differs += Math.abs(data[i * 4 + 3] - back[i * 4 + 3]) / 255;
}

const size = `${info.width} px`;
console.log(`${loops.length} outlines, ${traced.length} segments, ${d.length} characters`);
console.log(`deviation from the drawing at ${size}: median ${median.toFixed(3)} px, max ${worst.toFixed(3)} px`);
console.log(`area that differs: ${((differs / area) * 100).toFixed(2)} %`);
if (worst > MAX_DEVIATION) {
  console.error(`The traced outline strays ${worst.toFixed(3)} px (limit ${MAX_DEVIATION}); mark-path.ts left unchanged.`);
  process.exit(1);
}
await writeFile(
  OUT,
  `// Generated by apps/web/scripts/trace-mark.mjs from apps/web/brand/mark-source.webp, the owner's drawing. Do not edit.\n` +
    `// On the 32-unit tile grid. The outline stays within ${worst.toFixed(2)} px of the drawing's at ${size}.\n` +
    `/** The tree-and-home mark (ADR 025): the crown with the home cut out of it (its window stays), the trunk and the ground line. */\n` +
    `export const MARK_PATH =\n  "${d}";\n`,
);
console.log("mark-path.ts written");
