import type { BenchmarkResult } from "./types";
import { ratio, roundTo } from "./metrics";

/**
 * Regression gate.
 *
 * A gate that can pass on an empty or tiny benchmark is worse than no gate, so
 * the minimum case count is checked first and its failure is reported as a
 * refusal to gate rather than a pass. Every decision lists its reasons.
 */

export interface GateThresholds {
  /** Minimum total fixture count before the gate will make a judgement. */
  minCases: number;
  /** Minimum share of fixtures that must pass. */
  minPassRate: number;
  /** Number of previously passing fixtures allowed to start failing. */
  maxRegressions: number;
}

export const DEFAULT_THRESHOLDS: GateThresholds = {
  minCases: 20,
  minPassRate: 1,
  maxRegressions: 0,
};

export interface GateRegression {
  suite: string;
  caseId: string;
  detail: string | null;
}

export interface GateDecision {
  passed: boolean;
  gated: boolean;
  reasons: string[];
  regressions: GateRegression[];
  newCases: string[];
}

function caseMap(result: BenchmarkResult): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const suite of result.suites) {
    for (const entry of suite.cases) map.set(`${suite.suite}:${entry.caseId}`, entry.passed);
  }
  return map;
}

export function evaluateRegressionGate(
  baseline: BenchmarkResult,
  candidate: BenchmarkResult,
  thresholds: GateThresholds = DEFAULT_THRESHOLDS,
): GateDecision {
  const reasons: string[] = [];
  const regressions: GateRegression[] = [];
  const newCases: string[] = [];

  const before = caseMap(baseline);
  const after = caseMap(candidate);

  for (const [key, passedBefore] of before) {
    const passedAfter = after.get(key);
    if (passedAfter === undefined) {
      regressions.push({
        suite: key.split(":")[0] ?? "unknown",
        caseId: key.split(":").slice(1).join(":"),
        detail: "Case is present in the baseline but missing from the candidate run.",
      });
      continue;
    }
    if (passedBefore && !passedAfter) {
      const suite = candidate.suites.find((entry) => key.startsWith(`${entry.suite}:`));
      const detail = suite?.cases.find((entry) => key === `${suite.suite}:${entry.caseId}`)?.detail ?? null;
      regressions.push({
        suite: suite?.suite ?? key.split(":")[0] ?? "unknown",
        caseId: key.split(":").slice(1).join(":"),
        detail,
      });
    }
  }

  for (const key of after.keys()) {
    if (!before.has(key)) newCases.push(key);
  }

  if (candidate.totals.cases < thresholds.minCases) {
    return {
      passed: false,
      gated: false,
      reasons: [
        `Refusing to gate: the candidate benchmark has ${candidate.totals.cases} case(s), below the minimum of ${thresholds.minCases}.`,
      ],
      regressions,
      newCases,
    };
  }

  const passRate = ratio(candidate.totals.passed, candidate.totals.cases);
  if (passRate < thresholds.minPassRate) {
    reasons.push(
      `Pass rate ${roundTo(passRate, 3)} is below the required ${roundTo(thresholds.minPassRate, 3)} (${candidate.totals.failed} failing case(s)).`,
    );
  }
  if (regressions.length > thresholds.maxRegressions) {
    reasons.push(
      `${regressions.length} newly failing case(s) exceed the allowance of ${thresholds.maxRegressions}.`,
    );
  }

  return {
    passed: reasons.length === 0,
    gated: true,
    reasons: reasons.length === 0 ? ["Every fixture passed and no baseline case regressed."] : reasons,
    regressions,
    newCases,
  };
}
