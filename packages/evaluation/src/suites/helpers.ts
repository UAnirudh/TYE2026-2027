import type { CaseResult, SuiteName, SuiteResult } from "../types";
import { ratio, roundTo } from "../metrics";

export function caseResult(
  suite: SuiteName,
  caseId: string,
  expected: string,
  observed: string,
  detail: string | null = null,
): CaseResult {
  return { suite, caseId, passed: expected === observed, expected, observed, detail };
}

export function finaliseSuite(
  suite: SuiteName,
  description: string,
  cases: CaseResult[],
  detection: SuiteResult["detection"] = null,
): SuiteResult {
  const passed = cases.filter((entry) => entry.passed).length;
  return {
    suite,
    description,
    cases,
    passed,
    failed: cases.length - passed,
    passRate: roundTo(ratio(passed, cases.length)),
    detection,
  };
}
