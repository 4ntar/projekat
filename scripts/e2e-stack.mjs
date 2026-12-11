// Starts the e2e stack outside Playwright (API :4100 on mojgrad_e2e + production preview :4174 with the
// blank test tiles + the fake Google on 127.0.0.1:4199 + the fake WAQI on 127.0.0.1:4198), e.g. for Lighthouse runs (docs/PERFORMANCE.md). Seed the database first with
// `npx playwright test` (its global setup) or `npm run db:seed` against mojgrad_e2e.
//   node scripts/e2e-stack.mjs [--no-build]       stop with Ctrl+C
import { spawn, spawnSync } from "node:child_process";
import { API_PORT, apiEnv, FAKE_GOOGLE_CLIENT_ID, FAKE_GOOGLE_PORT, FAKE_WAQI_PORT, FAKE_WAQI_TOKEN, TEST_TILE_URL, WEB_PORT } from "../e2e/support/env.ts";

const isWin = process.platform === "win32";
const webEnv = {
  ...process.env,
  MG_PREVIEW_PORT: String(WEB_PORT),
  MG_API_PROXY_TARGET: `http://localhost:${API_PORT}`,
  VITE_MAP_TILE_URL: TEST_TILE_URL,
  VITE_MAP_TILE_ATTRIBUTION: "Testne pločice",
};

if (!process.argv.includes("--no-build")) {
  const build = spawnSync("npm", ["run", "build", "-w", "@mojgrad/web"], { stdio: "inherit", shell: isWin, env: webEnv });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const children = [
  spawn("node", ["e2e/support/fake-google.mjs"], {
    stdio: "inherit",
    env: { ...process.env, FAKE_GOOGLE_PORT: String(FAKE_GOOGLE_PORT), FAKE_GOOGLE_CLIENT_ID },
  }),
  spawn("node", ["e2e/support/fake-waqi.mjs"], {
    stdio: "inherit",
    env: { ...process.env, FAKE_WAQI_PORT: String(FAKE_WAQI_PORT), FAKE_WAQI_TOKEN },
  }),
  spawn("npx", ["tsx", "src/server.ts"], { cwd: "apps/api", stdio: "inherit", shell: isWin, env: { ...process.env, ...apiEnv() } }),
  spawn("npm", ["run", "preview", "-w", "@mojgrad/web", "--", "--bypass-lock"], { stdio: "inherit", shell: isWin, env: webEnv }),
];
const stop = () => {
  for (const child of children) {
    if (child.exitCode !== null || !child.pid) continue;
    if (isWin) spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const child of children) child.on("exit", stop);
