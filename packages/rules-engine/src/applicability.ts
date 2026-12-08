import { asNumber } from "./units";
import type { ConditionOp, FactMap } from "./types";

/**
 * Applicability reasoning.
 *
 * Whether a requirement applies is a separate question from whether the project
 * satisfies it. This module answers the first question with three-valued logic:
 * a condition can be met, unmet, or unknown because a fact is missing. It never
 * treats an unknown as a pass, and it routes interpretive conditions to a human
 * instead of guessing.
 */

export type ApplicabilityDecision =
  | "applicable"
  | "not_applicable"
  | "potentially_applicable"
  | "insufficient_information"
  | "requires_human_interpretation";

export type ConditionState = "met" | "unmet" | "unknown";

export interface ApplicabilityCondition {
  fact: string;
  op: ConditionOp;
  value?: string | number | boolean | null | (string | number | boolean)[];
  label?: string;
  /** True when the condition depends on language a human must interpret. */
  interpretive?: boolean;
  /** Which source the fact is expected to come from, for the explanation. */
  source?: "application" | "document" | "property" | "system";
}

export interface ApplicabilityAssessment {
  decision: ApplicabilityDecision;
  conditions: {
    fact: string;
    label: string;
    expected: string;
    actual: string;
    state: ConditionState;
    interpretive: boolean;
  }[];
  /** Facts that must be supplied before a deterministic decision is possible. */
  missingFacts: string[];
  reasoning: string;
  /** A legal decision is never made here; only an applicability posture. */
  requiresHumanReview: boolean;
}

function factLabel(key: string, facts: FactMap, condition: ApplicabilityCondition): string {
  return condition.label ?? facts[key]?.label ?? key.replace(/[._]/g, " ");
}

function describeValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "not provided";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return Array.isArray(value) ? value.map(String).join(", ") : String(value);
}

function compare(actual: unknown, expected: unknown): boolean | null {
  if (actual === null || actual === undefined || actual === "") return null;
  switch (typeof expected) {
    case "number": {
      const left = asNumber(actual);
      return left === null ? null : Math.abs(left - expected) < 1e-9;
    }
    case "boolean":
      if (typeof actual === "boolean") return actual === expected;
      return String(actual).toLowerCase() === String(expected);
    default:
      return String(actual).trim().toLowerCase() === String(expected).trim().toLowerCase();
  }
}

/** Evaluate one applicability condition, returning null when the facts cannot answer it. */
function evaluateCondition(condition: ApplicabilityCondition, facts: FactMap): boolean | null {
  const fact = facts[condition.fact];
  const actual = fact?.value ?? null;
  const value = condition.value;

  const list = (): (string | number | boolean)[] =>
    Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];

  switch (condition.op) {
    case "exists":
      return actual !== null && actual !== undefined && actual !== "";
    case "missing":
      return actual === null || actual === undefined || actual === "";
    case "eq":
      return compare(actual, value);
    case "neq": {
      const equal = compare(actual, value);
      return equal === null ? null : !equal;
    }
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const left = asNumber(actual);
      const right = asNumber(value);
      if (left === null || right === null) return null;
      if (condition.op === "gt") return left > right;
      if (condition.op === "gte") return left >= right;
      if (condition.op === "lt") return left < right;
      return left <= right;
    }
    case "in":
    case "one_of": {
      const options = list();
      if (options.length === 0) return null;
      if (actual === null || actual === undefined) return null;
      return options.some((option) => compare(actual, option) === true);
    }
    case "not_in": {
      const options = list();
      if (options.length === 0) return null;
      if (actual === null || actual === undefined) return null;
      return options.every((option) => compare(actual, option) === false);
    }
    case "contains": {
      if (actual === null || actual === undefined) return null;
      return String(actual).toLowerCase().includes(String(value ?? "").toLowerCase());
    }
    default:
      return null;
  }
}

function expectedText(condition: ApplicabilityCondition): string {
  const labels: Record<ConditionOp, string> = {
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
  if (condition.op === "exists" || condition.op === "missing") return labels[condition.op];
  const value = Array.isArray(condition.value) ? condition.value.join(", ") : describeValue(condition.value);
  return `${labels[condition.op]} ${value}`.trim();
}

export interface ApplicabilityRuleInput {
  key: string;
  /** Facts that must be supplied before any deterministic decision is possible. */
  requires?: string[];
  /** Every condition must hold for the rule to apply. */
  appliesWhen: ApplicabilityCondition[];
}

export function assessApplicability(rule: ApplicabilityRuleInput, facts: FactMap): ApplicabilityAssessment {
  const required = rule.requires ?? [];
  const missingFacts = required.filter((key) => {
    const fact = facts[key];
    return !fact || fact.value === null || fact.value === undefined || fact.value === "";
  });

  const conditions = rule.appliesWhen.map((condition) => {
    const fact = facts[condition.fact];
    const result = evaluateCondition(condition, facts);
    const state: ConditionState = result === null ? "unknown" : result ? "met" : "unmet";
    return {
      fact: condition.fact,
      label: factLabel(condition.fact, facts, condition),
      expected: expectedText(condition),
      actual: describeValue(fact?.value),
      state,
      interpretive: Boolean(condition.interpretive),
    };
  });

  const unmet = conditions.filter((entry) => entry.state === "unmet");
  const unknownConditions = conditions.filter((entry) => entry.state === "unknown");
  const interpretiveMet = conditions.filter((entry) => entry.interpretive && entry.state === "met");

  if (missingFacts.length > 0) {
    const labels = missingFacts.map((key) => facts[key]?.label ?? key.replace(/[._]/g, " "));
    return {
      decision: "insufficient_information",
      conditions,
      missingFacts,
      reasoning: `Required facts are missing: ${labels.join(", ")}. Applicability cannot be determined.`,
      requiresHumanReview: false,
    };
  }

  if (unmet.length > 0) {
    return {
      decision: "not_applicable",
      conditions,
      missingFacts,
      reasoning: `Not applicable because ${unmet
        .map((entry) => `${entry.label} ${entry.expected} (actual: ${entry.actual})`)
        .join("; ")}.`,
      requiresHumanReview: false,
    };
  }

  if (interpretiveMet.length > 0) {
    return {
      decision: "requires_human_interpretation",
      conditions,
      missingFacts,
      reasoning: `The condition ${interpretiveMet
        .map((entry) => entry.label)
        .join(", ")} depends on language that must be interpreted by a person.`,
      requiresHumanReview: true,
    };
  }

  if (unknownConditions.length > 0) {
    return {
      decision: "potentially_applicable",
      conditions,
      missingFacts,
      reasoning: `Potentially applicable: ${unknownConditions
        .map((entry) => entry.label)
        .join(", ")} could not be resolved from the available facts.`,
      requiresHumanReview: true,
    };
  }

  return {
    decision: "applicable",
    conditions,
    missingFacts,
    reasoning: "Every stated applicability condition is met.",
    requiresHumanReview: false,
  };
}

/** A finding may only be treated as a compliance conclusion when this is true. */
export function allowsDeterministicFinding(decision: ApplicabilityDecision): boolean {
  return decision === "applicable" || decision === "not_applicable";
}
