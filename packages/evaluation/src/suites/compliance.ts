import {
  evaluateRule,
  factsFromValues,
  type ComplianceRule,
  type FactMap,
  type RuleEvaluation,
} from "@civiclayer/rules-engine";
import { binaryCounts } from "../metrics";
import type { CaseResult } from "../types";
import { caseResult, finaliseSuite } from "./helpers";

/**
 * Compliance suite.
 *
 * Exercises the deterministic rule engine's scope handling. The fixtures are
 * hand-written cases with known-correct expectations; they are not sampled from
 * real applications.
 */

function rule(): ComplianceRule {
  return {
    key: "EVAL-FRONT-SETBACK",
    name: "Front setback",
    description: "The front setback must be at least 20 feet in the R-1 district.",
    category: "zoning",
    severity: "high",
    requirementKey: "EVAL-FRONT-SETBACK",
    citationHint: "CDC 16.20.020",
    logic: {
      appliesWhen: [{ fact: "project.zoning", op: "eq", value: "R-1" }],
      requires: ["project.zoning", "doc.front_setback_ft"],
      all: [{ fact: "doc.front_setback_ft", op: "gte", value: 20, label: "Front setback" }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "The front setback meets the 20 ft minimum.",
      failMessage: "The front setback is below the 20 ft minimum.",
      missingMessage: "The front setback could not be determined from the drawings.",
    },
    version: 1,
  };
}

function interpretiveRule(): ComplianceRule {
  return {
    key: "EVAL-HISTORIC",
    name: "Historic review",
    description: "Projects in a historic district need design review.",
    category: "zoning",
    severity: "medium",
    requirementKey: "EVAL-HISTORIC",
    logic: {
      appliesWhen: [
        { fact: "project.historic_district", op: "eq", value: true, interpretive: true, label: "Historic district" },
      ],
      all: [{ fact: "project.design_review_approved", op: "eq", value: true }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "Design review is recorded.",
      failMessage: "Design review is not recorded.",
    },
    version: 1,
  };
}

interface Fixture {
  id: string;
  values: Record<string, string | number | boolean | null>;
  expectedOutcome: RuleEvaluation["outcome"];
  /** True when the fixture should produce an actionable finding. */
  expectedFinding: boolean;
  useInterpretiveRule?: boolean;
}

const FIXTURES: Fixture[] = [
  {
    id: "below-minimum",
    values: { "project.zoning": "R-1", "doc.front_setback_ft": 18 },
    expectedOutcome: "potential_noncompliance",
    expectedFinding: true,
  },
  {
    id: "exactly-at-minimum",
    values: { "project.zoning": "R-1", "doc.front_setback_ft": 20 },
    expectedOutcome: "satisfied",
    expectedFinding: false,
  },
  {
    id: "above-minimum",
    values: { "project.zoning": "R-1", "doc.front_setback_ft": 28 },
    expectedOutcome: "satisfied",
    expectedFinding: false,
  },
  {
    id: "out-of-scope-zone",
    values: { "project.zoning": "R-2", "doc.front_setback_ft": 4 },
    expectedOutcome: "not_applicable",
    expectedFinding: false,
  },
  {
    id: "unknown-zone",
    values: { "project.zoning": null, "doc.front_setback_ft": 18 },
    expectedOutcome: "unable_to_determine",
    expectedFinding: false,
  },
  {
    id: "missing-measurement",
    values: { "project.zoning": "R-1" },
    // A missing fact is "we could not check", not "the applicant failed".
    expectedOutcome: "unable_to_determine",
    expectedFinding: false,
  },
  {
    id: "interpretive-scope",
    values: { "project.historic_district": true, "project.design_review_approved": false },
    expectedOutcome: "unable_to_determine",
    expectedFinding: false,
    useInterpretiveRule: true,
  },
];

function observedFinding(evaluation: RuleEvaluation): boolean {
  return evaluation.outcome === "potential_noncompliance" || evaluation.outcome === "missing_information";
}

export function runComplianceSuite() {
  const cases: CaseResult[] = [];
  const detectionRows: { expected: boolean; observed: boolean }[] = [];

  for (const fixture of FIXTURES) {
    const active = fixture.useInterpretiveRule ? interpretiveRule() : rule();
    const facts: FactMap = factsFromValues(fixture.values);
    const evaluation = evaluateRule(active, facts);

    cases.push(
      caseResult(
        "compliance",
        fixture.id,
        fixture.expectedOutcome,
        evaluation.outcome,
        `applicability=${evaluation.applicability?.decision ?? "none"}; checked=${evaluation.checked}; humanReview=${evaluation.requiresHumanReview ?? false}`,
      ),
    );

    detectionRows.push({ expected: fixture.expectedFinding, observed: observedFinding(evaluation) });

    if (fixture.useInterpretiveRule) {
      cases.push(
        caseResult(
          "compliance",
          `${fixture.id}-routes-to-human`,
          "true",
          String(evaluation.requiresHumanReview ?? false),
          "An interpretive condition must not produce a deterministic conclusion.",
        ),
      );
    }

    if (fixture.id === "unknown-zone") {
      cases.push(
        caseResult(
          "compliance",
          "unknown-zone-is-not-not-applicable",
          "unable_to_determine",
          evaluation.outcome,
          "A missing zoning fact must never be treated as out of scope.",
        ),
      );
    }
    if (fixture.id === "missing-measurement") {
      cases.push(
        caseResult(
          "compliance",
          "missing-measurement-is-not-checked",
          "false",
          String(evaluation.checked),
          "A check that did not run must never be reported as having run.",
        ),
      );
    }
    if (fixture.id === "out-of-scope-zone") {
      cases.push(
        caseResult(
          "compliance",
          "out-of-scope-does-not-request-information",
          "false",
          String(evaluation.outcome === "missing_information"),
          "A project outside the scope must not generate an information request.",
        ),
      );
    }
  }

  return finaliseSuite(
    "compliance",
    "Deterministic rule-engine scope handling on hand-written fixtures.",
    cases,
    binaryCounts(detectionRows),
  );
}
