import { describe, expect, it } from "vitest";
import { binaryCounts, f1, precision, ratio, recall } from "./metrics";
import { evaluateRegressionGate, DEFAULT_THRESHOLDS } from "./gate";
import type { BenchmarkResult } from "./types";

function bench(id: string, cases: { id: string; passed: boolean }[]): BenchmarkResult {
  const passed = cases.filter((entry) => entry.passed).length;
  return {
    benchmarkVersion: "test",
    generatedAt: "2026-12-08T00:00:00.000Z",
    runtime: "node test",
    suites: [
      {
        suite: "compliance",
        description: "test",
        cases: cases.map((entry) => ({
          caseId: entry.id,
          suite: "compliance" as const,
          passed: entry.passed,
          expected: "x",
          observed: "x",
          detail: null,
        })),
        passed,
        failed: cases.length - passed,
        passRate: ratio(passed, cases.length),
        detection: null,
      },
    ],
    totals: { cases: cases.length, passed, failed: cases.length - passed },
    scope: [],
    limitations: [],
  };
}

function many(count: number, failing: number): { id: string; passed: boolean }[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `case-${index + 1}`,
    passed: index >= failing,
  }));
}

describe("metrics", () => {
  it("counts a two-by-two table", () => {
    const counts = binaryCounts([
      { expected: true, observed: true },
      { expected: true, observed: false },
      { expected: false, observed: true },
      { expected: false, observed: false },
    ]);
    expect(counts).toEqual({ truePositive: 1, falsePositive: 1, trueNegative: 1, falseNegative: 1 });
    expect(precision(counts)).toBe(0.5);
    expect(recall(counts)).toBe(0.5);
    expect(f1(counts)).toBe(0.5);
  });

  it("returns null instead of inventing a denominator", () => {
    const empty = binaryCounts([]);
    expect(precision(empty)).toBeNull();
    expect(recall(empty)).toBeNull();
    expect(f1(empty)).toBeNull();
  });

  it("treats an empty pass ratio as zero rather than perfect", () => {
    expect(ratio(0, 0)).toBe(0);
  });
});

describe("regression gate", () => {
  it("refuses to gate a benchmark smaller than the minimum", () => {
    const decision = evaluateRegressionGate(bench("a", many(5, 0)), bench("b", many(5, 0)));
    expect(decision.gated).toBe(false);
    expect(decision.passed).toBe(false);
    expect(decision.reasons[0]).toMatch(/Refusing to gate/);
  });

  it("passes a clean run with no regressions", () => {
    const decision = evaluateRegressionGate(
      bench("a", many(DEFAULT_THRESHOLDS.minCases, 0)),
      bench("b", many(DEFAULT_THRESHOLDS.minCases, 0)),
    );
    expect(decision.gated).toBe(true);
    expect(decision.passed).toBe(true);
    expect(decision.regressions).toHaveLength(0);
  });

  it("fails when a previously passing case regresses", () => {
    const decision = evaluateRegressionGate(
      bench("a", many(DEFAULT_THRESHOLDS.minCases, 0)),
      bench("b", many(DEFAULT_THRESHOLDS.minCases, 2)),
    );
    expect(decision.passed).toBe(false);
    expect(decision.regressions.length).toBeGreaterThan(0);
    expect(decision.reasons.join(" ")).toMatch(/newly failing/);
  });

  it("fails when a baseline case disappears", () => {
    const baseline = bench("a", many(DEFAULT_THRESHOLDS.minCases + 1, 0));
    const candidate = bench("b", many(DEFAULT_THRESHOLDS.minCases, 0));
    const decision = evaluateRegressionGate(baseline, candidate);
    expect(decision.passed).toBe(false);
    expect(decision.regressions.some((entry) => /missing/.test(entry.detail ?? ""))).toBe(true);
  });

  it("reports new cases without failing for them", () => {
    const baseline = bench("a", many(DEFAULT_THRESHOLDS.minCases, 0));
    const candidate = bench("b", [...many(DEFAULT_THRESHOLDS.minCases, 0), { id: "extra", passed: true }]);
    const decision = evaluateRegressionGate(baseline, candidate);
    expect(decision.passed).toBe(true);
    expect(decision.newCases).toEqual(["compliance:extra"]);
  });

  it("fails when the pass rate is below the threshold", () => {
    const decision = evaluateRegressionGate(
      bench("a", many(DEFAULT_THRESHOLDS.minCases, 3)),
      bench("b", many(DEFAULT_THRESHOLDS.minCases, 3)),
    );
    expect(decision.passed).toBe(false);
    expect(decision.reasons.join(" ")).toMatch(/below the required/);
  });
});
