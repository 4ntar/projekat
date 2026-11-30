// Median Lighthouse scores and lab metrics per URL from `.lighthouseci/lhr-*.json` (after `lhci collect`).
//   node scripts/lighthouse-summary.mjs
import { readdirSync, readFileSync } from "node:fs";

const DIR = ".lighthouseci";
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const byUrl = new Map();
for (const file of readdirSync(DIR).filter((f) => f.startsWith("lhr-") && f.endsWith(".json"))) {
  const lhr = JSON.parse(readFileSync(`${DIR}/${file}`, "utf8"));
  const key = new URL(lhr.requestedUrl).pathname;
  const runs = byUrl.get(key) ?? [];
  runs.push(lhr);
  byUrl.set(key, runs);
}
const first = [...byUrl.values()][0]?.[0];
if (!first) throw new Error(`No Lighthouse results in ${DIR}`);
console.log(`Lighthouse ${first.lighthouseVersion}, ${first.configSettings.formFactor}, throttling: ${first.configSettings.throttlingMethod}, ${byUrl.size} pages × ${[...byUrl.values()][0].length} runs (median).\n`);
console.log("| Page | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | SI |\n|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
for (const [path, runs] of byUrl) {
  const score = (id) => Math.round(median(runs.map((r) => (r.categories[id]?.score ?? 0) * 100)));
  const metric = (id) => median(runs.map((r) => r.audits[id]?.numericValue ?? Number.NaN));
  const s = (ms) => `${(ms / 1000).toFixed(1)} s`;
  console.log(
    `| \`${path}\` | ${score("performance")} | ${score("accessibility")} | ${score("best-practices")} | ${score("seo")} | ${s(metric("first-contentful-paint"))} | ${s(metric("largest-contentful-paint"))} | ${Math.round(metric("total-blocking-time"))} ms | ${metric("cumulative-layout-shift").toFixed(3)} | ${s(metric("speed-index"))} |`,
  );
}
