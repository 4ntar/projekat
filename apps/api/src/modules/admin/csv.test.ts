import { describe, expect, it } from "vitest";
import { csvCell } from "./admin.routes.ts";

describe("CSV export cells (T-SEC-CSV)", () => {
  it("prefixes formula-like values so spreadsheets do not execute them", () => {
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell("+1+1")).toBe(`"'+1+1"`);
    expect(csvCell("-2")).toBe(`"'-2"`);
    expect(csvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
  });

  it("quotes text, doubles quotes and serialises objects", () => {
    expect(csvCell('Rekla je "ne"')).toBe(`"Rekla je ""ne"""`);
    expect(csvCell(null)).toBe(`""`);
    expect(csvCell({ a: 1 })).toBe(`"{""a"":1}"`);
  });
});
