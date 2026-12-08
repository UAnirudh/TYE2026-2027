import type { AssessmentOutcome } from "@civiclayer/contracts";
import {
  evaluateRule,
  factsFromValues,
  type ComplianceRule,
  type Condition,
  type ConditionOp,
} from "@civiclayer/rules-engine";
import { collectFacts, ExpressionError, parseExpression, type ComparisonOperator } from "./expression";
import type {
  CompileIssue,
  DraftRuleCandidate,
  ExtractedRequirement,
  GeneratedTest,
  ProvisionExtraction,
  RuleDraftMapping,
} from "./types";
import { normalizeUnit, unitsCompatible } from "./units";

/**
 * Compilation.
 *
 * The compiler turns an extracted requirement into a *draft* rule plus the tests
 * that would exercise it. It never approves the draft, and it self-checks the
 * generated tests against the rule engine so a wrong boundary expectation is a
 * visible error rather than a plausible-looking approval packet.
 */

const FACT_PATH = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

function conditionOp(operator: ComparisonOperator): ConditionOp | null {
  switch (operator) {
    case ">=":
      return "gte";
    case "<=":
      return "lte";
    case ">":
      return "gt";
    case "<":
      return "lt";
    case "==":
      return "eq";
    case "!=":
      return "neq";
    default:
      return null;
  }
}

function selectThresholdRequirement(provision: ProvisionExtraction): ExtractedRequirement | null {
  return (
    provision.requirements.find((requirement) => requirement.kind === "numerical_threshold" && requirement.threshold) ??
    provision.requirements.find((requirement) => requirement.threshold) ??
    null
  );
}

/** The boundary cases a reviewer should see for an operator. */
function boundaryCases(
  operator: ComparisonOperator,
  threshold: number,
): { value: number; expected: AssessmentOutcome; label: string }[] {
  const below = Number((threshold - 1).toFixed(3));
  const above = Number((threshold + 1).toFixed(3));
  switch (operator) {
    case ">=":
      return [
        { value: below, expected: "potential_noncompliance", label: "just below the minimum" },
        { value: threshold, expected: "satisfied", label: "exactly at the minimum" },
        { value: above, expected: "satisfied", label: "above the minimum" },
      ];
    case "<=":
      return [
        { value: below, expected: "satisfied", label: "below the maximum" },
        { value: threshold, expected: "satisfied", label: "exactly at the maximum" },
        { value: above, expected: "potential_noncompliance", label: "just above the maximum" },
      ];
    case ">":
      return [
        { value: threshold, expected: "potential_noncompliance", label: "at, not above, the minimum" },
        { value: above, expected: "satisfied", label: "above the minimum" },
      ];
    case "<":
      return [
        { value: below, expected: "satisfied", label: "below the maximum" },
        { value: threshold, expected: "potential_noncompliance", label: "at, not below, the maximum" },
      ];
    case "==":
      return [
        { value: threshold, expected: "satisfied", label: "equal to the required value" },
        { value: above, expected: "potential_noncompliance", label: "not equal to the required value" },
      ];
    case "!=":
      return [
        { value: threshold, expected: "potential_noncompliance", label: "equal to the prohibited value" },
        { value: above, expected: "satisfied", label: "different from the prohibited value" },
      ];
    default:
      return [];
  }
}

export interface CompileInput {
  provision: ProvisionExtraction;
  mapping: RuleDraftMapping;
}

export interface CompileResult {
  draft: DraftRuleCandidate | null;
  issues: CompileIssue[];
}

function issue(
  code: CompileIssue["code"],
  message: string,
  severity: CompileIssue["severity"] = "error",
): CompileIssue {
  return { code, message, severity };
}

