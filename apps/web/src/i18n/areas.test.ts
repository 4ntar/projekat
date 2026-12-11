// The catalogue split (docs/PERFORMANCE.md §1): an area module's strings load only with the code that imports
// it. A file that used an area's keys without importing the area would show raw keys whenever it rendered
// before something else had loaded that area, so every such file imports the area itself.
import { describe, expect, it } from "vitest";
import { bs } from "./bs";
import i18n from "./index";

// Every source file's text, through Vite (the tests run in jsdom, where there is no file URL to read from).
const sources = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });
const areas = import.meta.glob<Record<string, unknown>>(["./areas/*.ts", "!./areas/*.test.ts"], { eager: true });
const areaName = (path: string) => path.replace(/^\.\/areas\/(.+)\.ts$/, "$1");
const AREAS = Object.keys(areas).map(areaName);

describe("i18n catalogue split (docs/PERFORMANCE.md §1)", () => {
  it("T-I18N-01 every file that uses an area's keys imports that area's strings itself", () => {
    expect(AREAS.length).toBeGreaterThan(0);
    const missing: string[] = [];
    const files = Object.entries(sources).filter(([path]) => !path.startsWith("./") && !path.startsWith("../i18n/"));
    expect(files.length).toBeGreaterThan(100);
    for (const [file, text] of files) {
      for (const ns of AREAS) {
        if (new RegExp(`["'\`]${ns}\\.[a-zA-Z]`).test(text) && !text.includes(`import "@/i18n/areas/${ns}";`)) {
          missing.push(`${file} uses ${ns}.* without importing @/i18n/areas/${ns}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("T-I18N-02 each area module adds exactly its own namespace, which the core does not carry", () => {
    for (const [path, mod] of Object.entries(areas)) {
      const ns = areaName(path);
      expect(Object.keys(mod), path).toEqual([ns]);
      expect(Object.keys(bs), path).not.toContain(ns);
      expect(i18n.getResource("bs", "translation", ns), path).toEqual(mod[ns]);
    }
  });
});
