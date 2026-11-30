// Lighthouse CI baselines (NFR-PERF-01, docs/PERFORMANCE.md). Runs against the e2e stack
// (`node scripts/e2e-stack.mjs`): a production build with local test tiles and the seeded e2e database.
// Lighthouse's default mobile preset (simulated slow 4G, 4x CPU slowdown), 3 runs per page, median.
//   LH_REPORT=<report number> npx lhci collect && npx lhci upload
const base = process.env.LH_BASE_URL ?? "http://localhost:4174";
const report = process.env.LH_REPORT ?? "1";

module.exports = {
  ci: {
    collect: {
      url: [`${base}/`, `${base}/sarajevo`, `${base}/sarajevo/mapa`, `${base}/prijave/${report}`, `${base}/sarajevo/analitika`],
      numberOfRuns: 3,
      settings: {
        chromeFlags: "--headless=new --no-first-run --no-default-browser-check",
        // Seeded e2e data: the page must not be redirected to a login.
        disableStorageReset: false,
      },
    },
    upload: { target: "filesystem", outputDir: "./artifacts/lighthouse" },
  },
};
