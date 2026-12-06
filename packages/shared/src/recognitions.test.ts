import { describe, expect, it } from "vitest";
import { earnedRecognitions, RECOGNITION_KEYS, type RecognitionFacts, type RecognitionKey } from "./recognitions";

const NONE: RecognitionFacts = { acceptedReports: 0, resolvedReports: 0, refusedReports: 0, checkedReports: 0, completedInitiatives: 0 };
const keys = (facts: Partial<RecognitionFacts>): RecognitionKey[] => earnedRecognitions({ ...NONE, ...facts }).map((r) => r.key);
const has = (facts: Partial<RecognitionFacts>, key: RecognitionKey) => keys(facts).includes(key);

describe("recognitions (T-REC-01)", () => {
  it("earns nothing without facts", () => {
    expect(earnedRecognitions(NONE)).toEqual([]);
  });

  it("„Prvi korak“ needs one accepted report; refused ones do not count", () => {
    expect(has({ acceptedReports: 1 }, "FIRST_STEP")).toBe(true);
    expect(has({ refusedReports: 4 }, "FIRST_STEP")).toBe(false);
  });

  it("„Riješeno uz tvoju pomoć“ has levels at 1, 5 and 20 resolved reports and reports the highest one reached", () => {
    const level = (resolvedReports: number) => earnedRecognitions({ ...NONE, resolvedReports }).find((r) => r.key === "RESOLVED_WITH_YOU")?.level ?? null;
    expect([0, 1, 4, 5, 19, 20, 75].map(level)).toEqual([null, 1, 1, 5, 5, 20, 20]);
  });

  it("„Pouzdan izvor“ needs 5 accepted reports and at most one in five reviewed reports refused", () => {
    expect(has({ acceptedReports: 4 }, "RELIABLE_SOURCE")).toBe(false);
    expect(has({ acceptedReports: 5 }, "RELIABLE_SOURCE")).toBe(true);
    expect(has({ acceptedReports: 5, refusedReports: 1 }, "RELIABLE_SOURCE")).toBe(true); // 1 of 6
    expect(has({ acceptedReports: 5, refusedReports: 2 }, "RELIABLE_SOURCE")).toBe(false); // 2 of 7
    expect(has({ acceptedReports: 8, refusedReports: 2 }, "RELIABLE_SOURCE")).toBe(true); // exactly 1 in 5
    expect(has({ acceptedReports: 8, refusedReports: 3 }, "RELIABLE_SOURCE")).toBe(false);
    // Volume alone earns nothing: many refused reports never add up to reliability.
    expect(has({ acceptedReports: 40, refusedReports: 11 }, "RELIABLE_SOURCE")).toBe(false);
  });

  it("„Provjerivač“ needs accepted feedback on 3 different reports", () => {
    expect(has({ checkedReports: 2 }, "VERIFIER")).toBe(false);
    expect(has({ checkedReports: 3 }, "VERIFIER")).toBe(true);
  });

  it("„Organizator“ needs one completed initiative", () => {
    expect(has({ completedInitiatives: 0 }, "ORGANIZER")).toBe(false);
    expect(has({ completedInitiatives: 1 }, "ORGANIZER")).toBe(true);
  });

  it("lists everything earned in display order, with a level only on the resolved recognition", () => {
    const all = earnedRecognitions({ acceptedReports: 30, resolvedReports: 22, refusedReports: 2, checkedReports: 4, completedInitiatives: 2 });
    expect(all.map((r) => r.key)).toEqual([...RECOGNITION_KEYS]);
    expect(all.filter((r) => r.level !== null)).toEqual([{ key: "RESOLVED_WITH_YOU", level: 20 }]);
  });
});
