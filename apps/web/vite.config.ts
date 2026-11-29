import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const apiProxy = {
  // Same-origin in development too: the browser talks to :5173 only (docs/SECURITY.md §4).
  "/api": { target: "http://localhost:4000", changeOrigin: false },
  "/media": { target: "http://localhost:4000", changeOrigin: false },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: fileURLToPath(new URL("../..", import.meta.url)),
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { port: 5173, strictPort: true, proxy: apiProxy },
  preview: { port: 4173, strictPort: true, proxy: apiProxy },
  build: {
    target: "es2022",
    sourcemap: true,
    // No inline polyfill script, so the CSP can stay script-src 'self'.
    modulePreload: { polyfill: false },
  },
});
