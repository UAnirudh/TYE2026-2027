import type { AssessmentOutcome } from "@civiclayer/contracts";
import { assessApplicability } from "./applicability";
import { asNumber } from "./units";
import type {
  ComplianceRule,
  Condition,
  Fact,
  FactMap,
  RuleEvaluation,
} from "./types";

function factLabel(factKey: string, facts: FactMap): string {
  return facts[factKey]?.label ?? factKey.replace(/[._]/g, " ");
}

function display(value: unknown, unit?: string): string {
  if (value === null || value === undefined || value === "") return "not provided";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return unit ? `${String(value)} ${unit}` : String(value);
}

function conditionMet(condition: Condition, facts: FactMap): boolean {
  const fact = facts[condition.fact];
  const actual = fact?.value ?? null;

  switch (condition.op) {
    case "exists":
      return actual !== null && actual !== undefined && actual !== "";
    case "missing":
      return actual === null || actual === undefined || actual === "";
    case "eq":
      return compareEquality(actual, condition.value);
    case "neq":
      return !compareEquality(actual, condition.value);
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const left = asNumber(actual);
      const right = asNumber(condition.value);
      if (left === null || right === null) return false;
      if (condition.op === "gt") return left > right;
      if (condition.op === "gte") return left >= right;
      if (condition.op === "lt") return left < right;
      return left <= right;
    }
    case "in":
    case "one_of": {
      const list = Array.isArray(condition.value) ? condition.value : [condition.value];
      return list.some((entry) => compareEquality(actual, entry));
    }
    case "not_in": {
      const list = Array.isArray(condition.value) ? condition.value : [condition.value];
      return !list.some((entry) => compareEquality(actual, entry));
    }
    case "contains":
      return String(actual ?? "")
        .toLowerCase()
        .includes(String(condition.value ?? "").toLowerCase());
    default:
      return false;
  }
}

function compareEquality(actual: unknown, expected: unknown): boolean {
  if (actual === null || actual === undefined) return false;
  if (typeof actual === "number" || typeof expected === "number") {
    const a = asNumber(actual);
    const b = asNumber(expected);
    if (a === null || b === null) return false;
    return Math.abs(a - b) < 1e-9;
  }
  return String(actual).trim().toLowerCase() === String(expected).trim().toLowerCase();
}

function describeCondition(condition: Condition, facts: FactMap): RuleEvaluation["conditions"][number] {
  const fact = facts[condition.fact];
  const actual = fact?.value ?? null;
  const unit = fact?.unit;
  const opLabels: Record<Condition["op"], string> = {
    eq: "equals",
    neq: "does not equal",
    gt: "greater than",
    gte: "at least",
    lt: "less than",
    lte: "at most",
    exists: "is provided",
    missing: "is missing",
    in: "is one of",
    one_of: "is one of",
    not_in: "is not one of",
    contains: "contains",
  };
  const expected = Array.isArray(condition.value)
    ? condition.value.map((v) => String(v)).join(", ")
    : condition.value !== undefined
      ? `${String(condition.value)}${unit ? ` ${unit}` : ""}`
      : condition.op === "exists"
        ? "a value"
        : "—";
  return {
    fact: condition.fact,
    label: condition.label ?? factLabel(condition.fact, facts),
    expected: `${opLabels[condition.op]} ${expected}`.trim(),
    actual: display(actual, unit),
    met: conditionMet(condition, facts),
  };
}

function fill(template: string, facts: FactMap, conditions: RuleEvaluation["conditions"]): string {
  return template.replace(/\{([a-zA-Z0-9_.]+)\}/g, (_, key: string) => {
    const condition = conditions.find((c) => c.fact === key);
    if (condition) return condition.actual;
    return display(facts[key]?.value, facts[key]?.unit);
  });
}

/**
 * Evaluate one rule against a fact set.
 *
 * Rules whose required facts are absent are marked `checked: false` and return
 * `unable_to_determine` — we never invent a measurement to make a rule run.
 */
