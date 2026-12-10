/**
 * Bounded regulatory rule equivalence.
 *
 * Two supported rule expressions are compared over a finite, canonical domain:
 * every numeric threshold named by either rule, a point strictly between each
 * pair, one point outside each end, every string or boolean literal, one value
 * that is none of them, and the missing value. For the supported operators this
 * partition is sound: if no representative differs, the rules agree on the
 * whole domain. If a representative differs, its values are a witness.
 *
 * Limits are reported, not hidden. `contains` (substring matching) has an
 * unbounded string domain, so a comparison that uses it returns `undecided`.
 * Exceeding the case budget also returns `undecided`.
 *
 * A result never replaces an approved rule by itself. It is evidence for a
 * person reviewing a rule migration.
 */

import type { AssessmentOutcome } from "@civiclayer/contracts";
import { evaluateRule } from "./evaluate";
import { asNumber } from "./units";
import type { ComplianceRule, Condition, FactMap, FactValue, RuleLogic } from "./types";

export type EquivalenceDecision = "equivalent" | "different" | "undecided";

export interface RuleOutcomeRecord {
  outcome: AssessmentOutcome;
  checked: boolean;
  message: string;
}

export interface EquivalenceWitness {
  values: Record<string, string | number | boolean | null>;
  left: RuleOutcomeRecord;
  right: RuleOutcomeRecord;
}

export interface RuleComparison {
  decision: EquivalenceDecision;
  casesChecked: number;
  facts: string[];
  witness: EquivalenceWitness | null;
  reason: string | null;
  limitations: string[];
}

export interface CompareOptions {
  /** Maximum combinations evaluated. Default 20,000. */
  maxCases?: number;
}

const SUPPORTED_OPS = new Set<Condition["op"]>([
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "exists",
  "missing",
  "in",
  "not_in",
  "one_of",
]);

interface FactDomain {
  numeric: Set<number>;
  strings: Set<string>;
  booleans: Set<boolean>;
}

function conditionsOf(logic: RuleLogic): Condition[] {
  return [...(logic.appliesWhen ?? []), ...(logic.all ?? []), ...(logic.any ?? [])];
}

function factNames(logic: RuleLogic): string[] {
  const names = new Set<string>(logic.requires ?? []);
  for (const condition of conditionsOf(logic)) names.add(condition.fact);
  return [...names].sort();
}

function collectDomains(logics: RuleLogic[]): Map<string, FactDomain> {
  const domains = new Map<string, FactDomain>();
  const domainFor = (key: string): FactDomain => {
    const existing = domains.get(key);
    if (existing) return existing;
    const created: FactDomain = { numeric: new Set(), strings: new Set(), booleans: new Set() };
    domains.set(key, created);
    return created;
  };

  for (const logic of logics) {
    for (const condition of conditionsOf(logic)) {
      const domain = domainFor(condition.fact);
      const values = Array.isArray(condition.value)
        ? condition.value
        : condition.value === undefined
          ? []
          : [condition.value];
      if (condition.op === "gt" || condition.op === "gte" || condition.op === "lt" || condition.op === "lte") {
        for (const value of values) {
          const numeric = asNumber(value);
          if (numeric !== null) domain.numeric.add(numeric);
        }
        continue;
      }
      for (const value of values) {
        if (typeof value === "number") {
          domain.numeric.add(value);
        } else if (typeof value === "boolean") {
          domain.booleans.add(value);
        } else if (typeof value === "string") {
          const numeric = asNumber(value);
          // A numeric literal in eq/neq participates in the numeric partition;
          // a string literal stays in the string partition.
          if (numeric !== null && /^-?\d+(?:\.\d+)?$/.test(value.trim())) domain.numeric.add(numeric);
          domain.strings.add(value);
        }
      }
    }
  }
  return domains;
}

function stringSentinel(values: Set<string>): string {
  let candidate = "__civiclayer_other__";
  let suffix = 0;
  while (values.has(candidate)) {
    suffix += 1;
    candidate = `__civiclayer_other_${suffix}__`;
  }
  return candidate;
}

