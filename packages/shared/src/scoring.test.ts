import { describe, expect, it } from "vitest";
import type { AssessedSeverity } from "./enums";
import { MAX_AGE_POINTS, MAX_SUPPORT_POINTS, priorityScore, SEVERITY_BAND } from "./scoring";

const NOW = new Date("2026-11-29T12:00:00Z");
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);

// Small deterministic PRNG (mulberry32) so the property test is reproducible.
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("priorityScore (AC-PRIO-01)", () => {
  it("scales support logarithmically and caps it", () => {
    const base = { severity: "LOW" as const, categoryDefaultSeverity: "LOW" as const, createdAt: NOW, now: NOW, downvotes: 0 };
    expect(priorityScore({ ...base, upvotes: 0 }).supportPoints).toBe(0);
    expect(priorityScore({ ...base, upvotes: 1 }).supportPoints).toBe(3);
    expect(priorityScore({ ...base, upvotes: 9 }).supportPoints).toBe(10);
    expect(priorityScore({ ...base, upvotes: 99 }).supportPoints).toBe(20);
    expect(priorityScore({ ...base, upvotes: 999 }).supportPoints).toBe(MAX_SUPPORT_POINTS);
    expect(priorityScore({ ...base, upvotes: 5000 }).supportPoints).toBe(MAX_SUPPORT_POINTS);
  });

  it("never lets downvotes push support below zero", () => {
    const r = priorityScore({ severity: "LOW", categoryDefaultSeverity: "LOW", createdAt: NOW, now: NOW, upvotes: 2, downvotes: 50 });
    expect(r.supportPoints).toBe(0);
  });

  it("uses the category default severity until staff assess the report", () => {
    const r = priorityScore({ severity: "UNASSESSED", categoryDefaultSeverity: "HIGH", createdAt: NOW, now: NOW, upvotes: 0, downvotes: 0 });
    expect(r).toMatchObject({ severityEffective: "HIGH", severityFromCategory: true, band: SEVERITY_BAND.HIGH });
  });

  it("caps age points", () => {
    const r = priorityScore({ severity: "LOW", categoryDefaultSeverity: "LOW", createdAt: daysAgo(400), now: NOW, upvotes: 0, downvotes: 0 });
    expect(r.agePoints).toBe(MAX_AGE_POINTS);
  });

  it("property: a more severe band always outranks a less severe one", () => {
    const order: AssessedSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
    const rand = prng(42);
    for (let i = 0; i < 2000; i++) {
      const lowerIdx = Math.floor(rand() * 3);
      const higherIdx = lowerIdx + 1 + Math.floor(rand() * (3 - lowerIdx));
      // The less severe report gets the most favourable modifiers possible...
      const popular = priorityScore({
        severity: order[lowerIdx]!, categoryDefaultSeverity: "LOW",
        createdAt: daysAgo(365), now: NOW, upvotes: 100_000, downvotes: 0,
      });
      // ...and the more severe one gets random, possibly zero, modifiers.
      const dangerous = priorityScore({
        severity: order[higherIdx]!, categoryDefaultSeverity: "LOW",
        createdAt: daysAgo(Math.floor(rand() * 3)), now: NOW,
        upvotes: Math.floor(rand() * 3), downvotes: Math.floor(rand() * 10),
      });
      expect(dangerous.score).toBeGreaterThan(popular.score);
    }
  });
});
