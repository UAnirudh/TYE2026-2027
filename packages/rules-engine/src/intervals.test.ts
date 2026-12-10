import { describe, expect, it } from "vitest";
import {
  combineIntervalDecisions,
  compareInterval,
  intervalFromFact,
  isConclusive,
  isValidInterval,
  mostSevereDecision,
  type VerifiedInterval,
} from "./intervals";
import type { Fact } from "./types";

function interval(overrides: Partial<VerifiedInterval> = {}): VerifiedInterval {
  return { low: 0, high: 10, verification: "verified", evidence: ["dver_plan:1"], ...overrides };
}

describe("compareInterval", () => {
  it("decides at least when the whole interval is above the threshold", () => {
    const result = compareInterval(interval({ low: 6, high: 9 }), "gte", 5, "doc.setback_ft");
    expect(result.decision).toBe("entirely_true");
    expect(result.resolvingFact).toBeNull();
    expect(result.reason).toContain("[6, 9]");
  });

  it("rejects at least when the whole interval is below the threshold", () => {
    expect(compareInterval(interval({ low: 2, high: 4 }), "gte", 5, "doc.setback_ft").decision).toBe(
      "entirely_false",
    );
  });

  it("reports overlap when the interval crosses an at-least threshold", () => {
    const result = compareInterval(interval({ low: 4, high: 6 }), "gte", 5, "doc.setback_ft");
    expect(result.decision).toBe("overlaps_threshold");
    expect(result.resolvingFact).toContain("doc.setback_ft");
  });

  it("treats a point interval on the threshold as overlapping for a strict comparison", () => {
    expect(compareInterval(interval({ low: 5, high: 5 }), "gt", 5, "doc.setback_ft").decision).toBe(
      "entirely_false",
    );
    expect(compareInterval(interval({ low: 5, high: 6 }), "gt", 5, "doc.setback_ft").decision).toBe(
      "overlaps_threshold",
    );
    expect(compareInterval(interval({ low: 6, high: 6 }), "gt", 5, "doc.setback_ft").decision).toBe(
      "entirely_true",
    );
  });

  it("reverses the bounds logic for less-than comparisons", () => {
    expect(compareInterval(interval({ low: 1, high: 4 }), "lt", 5, "doc.height_ft").decision).toBe(
      "entirely_true",
    );
    expect(compareInterval(interval({ low: 6, high: 9 }), "lt", 5, "doc.height_ft").decision).toBe(
      "entirely_false",
    );
    expect(compareInterval(interval({ low: 4, high: 6 }), "lte", 5, "doc.height_ft").decision).toBe(
      "overlaps_threshold",
    );
  });

  it("treats an exclusive low at the threshold as entirely true for at-least", () => {
    // Every value in (5, 8] is at least 5.
    const result = compareInterval(
      interval({ low: 5, high: 8, lowInclusive: false }),
      "gte",
      5,
      "doc.setback_ft",
    );
    expect(result.decision).toBe("entirely_true");
  });

  it("refuses to decide with an unverified interval", () => {
    const result = compareInterval(interval({ verification: "inferred" }), "gte", 5, "doc.setback_ft");
    expect(result.decision).toBe("insufficient_information");
    expect(result.reason).toContain("inferred");
  });

  it("refuses to decide without an evidence pointer", () => {
    expect(compareInterval(interval({ evidence: [] }), "gte", 5, "doc.setback_ft").decision).toBe(
      "insufficient_information",
    );
  });

  it("rejects malformed intervals instead of guessing", () => {
    expect(compareInterval(interval({ low: 9, high: 1 }), "gte", 5, "doc.setback_ft").decision).toBe(
      "invalid_interval",
    );
    expect(compareInterval(interval({ low: Number.NaN, high: 1 }), "gte", 5, "doc.setback_ft").decision).toBe(
      "invalid_interval",
    );
    expect(isValidInterval(interval({ low: 1, high: 9 }))).toBe(true);
  });
});

describe("combineIntervalDecisions", () => {
  it("decides a conjunction only when every part is true", () => {
    expect(combineIntervalDecisions(["entirely_true", "entirely_true"], "all")).toBe("entirely_true");
    expect(combineIntervalDecisions(["entirely_true", "overlaps_threshold"], "all")).toBe("overlaps_threshold");
    expect(combineIntervalDecisions(["entirely_true", "insufficient_information"], "all")).toBe(
      "insufficient_information",
    );
    expect(combineIntervalDecisions(["entirely_true", "entirely_false"], "all")).toBe("entirely_false");
  });

  it("decides a disjunction when any part is true", () => {
    expect(combineIntervalDecisions(["entirely_false", "entirely_true"], "any")).toBe("entirely_true");
    expect(combineIntervalDecisions(["entirely_false", "entirely_false"], "any")).toBe("entirely_false");
    expect(combineIntervalDecisions(["entirely_false", "insufficient_information"], "any")).toBe(
      "insufficient_information",
    );
    expect(combineIntervalDecisions(["overlaps_threshold", "entirely_false"], "any")).toBe("overlaps_threshold");
  });

  it("never turns an empty set or invalid member into a decision", () => {
    expect(combineIntervalDecisions([], "all")).toBe("insufficient_information");
    expect(combineIntervalDecisions(["entirely_true", "invalid_interval"], "any")).toBe("invalid_interval");
  });

  it("reports the most severe decision first", () => {
    expect(mostSevereDecision(["entirely_true", "overlaps_threshold", "insufficient_information"])).toBe(
      "insufficient_information",
    );
    expect(isConclusive("entirely_false")).toBe(true);
    expect(isConclusive("overlaps_threshold")).toBe(false);
  });
});

describe("intervalFromFact", () => {
  function fact(overrides: Partial<Fact> = {}): Fact {
    return {
      key: "doc.front_setback_ft",
      label: "Front setback",
      value: 6,
      unit: "ft",
      source: "document",
      confidence: "verified",
      documentVersionId: "dver_plan",
      pageNo: 1,
      ...overrides,
    };
  }

  it("builds a point interval with an evidence pointer from a verified fact", () => {
    const result = intervalFromFact(fact());
    expect(result).toEqual({
      low: 6,
      high: 6,
      verification: "verified",
      unit: "ft",
      evidence: ["dver_plan:1"],
    });
    expect(compareInterval(result as VerifiedInterval, "gte", 5, "doc.front_setback_ft").decision).toBe(
      "entirely_true",
    );
  });

  it("returns null for a declared or unlocated fact", () => {
    expect(intervalFromFact(fact({ confidence: "declared" }))).toBeNull();
    expect(intervalFromFact(fact({ documentVersionId: undefined }))).toBeNull();
    expect(intervalFromFact(fact({ value: "6" }))).toBeNull();
  });
});
