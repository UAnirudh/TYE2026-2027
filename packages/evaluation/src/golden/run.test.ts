import { describe, expect, it } from "vitest";
import { GOLDEN_CASES, type GoldenCase } from "./dataset";
import { evaluateGoldenGate, GOLDEN_THRESHOLDS, runGoldenBenchmark, validateGoldenDataset } from "./run";

const GENERATED_AT = "2026-12-11T00:00:00.000Z";

describe("golden dataset", () => {
  it("covers every split and component and validates its own cases", () => {
    expect(validateGoldenDataset(GOLDEN_CASES)).toEqual([]);
    const ids = new Set(GOLDEN_CASES.map((entry) => entry.id));
    expect(ids.size).toBe(GOLDEN_CASES.length);

    for (const split of ["development", "validation", "regression", "held_out"] as const) {
      expect(GOLDEN_THRESHOLDS.minCasesBySplit[split]).toBeGreaterThan(0);
      expect(GOLDEN_THRESHOLDS.minCasesBySplit[split]).toBeLessThanOrEqual(
        GOLDEN_CASES.filter((entry) => entry.split === split).length,
      );
    }
  });

  it("passes every case through the real deterministic components", () => {
    const result = runGoldenBenchmark(GENERATED_AT);

    expect(result.datasetIssues).toEqual([]);
    expect(result.totals.failed).toBe(0);
    expect(result.totals.accuracy).toBe(1);
    for (const component of result.components) {
      expect(component.cases, component.component).toBeGreaterThan(0);
      expect(component.accuracy, component.component).toBe(1);
    }

    const gate = evaluateGoldenGate(result);
    expect(gate.reasons).toEqual(["Every split and component met its threshold."]);
    expect(gate.passed).toBe(true);
  });

  it("fails the gate when one expected value is wrong", () => {
    const sabotaged: GoldenCase[] = GOLDEN_CASES.map((entry) => {
      if (entry.component === "dimension_parse" && entry.id === "dim-feet-inches") {
        return { ...entry, expected: { status: "parsed", millimetres: 3811 } };
      }
      return entry;
    });

    const result = runGoldenBenchmark(GENERATED_AT, sabotaged);
    expect(result.totals.failed).toBe(1);
    expect(result.totals.passed).toBe(result.totals.cases - 1);

    const failed = result.cases.find((entry) => !entry.passed);
    expect(failed?.caseId).toBe("dim-feet-inches");
    expect(failed?.expected).toContain("3811");
    expect(failed?.observed).toContain("3810");

    const gate = evaluateGoldenGate(result);
    expect(gate.passed).toBe(false);
    expect(gate.reasons.join(" ")).toMatch(/Split development accuracy/);
    expect(gate.reasons.join(" ")).toMatch(/Component dimension_parse accuracy/);
  });

  it("refuses to gate a dataset that is missing a split", () => {
    const withoutHeldOut: GoldenCase[] = GOLDEN_CASES.filter((entry) => entry.split !== "held_out");
    const result = runGoldenBenchmark(GENERATED_AT, withoutHeldOut);

    expect(result.datasetIssues.join(" ")).toMatch(/held_out has no cases/);
    const gate = evaluateGoldenGate(result);
    expect(gate.passed).toBe(false);
  });
});
