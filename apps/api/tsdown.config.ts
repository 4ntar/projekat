// Production bundle: ESM entries with workspace sources (@mojgrad/shared) and the Prisma-generated
// client inlined. node_modules stay external.
//   server   the API (src/server.ts)
//   seed     the demo seed, for the hosted demo's first start (prisma/seed/index.ts)
//   prepare  runtime role, migrations and seed before the API starts (scripts/prepare-production.ts)
import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { server: "src/server.ts", seed: "prisma/seed/index.ts", prepare: "scripts/prepare-production.ts" },
  format: "esm",
  platform: "node",
  target: "node24",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  dts: false,
  deps: { alwaysBundle: [/^@mojgrad\//] },
});
