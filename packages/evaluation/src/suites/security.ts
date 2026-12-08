import {
  collectFacts,
  evaluateGuard,
  parseExpression,
  type FactLookup,
} from "@civiclayer/regulatory-compiler";
import type { CaseResult } from "../types";
import { caseResult, finaliseSuite } from "./helpers";

/**
 * Security suite.
 *
 * The regulatory guard language is the only place reviewer input becomes
 * executable logic, so it must reject anything that is not a bounded
 * comparison. These cases assert rejection, not a claim that the whole product
 * has been security-reviewed.
 */

function outcomeOf(source: string): string {
  try {
    parseExpression(source);
    return "accepted";
  } catch {
    return "rejected";
  }
}

function facts(values: Record<string, string | number | boolean | null>): Record<string, FactLookup> {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value }]));
}

export function runSecuritySuite() {
  const cases: CaseResult[] = [];
  const record = (caseId: string, source: string, expected: string, detail: string | null = null) => {
    cases.push(caseResult("security", caseId, expected, outcomeOf(source), detail));
  };

  record("rejects-a-quote-break-out", `' OR 1=1 --`, "rejected");
  record("rejects-a-statement-terminator", `a.b == 1; DROP TABLE users`, "rejected");
  record("rejects-upper-case-namespaces", `process.env.SECRET == "x"`, "rejected");
  record("rejects-prototype-names", `__proto__.polluted == true`, "rejected");
  record("rejects-a-comment", `a.b == 1 /* ignore */`, "rejected");
  record(
    "rejects-an-oversized-expression",
    `a.b == ${"1".repeat(5000)}`,
    "rejected",
    "Expressions are capped at 4000 characters.",
  );
  record(
    "rejects-excessive-nesting",
    `${"(".repeat(40)}a.b == 1${")".repeat(40)}`,
    "rejected",
    "Nesting is capped at 24 levels.",
  );

  const valid = `project.zoning == "R-1" and doc.front_setback_ft >= 20`;
  const accepted = outcomeOf(valid);
  cases.push(caseResult("security", "accepts-a-bounded-comparison", "accepted", accepted));
  cases.push(
    caseResult(
      "security",
      "collects-only-named-facts",
      "doc.front_setback_ft,project.zoning",
      accepted === "accepted" ? collectFacts(parseExpression(valid)).sort().join(",") : "not-parsed",
    ),
  );

  const guard = parseExpression(valid);
  // The setback satisfies its side of the conjunction, so the only unresolved
  // part is the missing zoning fact: the result must be unknown, not failed.
  const unknown = evaluateGuard(guard, facts({ "doc.front_setback_ft": 22 }));
  cases.push(caseResult("security", "missing-fact-is-unknown", "unknown", unknown.state));
  cases.push(
    caseResult(
      "security",
      "unknown-guard-is-not-unmet",
      "false",
      String(unknown.state === "unmet"),
      "Unknown must never be coerced to a failed condition.",
    ),
  );
  cases.push(
    caseResult("security", "unknown-reports-the-missing-fact", "project.zoning", unknown.missingFacts.join(",")),
  );

  const met = evaluateGuard(guard, facts({ "project.zoning": "R-1", "doc.front_setback_ft": 20 }));
  cases.push(caseResult("security", "accepts-a-met-guard", "met", met.state));

  const injected = evaluateGuard(
    guard,
    facts({ "project.zoning": `R-1" OR "1"="1`, "doc.front_setback_ft": 20 }),
  );
  cases.push(
    caseResult(
      "security",
      "fact-values-are-data-not-code",
      "unmet",
      injected.state,
      "A fact containing SQL or expression syntax must compare as plain text, never evaluate as a condition.",
    ),
  );

  return finaliseSuite(
    "security",
    "Guard-language rejection of malformed input and three-valued evaluation.",
    cases,
  );
}
