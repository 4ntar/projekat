import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
  it("merges conflicting Tailwind classes, last one wins", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("ignores falsy values", () => {
    expect(cn("a", false, undefined, null, "b")).toBe("a b");
  });
});

describe("cn with custom type tokens", () => {
  it("keeps the text colour when a custom font-size token is merged in", () => {
    expect(cn("bg-white text-green-900", "h-[52px] px-5 text-body")).toBe("bg-white text-green-900 h-[52px] px-5 text-body");
    expect(cn("text-body", "text-caption")).toBe("text-caption");
  });
});