export function evaluateRule(rule: ComplianceRule, facts: FactMap): RuleEvaluation {
  const { logic } = rule;
  const requires = logic.requires ?? [];
  const missing = requires.filter((key) => {
    const fact = facts[key];
    return !fact || fact.value === null || fact.value === undefined || fact.value === "";
  });

  const base = {
    ruleKey: rule.key,
    ruleName: rule.name,
    category: rule.category,
    severity: rule.severity,
    requirementKey: rule.requirementKey,
    citationHint: rule.citationHint,
    reviewerNote: logic.reviewerNote,
    conditions: [] as RuleEvaluation["conditions"],
  };

  // Applicability is a separate question from compliance, and it is not
  // two-valued: a missing fact means "cannot tell", never "does not apply".
  // Treating an absent fact as a failed condition used to drop every zoning
  // rule when zoning was unknown, which silently hid required checks.
  const applicabilityConditions = (logic.appliesWhen ?? []).map((condition) => ({
    fact: condition.fact,
    op: condition.op,
    value: Array.isArray(condition.value)
      ? condition.value.filter((entry): entry is string | number | boolean => entry !== null && entry !== undefined)
      : condition.value,
    label: condition.label,
    interpretive: condition.interpretive,
  }));
  const applicability =
    applicabilityConditions.length > 0
      ? assessApplicability({ key: rule.key, appliesWhen: applicabilityConditions }, facts)
      : null;

  if (applicability && applicability.decision === "not_applicable") {
    return {
      ...base,
      outcome: "not_applicable",
      checked: false,
      message: `${rule.name} does not apply to this application.`,
      skippedReason: applicability.reasoning,
      conditions: logic.appliesWhen?.map((c) => describeCondition(c, facts)) ?? [],
      applicability,
    };
  }

  if (applicability && applicability.decision !== "applicable") {
    const unresolved = applicability.conditions
      .filter((condition) => condition.state === "unknown")
      .map((condition) => `${condition.fact} (${condition.label})`);
    return {
      ...base,
      outcome: "unable_to_determine",
      checked: false,
      message:
        applicability.decision === "insufficient_information"
          ? `Whether ${rule.name.toLowerCase()} applies cannot be determined. ${applicability.reasoning}`
          : `${applicability.reasoning} A reviewer must resolve applicability before this check can produce a finding.`,
      skippedReason:
        applicability.decision === "insufficient_information"
          ? `Applicability unresolved; missing facts: ${applicability.missingFacts.join(", ")}`
          : `Applicability ${applicability.decision.replace(/_/g, " ")}${
              unresolved.length > 0 ? `: ${unresolved.join(", ")}` : ""
            }`,
      conditions: logic.appliesWhen?.map((c) => describeCondition(c, facts)) ?? [],
      requiresHumanReview: applicability.requiresHumanReview,
      applicability,
    };
  }

  // Scope is decided before merits: an out-of-scope project is not applicable
  // even when the measurement itself is absent. Checking `requires` first would
  // turn an out-of-scope project into a spurious information request.
  if (missing.length > 0) {
    return {
      ...base,
      outcome: "unable_to_determine",
      checked: false,
      message:
        logic.missingMessage ??
        `Cannot evaluate ${rule.name.toLowerCase()} because ${missing
          .map((key) => factLabel(key, facts))
          .join(", ")} ${missing.length === 1 ? "is" : "are"} missing.`,
      skippedReason: `Missing facts: ${missing.join(", ")}`,
      applicability: applicability ?? undefined,
    };
  }

  const all = logic.all ?? [];
  const any = logic.any ?? [];
  const checkedConditions = [...all, ...any];
  const conditions = checkedConditions.map((c) => describeCondition(c, facts));
  const allMet = all.length > 0 && all.every((c) => conditionMet(c, facts));
  const anyMet = any.length > 0 && any.some((c) => conditionMet(c, facts));
  const passed = all.length > 0 && any.length > 0
    ? allMet && anyMet
    : all.length > 0
      ? allMet
      : any.length > 0
        ? anyMet
        : false;

  const template = passed ? logic.passMessage : logic.failMessage;
  return {
    ...base,
    outcome: passed ? logic.outcomeWhenPass : logic.outcomeWhenFail,
    checked: true,
    message: fill(template, facts, conditions),
    conditions,
    unit: facts[checkedConditions[0]?.fact ?? ""]?.unit,
    applicability: applicability ?? undefined,
  };
}

export function evaluateRules(rules: ComplianceRule[], facts: FactMap): RuleEvaluation[] {
  return rules.map((rule) => evaluateRule(rule, facts));
}

/** Helper for tests and the pipeline: build a FactMap from plain values. */
export function factsFromValues(
  values: Record<string, string | number | boolean | null>,
  source: Fact["source"] = "application",
): FactMap {
  const map: FactMap = {};
  for (const [key, value] of Object.entries(values)) {
    map[key] = {
      key,
      label: key.replace(/[._]/g, " "),
      value,
      source,
    };
  }
  return map;
}

export function hasBlockingOutcome(outcome: AssessmentOutcome): boolean {
  return outcome === "potential_noncompliance" || outcome === "missing_information";
}
