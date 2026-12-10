/**
 * Counterexamples for a proposed rule change.
 *
 * A rule-migration review needs more than "equivalent" or "different". It needs
 * a concrete synthetic input that shows what changed, so a person can judge
 * whether the change is intended. This module produces that example from the
 * same bounded comparison the rule-equivalence module uses.
 *
 * Priority is a numeric boundary case, because threshold edits are the most
 * common migration and a midpoint between the old and new threshold is easy to
 * read. When no numeric boundary separates the rules, the first witness from
 * the canonical domain is formatted instead.
 *
 * The example is synthetic. It is not an application record, not a decision,
 * and never publishes a rule. A person approves any migration.
 */

import { compareRuleLogic, type RuleOutcomeRecord } from "./equivalence";
import { evaluateRule } from "./evaluate";
import { asNumber } from "./units";
import type { ComplianceRule, Condition, FactMap, FactValue, RuleLogic } from "./types";

export type CounterexampleKind = "numeric_threshold" | "logic";

export interface BehaviorExample {
  values: Record<string, FactValue>;
  previous: RuleOutcomeRecord;
  proposed: RuleOutcomeRecord;
}

export interface RuleCounterexample extends BehaviorExample {
  kind: CounterexampleKind;
  /** Human-readable synthetic scenario. Never an application record. */
  narrative: string;
}

export interface CounterexampleResult {
  decision: "different" | "equivalent" | "undecided";
  example: RuleCounterexample | null;
  casesChecked: number;
  reason: string | null;
  limitations: string[];
}

export interface CounterexampleOptions {
  maxCases?: number;
  /** Optional units for readable narrative values, keyed by fact. */
  units?: Record<string, string>;
}

const NUMERIC_OPS = new Set<Condition["op"]>(["gt", "gte", "lt", "lte"]);

function conditionsOf(logic: RuleLogic): Condition[] {
  return [...(logic.appliesWhen ?? []), ...(logic.all ?? []), ...(logic.any ?? [])];
}

function ruleFor(key: string, logic: RuleLogic): ComplianceRule {
  return {
    key,
    name: key,
    description: "",
    category: "administrative",
    severity: "low",
    requirementKey: key,
    logic,
    version: 1,
  };
}

function evaluate(rule: ComplianceRule, values: Record<string, FactValue>): RuleOutcomeRecord {
  const facts: FactMap = {};
  for (const [key, value] of Object.entries(values)) {
    facts[key] = { key, label: key.replace(/[._]/g, " "), value, source: "system" };
  }
  const evaluation = evaluateRule(rule, facts);
  return { outcome: evaluation.outcome, checked: evaluation.checked, message: evaluation.message };
}

function differs(previous: RuleOutcomeRecord, proposed: RuleOutcomeRecord): boolean {
  return previous.outcome !== proposed.outcome || previous.checked !== proposed.checked;
}

/**
 * A value that lets a rule run: numeric thresholds, the first literal for an
 * equality, and a placeholder for presence checks. It is deliberately generic;
 * it only supports a readable counterexample.
 */
function supportingValue(condition: Condition): FactValue {
  if (NUMERIC_OPS.has(condition.op)) {
    const threshold = asNumber(Array.isArray(condition.value) ? condition.value[0] : condition.value);
    return threshold ?? 0;
  }
  const first = Array.isArray(condition.value) ? condition.value[0] : condition.value;
  if (condition.op === "missing") return null;
  if (condition.op === "exists") return "__provided__";
  if (first === undefined) return "__provided__";
  return first;
}

function supportingAssignment(logics: RuleLogic[]): Record<string, FactValue> {
  const values: Record<string, FactValue> = {};
  for (const logic of logics) {
    for (const condition of conditionsOf(logic)) {
      if (!(condition.fact in values)) values[condition.fact] = supportingValue(condition);
    }
    for (const key of logic.requires ?? []) {
      if (!(key in values)) values[key] = 1;
    }
  }
  return values;
}

function numericThresholds(logics: RuleLogic[]): Map<string, Set<number>> {
  const thresholds = new Map<string, Set<number>>();
  for (const logic of logics) {
    for (const condition of conditionsOf(logic)) {
      if (!NUMERIC_OPS.has(condition.op)) continue;
      const values = Array.isArray(condition.value) ? condition.value : [condition.value];
      for (const value of values) {
        const numeric = asNumber(value);
        if (numeric === null) continue;
        const existing = thresholds.get(condition.fact) ?? new Set<number>();
        existing.add(numeric);
        thresholds.set(condition.fact, existing);
      }
    }
  }
  return thresholds;
}

