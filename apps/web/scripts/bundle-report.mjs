// Route bundle sizes (gzip, level 9) from the Vite build manifest, compared with the budgets in
// docs/ARCHITECTURE.md §8.8. Run after `npm run build -w @mojgrad/web`:
//   node apps/web/scripts/bundle-report.mjs [--strict]     (--strict exits 1 when a budget is exceeded)
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const DIST = new URL("../dist/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL(".vite/manifest.json", DIST), "utf8"));
const kb = (bytes) => bytes / 1000;
const sizeCache = new Map();
const gz = (file) => {
  if (!sizeCache.has(file)) sizeCache.set(file, gzipSync(readFileSync(new URL(file, DIST)), { level: 9 }).length);
  return sizeCache.get(file);
};

/** Manifest keys a chunk needs before it can run: itself plus its static imports, transitively. */
function closure(key, seen = new Set()) {
  if (seen.has(key) || !manifest[key]) return seen;
  seen.add(key);
  for (const dep of manifest[key].imports ?? []) closure(dep, seen);
  return seen;
}
const jsBytes = (keys) => [...keys].reduce((n, k) => n + gz(manifest[k].file), 0);
const cssFiles = (keys) => new Set([...keys].flatMap((k) => manifest[k].css ?? []));
const cssBytes = (files) => [...files].reduce((n, f) => n + gz(f), 0);

const entry = closure("index.html");
const entryCss = cssFiles(entry);
/** Extra JS/CSS a lazy route adds on top of the entry. */
function extra(key) {
  const keys = new Set([...closure(key)].filter((k) => !entry.has(k)));
  const css = new Set([...cssFiles(keys)].filter((f) => !entryCss.has(f)));
  return { js: jsBytes(keys), css: cssBytes(css) };
}

const ROUTES = {
  home: "src/features/home/CityHomePage.tsx",
  map: "src/features/map/MapPage.tsx",
  analytics: "src/features/analytics/AnalyticsPage.tsx",
  command: "src/features/workspace/CommandCentre.tsx",
};
const home = extra(ROUTES.home);
const map = extra(ROUTES.map);
const analytics = extra(ROUTES.analytics);
const command = extra(ROUTES.command);
const allCss = cssBytes(new Set(Object.values(manifest).flatMap((c) => c.css ?? [])));

const rows = [
  ["Entry JS + home route (`/:city`)", jsBytes(entry) + home.js, 200],
  ["Map route, extra JS + CSS", map.js + map.css, 90],
  ["Analytics route, extra JS + CSS", analytics.js + analytics.css, 130],
  ["Workspace command centre (`/radni-prostor`), extra JS + CSS", command.js + command.css, 75],
  ["CSS total (all files)", allCss, 35],
];
let over = 0;
console.log("| Budget item | Measured (gzip) | Budget | Status |\n|---|---:|---:|---|");
for (const [label, bytes, budget] of rows) {
  const ok = kb(bytes) <= budget;
  if (!ok) over++;
  console.log(`| ${label} | ${kb(bytes).toFixed(1)} kB | ${budget} kB | ${ok ? "within" : "**over**"} |`);
}
console.log(`\nEntry alone: ${kb(jsBytes(entry)).toFixed(1)} kB JS + ${kb(cssBytes(entryCss)).toFixed(1)} kB CSS.`);
console.log("\nLargest lazy routes (extra JS + CSS over the entry):");
const lazy = Object.entries(manifest)
  .filter(([, c]) => c.isDynamicEntry && c.src?.startsWith("src/"))
  .map(([k, c]) => [c.src, extra(k)])
  .sort((a, b) => b[1].js + b[1].css - (a[1].js + a[1].css))
  .slice(0, 10);
for (const [src, s] of lazy) console.log(`  ${kb(s.js + s.css).toFixed(1).padStart(6)} kB  ${src}`);
if (process.argv.includes("--strict") && over > 0) process.exit(1);