export function compileProvision(input: CompileInput): CompileResult {
  const issues: CompileIssue[] = [];
  const requirement = selectThresholdRequirement(input.provision);
  if (!requirement || !requirement.threshold) {
    return {
      draft: null,
      issues: [issue("no_threshold", "No numerical threshold could be extracted from this provision.")],
    };
  }
  const threshold = requirement.threshold;
  if (!FACT_PATH.test(input.mapping.factKey)) {
    issues.push(
      issue(
        "missing_fact",
        `"${input.mapping.factKey}" is not a valid fact reference; the compiler cannot bind the threshold to a fact.`,
      ),
    );
  }
  const op = conditionOp(threshold.operator);
  if (!op) {
    issues.push(issue("unsupported_operator", `Operator "${threshold.operator}" cannot be compiled.`));
  }
  if (threshold.unit && input.mapping.factUnit && !unitsCompatible(threshold.unit, input.mapping.factUnit)) {
    issues.push(
      issue(
        "unit_mismatch",
        `The provision states ${threshold.unit}, but fact ${input.mapping.factKey} is measured in ${normalizeUnit(
          input.mapping.factUnit,
        )}. Refusing to compare incomparable units.`,
      ),
    );
  }
  if (!threshold.unit) {
    issues.push(
      issue(
        "missing_unit",
        "The threshold has no recognisable unit. A reviewer must supply one before this draft can be published.",
      ),
    );
  }
  for (const ambiguity of requirement.ambiguities) {
    if (ambiguity.severity === "blocking") {
      issues.push(issue("blocking_ambiguity", ambiguity.message));
    }
  }

  let guard: DraftRuleCandidate["guard"] = null;
  if (input.mapping.guardSource) {
    try {
      const ast = parseExpression(input.mapping.guardSource);
      guard = { source: input.mapping.guardSource, ast, facts: collectFacts(ast) };
    } catch (error) {
      issues.push(
        issue(
          "invalid_guard",
          error instanceof ExpressionError ? `Guard rejected: ${error.message}` : "Guard could not be parsed.",
        ),
      );
    }
  }

  const label = input.mapping.factLabel ?? input.mapping.factKey;
  const logic: ComplianceRule["logic"] = {
    appliesWhen: input.mapping.appliesWhen,
    requires: [
      input.mapping.factKey,
      ...(input.mapping.appliesWhen ?? []).map((condition) => condition.fact),
    ],
    all: op
      ? [
          {
            fact: input.mapping.factKey,
            op,
            value: threshold.value,
            label,
          },
        ]
      : [],
    outcomeWhenPass: "satisfied",
    outcomeWhenFail: "potential_noncompliance",
    passMessage:
      input.mapping.passMessage ??
      `The ${label.toLowerCase()} of {${input.mapping.factKey}} meets the requirement of ${threshold.raw}.`,
    failMessage:
      input.mapping.failMessage ??
      `The ${label.toLowerCase()} of {${input.mapping.factKey}} does not meet the requirement of ${threshold.raw}.`,
    missingMessage:
      input.mapping.missingMessage ??
      `The ${label.toLowerCase()} could not be determined from the submitted material. It is a request for information, not a conclusion.`,
    reviewerNote: input.mapping.reviewerNote,
  };

  const rule: ComplianceRule = {
    key: input.mapping.ruleKey,
    name: input.mapping.name,
    description: requirement.statement,
    category: input.mapping.category,
    severity: input.mapping.severity,
    requirementKey: input.mapping.ruleKey,
    citationHint: input.mapping.citationHint ?? `${input.provision.codeRef} ${input.provision.sectionNo}`,
    params: { threshold: threshold.value, unit: threshold.unit ?? "" },
    logic,
    version: 1,
  };

  const baseFacts = input.mapping.baseFacts ?? {};
  const tests: GeneratedTest[] = [];
  const scopeMissing = (input.mapping.appliesWhen ?? []).filter(
    (condition) => !(condition.fact in baseFacts),
  );
  if (scopeMissing.length > 0) {
    issues.push(
      issue(
        "missing_fact",
        `Applicability needs values for ${scopeMissing.map((condition) => condition.fact).join(", ")} before boundary tests can be generated.`,
        "warning",
      ),
    );
  } else {
    for (const boundary of boundaryCases(threshold.operator, threshold.value)) {
      tests.push({
        id: `${input.mapping.ruleKey}-boundary-${tests.length + 1}`,
        name: `${input.mapping.name}: ${boundary.label}`,
        facts: { ...baseFacts, [input.mapping.factKey]: boundary.value },
        expectedOutcome: boundary.expected,
        rationale: `${label} ${boundary.value} ${threshold.unit ?? ""} against "${threshold.raw}".`.trim(),
      });
    }
    if (input.mapping.outOfScopeFacts && Object.keys(input.mapping.outOfScopeFacts).length > 0) {
      tests.push({
        id: `${input.mapping.ruleKey}-scope-1`,
        name: `${input.mapping.name}: out of scope`,
        facts: { ...input.mapping.outOfScopeFacts },
        expectedOutcome: "not_applicable",
        rationale: "A project outside the stated applicability conditions must not produce a finding.",
      });
    }
  }

  // Self-check: a generated test that the engine does not reproduce is a
  // compile error, not a reviewer surprise.
  for (const test of tests) {
    const evaluation = evaluateRule(rule, factsFromValues(test.facts));
    if (evaluation.outcome !== test.expectedOutcome) {
      issues.push(
        issue(
          "test_mismatch",
          `Generated test "${test.name}" expected ${test.expectedOutcome} but the rule engine produced ${evaluation.outcome}.`,
        ),
      );
    }
  }

  const errors = issues.filter((entry) => entry.severity === "error");
  const draft: DraftRuleCandidate = {
    draftId: `draft:${input.mapping.ruleKey}:${threshold.operator}:${threshold.value}:${threshold.unit ?? "unitless"}`,
    status: "draft",
    approvalRequired: true,
    rule,
    source: input.provision,
    threshold,
    guard,
    generatedTests: tests,
    validation: { ok: errors.length === 0, issues },
  };

  return { draft, issues };
}