function candidatesFor(domain: FactDomain | undefined): FactValue[] {
  const candidates: FactValue[] = [null];
  if (!domain) return [...candidates, "__civiclayer_present__"];
  const numeric = [...domain.numeric].sort((left, right) => left - right);
  if (numeric.length > 0) {
    const points = new Set<number>();
    const first = numeric[0] as number;
    const last = numeric[numeric.length - 1] as number;
    points.add(first - 1);
    points.add(last + 1);
    for (let index = 0; index < numeric.length; index += 1) {
      const value = numeric[index] as number;
      points.add(value);
      const next = numeric[index + 1];
      if (next !== undefined) points.add((value + next) / 2);
    }
    for (const point of points) candidates.push(Number.isInteger(point) ? point : Number(point.toFixed(6)));
  }
  for (const value of domain.strings) candidates.push(value);
  if (domain.booleans.size > 0) {
    candidates.push(true, false);
  } else {
    candidates.push("__civiclayer_present__");
  }
  if (domain.strings.size > 0) candidates.push(stringSentinel(domain.strings));
  return candidates;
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

function outcomeOf(rule: ComplianceRule, values: Record<string, FactValue>): RuleOutcomeRecord {
  const facts: FactMap = {};
  for (const [key, value] of Object.entries(values)) {
    facts[key] = { key, label: key.replace(/[._]/g, " "), value, source: "system" };
  }
  const evaluation = evaluateRule(rule, facts);
  return { outcome: evaluation.outcome, checked: evaluation.checked, message: evaluation.message };
}

/** Compare two supported rule definitions over the canonical domain. */
export function compareRuleLogic(left: RuleLogic, right: RuleLogic, options: CompareOptions = {}): RuleComparison {
  const limitations: string[] = [
    "Bounded to the supported condition operators and to values derived from the literals in both rules.",
    "The comparison is semantic for this expression language. It is not a formal proof for legal text and it never publishes a rule change.",
  ];
  for (const logic of [left, right]) {
    for (const condition of conditionsOf(logic)) {
      if (condition.op === "contains") {
        return {
          decision: "undecided",
          casesChecked: 0,
          facts: factNames(logic),
          witness: null,
          reason: "Substring matching has an unbounded domain, so equivalence cannot be established.",
          limitations,
        };
      }
      if (!SUPPORTED_OPS.has(condition.op)) {
        return {
          decision: "undecided",
          casesChecked: 0,
          facts: factNames(logic),
          witness: null,
          reason: `Operator "${condition.op}" is outside the supported comparison language.`,
          limitations,
        };
      }
    }
  }

  const facts = [...new Set([...factNames(left), ...factNames(right)])].sort();
  const domains = collectDomains([left, right]);
  const optionsPerFact = facts.map((key) => candidatesFor(domains.get(key)));
  const totalCases = optionsPerFact.reduce((product, optionsForFact) => product * Math.max(1, optionsForFact.length), 1);
  const maxCases = options.maxCases ?? 20_000;
  if (totalCases > maxCases) {
    return {
      decision: "undecided",
      casesChecked: 0,
      facts,
      witness: null,
      reason: `The canonical domain needs ${totalCases} cases, above the ${maxCases} budget. Compare a smaller expression or review manually.`,
      limitations,
    };
  }

  const leftRule = ruleFor("left", left);
  const rightRule = ruleFor("right", right);
  let checked = 0;

  const walk = (index: number, values: Record<string, FactValue>): EquivalenceWitness | null => {
    if (index === facts.length) {
      checked += 1;
      const leftOutcome = outcomeOf(leftRule, values);
      const rightOutcome = outcomeOf(rightRule, values);
      if (leftOutcome.outcome !== rightOutcome.outcome || leftOutcome.checked !== rightOutcome.checked) {
        return {
          values: Object.fromEntries(
            Object.entries(values).map(([key, value]) => [key, value === undefined ? null : value]),
          ) as Record<string, string | number | boolean | null>,
          left: leftOutcome,
          right: rightOutcome,
        };
      }
      return null;
    }
    const key = facts[index] as string;
    for (const value of optionsPerFact[index] ?? [null]) {
      values[key] = value;
      const witness = walk(index + 1, values);
      if (witness) return witness;
    }
    delete values[key];
    return null;
  };

  const witness = walk(0, {});
  return {
    decision: witness ? "different" : "equivalent",
    casesChecked: checked,
    facts,
    witness,
    reason: witness
      ? "The rules disagree on at least one representative input."
      : `The rules agree on all ${checked} representative inputs.`,
    limitations,
  };
}

/** Compare two complete definitions, including their requirement identity. */
export function compareRules(left: ComplianceRule, right: ComplianceRule, options: CompareOptions = {}): RuleComparison {
  const comparison = compareRuleLogic(left.logic, right.logic, options);
  if (left.requirementKey !== right.requirementKey) {
    return {
      ...comparison,
      decision: "different",
      witness: null,
      reason: `The rules target different requirements (${left.requirementKey} vs ${right.requirementKey}).`,
    };
  }
  return comparison;
}
