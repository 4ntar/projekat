// Production bundle: one ESM entry with workspace sources (@mojgrad/shared) and the
// Prisma-generated client inlined. node_modules stay external.
import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { server: "src/server.ts" },
  format: "esm",
  platform: "node",
  target: "node24",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  dts: false,
  deps: { alwaysBundle: [/^@mojgrad\//] },
});
