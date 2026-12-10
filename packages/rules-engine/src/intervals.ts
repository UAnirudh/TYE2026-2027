/**
 * Bounded reasoning over verified measurements.
 *
 * A drawing dimension is not always a point. A stated tolerance, a scanned
 * scale, or a range of plausible readings gives an interval instead. This
 * module answers a numeric requirement over such an interval:
 *
 *   entirely_true        every value in the interval satisfies the requirement
 *   entirely_false       no value in the interval satisfies it
 *   overlaps_threshold  some values satisfy it and some do not
 *   insufficient_information  the interval is missing, unverified, or malformed
 *
 * The classification is conservative and sound. For the supported operators
 * (`gt`, `gte`, `lt`, `lte`) the truth set is convex, so testing the two bounds
 * decides the whole interval. A conservative answer (`overlaps_threshold` where
 * a stricter reading might decide) abstains rather than guesses.
 *
 * Only a verified interval with an evidence pointer may decide a requirement.
 * An unverified or unsourced bound is treated as missing information. This
 * module never chooses legal precedence, never edits a rule, and never makes a
 * compliance or legal decision.
 */

import type { Fact } from "./types";

export type IntervalVerification = "verified" | "inferred" | "unverified";

export type NumericOperator = "gt" | "gte" | "lt" | "lte";

export type IntervalDecision =
  | "entirely_true"
  | "entirely_false"
  | "overlaps_threshold"
  | "insufficient_information"
  | "invalid_interval";

export interface VerifiedInterval {
  low: number;
  high: number;
  /** Defaults to true. An exclusive bound excludes its own value. */
  lowInclusive?: boolean;
  highInclusive?: boolean;
  verification: IntervalVerification;
  unit?: string;
  /**
   * Evidence pointers, for example `dver_plan:1`. A verified interval with no
   * pointer is treated as unsourced and cannot decide a requirement.
   */
  evidence: string[];
}

export interface IntervalComparison {
  factKey: string;
  op: NumericOperator;
  threshold: number;
  decision: IntervalDecision;
  /** Plain-language statement a reviewer or applicant can read. */
  reason: string;
  /** The additional verified fact that would settle an overlapping case. */
  resolvingFact: string | null;
  unit?: string;
}

function holds(value: number, op: NumericOperator, threshold: number): boolean {
  if (op === "gt") return value > threshold;
  if (op === "gte") return value >= threshold;
  if (op === "lt") return value < threshold;
  return value <= threshold;
}

function display(value: number, unit?: string): string {
  const rounded = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
  return unit ? `${rounded} ${unit}` : rounded;
}

export function isValidInterval(interval: VerifiedInterval): boolean {
  return (
    Number.isFinite(interval.low) &&
    Number.isFinite(interval.high) &&
    interval.low <= interval.high
  );
}

