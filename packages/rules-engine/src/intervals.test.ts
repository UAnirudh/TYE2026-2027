import { describe, expect, it } from "vitest";
import {
  combineIntervalDecisions,
  compareInterval,
  intervalFromFact,
  evaluateRuleWithIntervals,
  isConclusive,
  type VerifiedInterval,
} from "./intervals";
import type { ComplianceRule, Fact } from "./types";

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

  it("distinguishes a decided result from an abstention", () => {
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

  it("keeps the recorded range and every evidence pointer", () => {
    const result = intervalFromFact(
      fact({
        bounds: { low: 4, high: 6 },
        evidence: ["dver_site:1", "dver_floor:2"],
      }),
    );
    expect(result).toEqual({
      low: 4,
      high: 6,
      verification: "verified",
      unit: "ft",
      evidence: ["dver_site:1", "dver_floor:2"],
    });
  });

  it("returns null for reversed bounds", () => {
    expect(intervalFromFact(fact({ bounds: { low: 6, high: 4 } }))).toBeNull();
  });
});

describe("evaluateRuleWithIntervals", () => {
  function setbackRule(): ComplianceRule {
    return {
      key: "SETBACK-FRONT",
      name: "Front setback",
      description: "",
      category: "zoning",
      severity: "high",
      requirementKey: "front_setback",
      version: 1,
      logic: {
        requires: ["doc.front_setback_ft"],
        all: [{ fact: "doc.front_setback_ft", op: "gte", value: 5, label: "Front setback" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "The front setback meets the minimum.",
        failMessage: "The front setback is below the minimum.",
      },
    };
  }

  function setbackFact(overrides: Partial<Fact> = {}): Fact {
    return {
      key: "doc.front_setback_ft",
      label: "Front setback",
      value: 6,
      unit: "ft",
      source: "document",
      confidence: "verified",
      documentVersionId: "dver_site",
      pageNo: 1,
      ...overrides,
    };
  }

  it("abstains when the verified range crosses the threshold", () => {
    const result = evaluateRuleWithIntervals(setbackRule(), {
      "doc.front_setback_ft": setbackFact({ bounds: { low: 4, high: 6 }, evidence: ["dver_site:1", "dver_floor:2"] }),
    });
    expect(result.outcome).toBe("unable_to_determine");
    expect(result.checked).toBe(false);
    expect(result.message).toContain("range crosses the rule threshold");
    expect(result.skippedReason).toContain("doc.front_setback_ft");
  });

  it("keeps the point outcome when the whole range is above the threshold", () => {
    const result = evaluateRuleWithIntervals(setbackRule(), {
      "doc.front_setback_ft": setbackFact({ bounds: { low: 6, high: 8 } }),
    });
    expect(result.outcome).toBe("satisfied");
    expect(result.checked).toBe(true);
  });

  it("keeps the point outcome when the whole range is below the threshold", () => {
    const result = evaluateRuleWithIntervals(setbackRule(), {
      "doc.front_setback_ft": setbackFact({ value: 4, bounds: { low: 2, high: 4 } }),
    });
    expect(result.outcome).toBe("potential_noncompliance");
    expect(result.checked).toBe(true);
  });

  it("ignores a range that is not verified or not located", () => {
    const unverified = evaluateRuleWithIntervals(setbackRule(), {
      "doc.front_setback_ft": setbackFact({ confidence: "extracted", bounds: { low: 4, high: 6 } }),
    });
    const unlocated = evaluateRuleWithIntervals(setbackRule(), {
      "doc.front_setback_ft": setbackFact({ documentVersionId: undefined, bounds: { low: 4, high: 6 } }),
    });
    expect(unverified.outcome).toBe("satisfied");
    expect(unlocated.outcome).toBe("satisfied");
  });

  it("abstains only for the overlapping part of a conjunction", () => {
    const rule = setbackRule();
    rule.logic.all = [
      { fact: "doc.front_setback_ft", op: "gte", value: 5 },
      { fact: "doc.side_setback_ft", op: "gte", value: 3 },
    ];
    rule.logic.requires = ["doc.front_setback_ft", "doc.side_setback_ft"];
    const result = evaluateRuleWithIntervals(rule, {
      "doc.front_setback_ft": setbackFact({ bounds: { low: 6, high: 8 } }),
      "doc.side_setback_ft": setbackFact({ key: "doc.side_setback_ft", value: 3, bounds: { low: 2, high: 4 } }),
    });
    expect(result.outcome).toBe("unable_to_determine");
    expect(result.checked).toBe(false);
  });
});
