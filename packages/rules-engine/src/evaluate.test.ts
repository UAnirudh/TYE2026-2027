import { describe, expect, it } from "vitest";
import type { ComplianceRule } from "./types";
import { evaluateRule, factsFromValues, hasBlockingOutcome } from "./evaluate";
import { parseMeasurement, toFeet, toSquareFeet } from "./units";

function rule(overrides: Partial<ComplianceRule> = {}): ComplianceRule {
  return {
    key: "side_setback",
    name: "Side setback",
    description: "Side setback must be at least the configured minimum.",
    category: "zoning",
    severity: "high",
    requirementKey: "zoning.side_setback",
    citationHint: "CLC 21.04.020",
    logic: {
      requires: ["proposed_side_setback_ft"],
      all: [{ fact: "proposed_side_setback_ft", op: "gte", value: 5 }],
      outcomeWhenPass: "likely_compliant",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "The proposed {proposed_side_setback_ft} side setback meets the 5 ft minimum.",
      failMessage: "The proposed {proposed_side_setback_ft} side setback is below the 5 ft minimum.",
    },
    version: 1,
    ...overrides,
  };
}

describe("rules engine", () => {
  it("passes when the measured value meets the requirement", () => {
    const result = evaluateRule(rule(), factsFromValues({ proposed_side_setback_ft: 6 }));
    expect(result.checked).toBe(true);
    expect(result.outcome).toBe("likely_compliant");
    expect(result.message).toContain("6");
  });

  it("fails when the measured value is below the requirement", () => {
    const result = evaluateRule(rule(), factsFromValues({ proposed_side_setback_ft: 3 }));
    expect(result.outcome).toBe("potential_noncompliance");
    expect(result.conditions[0].met).toBe(false);
    expect(hasBlockingOutcome(result.outcome)).toBe(true);
  });

  it("abstains instead of inventing a measurement", () => {
    const result = evaluateRule(rule(), factsFromValues({}));
    expect(result.checked).toBe(false);
    expect(result.outcome).toBe("unable_to_determine");
    expect(result.skippedReason).toContain("proposed_side_setback_ft");
  });

  it("marks a rule not applicable outside its applicability condition", () => {
    const scoped = rule({
      logic: {
        ...rule().logic,
        appliesWhen: [{ fact: "zone", op: "eq", value: "R-1" }],
      },
    });
    const result = evaluateRule(scoped, factsFromValues({ proposed_side_setback_ft: 6, zone: "MU" }));
    expect(result.outcome).toBe("not_applicable");
    expect(result.checked).toBe(false);
  });

  it("supports any-of conditions and boolean requirements", () => {
    const either = rule({
      logic: {
        requires: ["has_site_plan", "has_floor_plan"],
        any: [
          { fact: "has_site_plan", op: "eq", value: true },
          { fact: "has_floor_plan", op: "eq", value: true },
        ],
        outcomeWhenPass: "likely_compliant",
        outcomeWhenFail: "missing_information",
        passMessage: "At least one plan sheet is present.",
        failMessage: "Neither plan sheet is present.",
      },
    });
    expect(evaluateRule(either, factsFromValues({ has_site_plan: true, has_floor_plan: false })).outcome).toBe("likely_compliant");
    expect(evaluateRule(either, factsFromValues({ has_site_plan: false, has_floor_plan: false })).outcome).toBe("missing_information");
  });

  it("converts units without silently rounding away a violation", () => {
    expect(toFeet(1, "m")).toBeCloseTo(3.28084, 3);
    expect(toSquareFeet(1, "m2")).toBeCloseTo(10.7639, 2);
    expect(parseMeasurement("6 ft")).toEqual({ value: 6, unit: "ft" });
    expect(parseMeasurement("not a number")).toBeNull();
  });
});