function compare(
  factKey: string,
  interval: VerifiedInterval,
  op: NumericOperator,
  threshold: number,
): IntervalComparison {
  const unit = interval.unit;
  const base = { factKey, op, threshold, unit, resolvingFact: null as string | null };
  const opText: Record<NumericOperator, string> = {
    gt: "greater than",
    gte: "at least",
    lt: "less than",
    lte: "at most",
  };

  if (!isValidInterval(interval)) {
    return {
      ...base,
      decision: "invalid_interval",
      reason: "The recorded interval is malformed (non-finite or reversed bounds), so it cannot be used.",
    };
  }
  if (interval.verification !== "verified") {
    return {
      ...base,
      decision: "insufficient_information",
      reason: `The interval for "${factKey}" is ${interval.verification}, not verified evidence. It cannot decide this requirement.`,
    };
  }
  if (interval.evidence.length === 0) {
    return {
      ...base,
      decision: "insufficient_information",
      reason: `The interval for "${factKey}" has no evidence pointer. It cannot decide this requirement.`,
    };
  }

  const increasing = op === "gt" || op === "gte";
  const atLow = holds(interval.low, op, threshold);
  const atHigh = holds(interval.high, op, threshold);
  const span = `[${display(interval.low, unit)}, ${display(interval.high, unit)}]`;

  if (increasing) {
    if (atLow) {
      return {
        ...base,
        decision: "entirely_true",
        reason: `Every value from ${span} is ${opText[op]} ${display(threshold, unit)}.`,
      };
    }
    if (!atHigh) {
      return {
        ...base,
        decision: "entirely_false",
        reason: `No value from ${span} is ${opText[op]} ${display(threshold, unit)}.`,
      };
    }
  } else {
    if (atHigh) {
      return {
        ...base,
        decision: "entirely_true",
        reason: `Every value from ${span} is ${opText[op]} ${display(threshold, unit)}.`,
      };
    }
    if (!atLow) {
      return {
        ...base,
        decision: "entirely_false",
        reason: `No value from ${span} is ${opText[op]} ${display(threshold, unit)}.`,
      };
    }
  }

  return {
    ...base,
    decision: "overlaps_threshold",
    resolvingFact: `Verify the exact value of "${factKey}", or whether it is ${opText[op]} ${display(threshold, unit)}.`,
    reason: `${span} crosses the threshold of ${display(threshold, unit)}, so the evidence does not settle whether the requirement is met.`,
  };
}

/** Classify one numeric comparison over a verified interval. */
export function compareInterval(
  interval: VerifiedInterval,
  op: NumericOperator,
  threshold: number,
  factKey: string,
): IntervalComparison {
  return compare(factKey, interval, op, threshold);
}

function severityRank(decision: IntervalDecision): number {
  if (decision === "invalid_interval") return 3;
  if (decision === "insufficient_information") return 2;
  if (decision === "overlaps_threshold") return 1;
  return 0;
}

/**
 * Combine interval decisions for a conjunction (`all`) or disjunction (`any`).
 * This is sound three-valued logic: it never turns an unknown into a decision.
 */
export function combineIntervalDecisions(
  decisions: IntervalDecision[],
  mode: "all" | "any",
): IntervalDecision {
  if (decisions.length === 0) return "insufficient_information";
  if (decisions.includes("invalid_interval")) return "invalid_interval";
  if (mode === "all") {
    if (decisions.every((decision) => decision === "entirely_true")) return "entirely_true";
    if (decisions.some((decision) => decision === "entirely_false")) return "entirely_false";
    if (decisions.some((decision) => decision === "insufficient_information")) return "insufficient_information";
    return "overlaps_threshold";
  }
  if (decisions.some((decision) => decision === "entirely_true")) return "entirely_true";
  if (decisions.every((decision) => decision === "entirely_false")) return "entirely_false";
  if (decisions.some((decision) => decision === "insufficient_information")) return "insufficient_information";
  return "overlaps_threshold";
}

/** True when the interval can decide the requirement without a person. */
export function isConclusive(decision: IntervalDecision): boolean {
  return decision === "entirely_true" || decision === "entirely_false";
}

/**
 * Build a point interval from a verified fact with a document evidence pointer.
 * Returns null when the fact is not verified, not numeric, or has no page
 * pointer, so callers must treat it as unknown rather than assume a value.
 */
export function intervalFromFact(fact: Fact): VerifiedInterval | null {
  if (fact.confidence !== "verified") return null;
  if (typeof fact.value !== "number" || !Number.isFinite(fact.value)) return null;
  if (!fact.documentVersionId || fact.pageNo === undefined || fact.pageNo === null) return null;
  return {
    low: fact.value,
    high: fact.value,
    verification: "verified",
    unit: fact.unit,
    evidence: [`${fact.documentVersionId}:${fact.pageNo}`],
  };
}

/**
 * Rank the decisions a reviewer should see first: invalid and unresolved
 * evidence before overlapping thresholds.
 */
export function mostSevereDecision(decisions: IntervalDecision[]): IntervalDecision {
  return decisions.reduce<IntervalDecision>(
    (worst, decision) => (severityRank(decision) > severityRank(worst) ? decision : worst),
    "entirely_true",
  );
}