function boundaryCandidates(values: Set<number>): number[] {
  const sorted = [...values].sort((left, right) => left - right);
  const candidates = new Set<number>();
  for (const value of sorted) {
    candidates.add(value);
    candidates.add(value - 0.5);
    candidates.add(value + 0.5);
  }
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const left = sorted[index] as number;
    const right = sorted[index + 1] as number;
    candidates.add((left + right) / 2);
  }
  return [...candidates].sort((left, right) => Math.abs(left) - Math.abs(right));
}

function formatValue(value: FactValue, unit?: string): string {
  if (value === null || value === undefined) return "not provided";
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") return unit ? `${value} ${unit}` : String(value);
  return unit ? `${value} ${unit}` : value;
}

function narrative(
  example: BehaviorExample,
  units: Record<string, string>,
): string {
  const inputs = Object.entries(example.values)
    .filter(([, value]) => value !== "__provided__")
    .map(([key, value]) => `${key.replace(/[._]/g, " ")} = ${formatValue(value, units[key])}`)
    .join(", ");
  const previous = `${example.previous.outcome}${example.previous.checked ? "" : " (not checked)"}: ${example.previous.message}`;
  const proposed = `${example.proposed.outcome}${example.proposed.checked ? "" : " (not checked)"}: ${example.proposed.message}`;
  return `Synthetic input: ${inputs || "no facts"}. Previous rule: ${previous} Proposed rule: ${proposed}`;
}

function numericExample(
  previous: RuleLogic,
  proposed: RuleLogic,
  units: Record<string, string>,
): RuleCounterexample | null {
  const thresholds = numericThresholds([previous, proposed]);
  if (thresholds.size === 0) return null;
  const base = supportingAssignment([previous, proposed]);
  const previousRule = ruleFor("previous", previous);
  const proposedRule = ruleFor("proposed", proposed);

  for (const factKey of [...thresholds.keys()].sort()) {
    const values = thresholds.get(factKey);
    if (!values) continue;
    for (const candidate of boundaryCandidates(values)) {
      const assignment = { ...base, [factKey]: candidate };
      const previousOutcome = evaluate(previousRule, assignment);
      const proposedOutcome = evaluate(proposedRule, assignment);
      // Only claim a numeric threshold change when both rules actually ran the
      // numeric check. If one abstained on applicability, the difference is not
      // the number and the generic witness below explains it better.
      if (!previousOutcome.checked || !proposedOutcome.checked) continue;
      if (!differs(previousOutcome, proposedOutcome)) continue;
      const example: BehaviorExample = {
        values: assignment,
        previous: previousOutcome,
        proposed: proposedOutcome,
      };
      return { ...example, kind: "numeric_threshold", narrative: narrative(example, units) };
    }
  }
  return null;
}

/**
 * Generate a synthetic case where two rule versions behave differently.
 * Returns `equivalent` or `undecided` honestly when no witness exists or the
 * expression is outside the supported language.
 */
export function generateRuleCounterexample(
  previous: RuleLogic,
  proposed: RuleLogic,
  options: CounterexampleOptions = {},
): CounterexampleResult {
  const units = options.units ?? {};
  const comparison = compareRuleLogic(previous, proposed, { maxCases: options.maxCases });
  const limitations = [
    "The counterexample is synthetic and is not an application record or a decision.",
    "It uses only the supported condition operators and the literals named by both rules.",
    "A person must judge whether the behaviour change is intended before publication.",
  ];

  if (comparison.decision === "undecided") {
    return {
      decision: "undecided",
      example: null,
      casesChecked: comparison.casesChecked,
      reason: comparison.reason,
      limitations,
    };
  }

  if (comparison.decision === "equivalent") {
    return {
      decision: "equivalent",
      example: null,
      casesChecked: comparison.casesChecked,
      reason: comparison.reason,
      limitations,
    };
  }

  const numeric = numericExample(previous, proposed, units);
  if (numeric) {
    return {
      decision: "different",
      example: numeric,
      casesChecked: comparison.casesChecked,
      reason: comparison.reason,
      limitations,
    };
  }

  if (comparison.witness) {
    const values = comparison.witness.values as Record<string, FactValue>;
    const example: BehaviorExample = {
      values,
      previous: comparison.witness.left,
      proposed: comparison.witness.right,
    };
    return {
      decision: "different",
      example: { ...example, kind: "logic", narrative: narrative(example, units) },
      casesChecked: comparison.casesChecked,
      reason: comparison.reason,
      limitations,
    };
  }

  return {
    decision: "different",
    example: null,
    casesChecked: comparison.casesChecked,
    reason: "The rules differ, but no supported witness could be rendered. Review the change manually.",
    limitations,
  };
}

/** True when a finite, non-empty example differs on a numeric fact threshold. */
export function isNumericThresholdExample(example: RuleCounterexample): boolean {
  return (
    example.kind === "numeric_threshold" &&
    Object.values(example.values).some((value) => typeof value === "number")
  );
}
