import { describe, expect, it } from "vitest";
import { generateRuleCounterexample, isNumericThresholdExample } from "./counterexample";
import type { RuleLogic } from "./types";

function thresholdRule(minimum: number): RuleLogic {
  return {
    requires: ["doc.front_setback_ft"],
    all: [{ fact: "doc.front_setback_ft", op: "gte", value: minimum }],
    outcomeWhenPass: "satisfied",
    outcomeWhenFail: "potential_noncompliance",
    passMessage: `Meets the ${minimum} ft minimum.`,
    failMessage: `Below the ${minimum} ft minimum.`,
  };
}

describe("generateRuleCounterexample", () => {
  it("shows a numeric case between an old and a new threshold", () => {
    const result = generateRuleCounterexample(thresholdRule(5), thresholdRule(6), {
      units: { "doc.front_setback_ft": "ft" },
    });

    expect(result.decision).toBe("different");
    const example = result.example;
    expect(example).not.toBeNull();
    if (!example) throw new Error("Expected a counterexample.");
    expect(example.kind).toBe("numeric_threshold");
    expect(isNumericThresholdExample(example)).toBe(true);
    const value = example.values["doc.front_setback_ft"];
    expect(typeof value).toBe("number");
    const numeric = value as number;
    expect(numeric).toBeGreaterThanOrEqual(5);
    expect(numeric).toBeLessThan(6);
    expect(example.previous.outcome).toBe("satisfied");
    expect(example.proposed.outcome).toBe("potential_noncompliance");
    expect(example.narrative).toContain("Synthetic input");
    expect(example.narrative).toContain("ft");
  });

  it("reports equivalence for identical rules and renders no example", () => {
    const result = generateRuleCounterexample(thresholdRule(5), thresholdRule(5));
    expect(result.decision).toBe("equivalent");
    expect(result.example).toBeNull();
    expect(result.casesChecked).toBeGreaterThan(0);
  });

  it("reports undecided for substring matching", () => {
    const base: RuleLogic = {
      ...thresholdRule(5),
      all: [{ fact: "doc.notes", op: "contains", value: "historic" }],
      requires: ["doc.notes"],
    };
    const result = generateRuleCounterexample(base, { ...base, outcomeWhenFail: "missing_information" });
    expect(result.decision).toBe("undecided");
    expect(result.example).toBeNull();
    expect(result.reason).toContain("unbounded");
  });

  it("renders a logic example when applicability changes", () => {
    const previous: RuleLogic = { ...thresholdRule(5), appliesWhen: [{ fact: "project.zoning", op: "eq", value: "R-1" }] };
    const proposed: RuleLogic = {
      ...thresholdRule(5),
      appliesWhen: [{ fact: "project.zoning", op: "eq", value: "C-2" }],
    };
    const result = generateRuleCounterexample(previous, proposed);
    expect(result.decision).toBe("different");
    const example = result.example;
    expect(example).not.toBeNull();
    if (!example) throw new Error("Expected a counterexample.");
    expect(example.kind).toBe("logic");
    expect(example.previous.outcome).not.toBe(example.proposed.outcome);
    expect(example.narrative).toContain("project zoning");
  });

  it("states the limits of every example", () => {
    const result = generateRuleCounterexample(thresholdRule(5), thresholdRule(6));
    expect(result.limitations.join(" ")).toMatch(/synthetic/i);
    expect(result.limitations.join(" ")).toMatch(/person/i);
  });
});
