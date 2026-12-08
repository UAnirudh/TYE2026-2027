import type { BenchmarkResult, SuiteResult } from "./types";
import { runComplianceSuite } from "./suites/compliance";
import { runRegulatorySuite } from "./suites/regulatory";
import { runSecuritySuite } from "./suites/security";
import { runWorkflowSuite } from "./suites/workflow";

export const BENCHMARK_VERSION = "2026-12-08.bench-v1";

/**
 * Run every deterministic suite.
 *
 * The output describes fixtures and components, not a deployed model. Any
 * reader should be able to tell from the result alone what was measured.
 */
export function runBenchmark(generatedAt: string = new Date().toISOString()): BenchmarkResult {
  const suites: SuiteResult[] = [
    runComplianceSuite(),
    runRegulatorySuite(),
    runSecuritySuite(),
    runWorkflowSuite(),
  ];

  const passed = suites.reduce((total, suite) => total + suite.passed, 0);
  const cases = suites.reduce((total, suite) => total + suite.cases.length, 0);

  return {
    benchmarkVersion: BENCHMARK_VERSION,
    generatedAt,
    runtime: `${process.release.name} ${process.version}`,
    suites,
    totals: { cases, passed, failed: cases - passed },
    scope: [
      "Deterministic rule-engine scope handling, regulatory-extraction and compilation, guard-language parsing, and workflow graph validation.",
      "Every fixture is hand-written for this repository; no municipal corpus and no customer data is used.",
      "No model inference, OCR, PDF layout analysis, or extraction from real drawings is measured.",
    ],
    limitations: [
      "Passing this benchmark does not establish accuracy on real applications.",
      "The fixture set is small and grows when a defect is found, so it is a regression net rather than a coverage measure.",
      "There is no held-out split: every case is visible during development.",
      "Detection counts describe these fixtures only and must not be presented as production precision or recall.",
    ],
  };
}
