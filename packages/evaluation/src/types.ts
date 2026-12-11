/**
 * Evaluation types.
 *
 * The benchmark measures deterministic components — the rule engine, the
 * regulatory compiler, the expression interpreter, and the workflow validator.
 * It does not measure a hosted model's accuracy, and no result here should be
 * read as a production accuracy claim.
 */

export type SuiteName = "regulatory" | "compliance" | "security" | "workflow" | "golden";

export interface CaseResult {
  caseId: string;
  suite: SuiteName;
  passed: boolean;
  expected: string;
  observed: string;
  detail: string | null;
}

export interface SuiteResult {
  suite: SuiteName;
  description: string;
  cases: CaseResult[];
  passed: number;
  failed: number;
  /** Passed / total, or 0 for an empty suite. A ratio of fixtures, not a probability. */
  passRate: number;
  /** Detection counts for fixtures that declare whether a finding is expected. */
  detection: {
    truePositive: number;
    falsePositive: number;
    trueNegative: number;
    falseNegative: number;
  } | null;
}

export interface BenchmarkResult {
  benchmarkVersion: string;
  generatedAt: string;
  runtime: string;
  suites: SuiteResult[];
  totals: { cases: number; passed: number; failed: number };
  scope: string[];
  limitations: string[];
}
