/**
 * View model for a finding's recorded uncertainty.
 *
 * The pipeline stores a structured determination on each finding. It is only
 * useful to a reviewer if the screen can show which conditions were satisfied,
 * which were not, and what would resolve them. This module parses that JSON
 * defensively and provides plain-language labels, so a malformed or older record
 * renders as "no recorded assessment" instead of crashing the review page.
 *
 * It intentionally does not import `@civiclayer/document-intelligence`: that
 * package pulls database code and must not reach a client component.
 */

export type ConditionState = "satisfied" | "unsatisfied" | "unknown";

export interface FindingUncertaintyCondition {
  id: string;
  label: string;
  state: ConditionState;
  detail: string;
  blocking: boolean;
}

export interface FindingUncertainty {
  posture: "supported" | "needs_human_confirmation" | "abstained";
  label: string;
  conditions: FindingUncertaintyCondition[];
  abstained: boolean;
  abstentionReason: string | null;
  resolvingInformation: string[];
  reviewerAction: string;
}

const STATES: ConditionState[] = ["satisfied", "unsatisfied", "unknown"];
const POSTURES: FindingUncertainty["posture"][] = ["supported", "needs_human_confirmation", "abstained"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function parseCondition(value: unknown): FindingUncertaintyCondition | null {
  if (!isRecord(value)) return null;
  const state = asString(value.state);
  if (!STATES.includes(state as ConditionState)) return null;
  const label = asString(value.label);
  if (!label) return null;
  return {
    id: asString(value.id) || label,
    label,
    state: state as ConditionState,
    detail: asString(value.detail),
    blocking: value.blocking === true,
  };
}

/** Parse a stored `uncertainty_json` value, or return null when it is unusable. */
export function parseFindingUncertainty(value: string | null | undefined): FindingUncertainty | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  const posture = asString(parsed.posture);
  if (!POSTURES.includes(posture as FindingUncertainty["posture"])) return null;
  const conditions = Array.isArray(parsed.conditions)
    ? parsed.conditions.map(parseCondition).filter((entry): entry is FindingUncertaintyCondition => entry !== null)
    : [];
  if (conditions.length === 0) return null;
  return {
    posture: posture as FindingUncertainty["posture"],
    label: asString(parsed.label),
    conditions,
    abstained: parsed.abstained === true || posture === "abstained",
    abstentionReason: asString(parsed.abstentionReason) || null,
    resolvingInformation: asStringArray(parsed.resolvingInformation),
    reviewerAction: asString(parsed.reviewerAction),
  };
}

export function postureLabel(posture: FindingUncertainty["posture"]): string {
  switch (posture) {
    case "supported":
      return "Evidence supports this finding";
    case "needs_human_confirmation":
      return "Usable with confirmation";
    default:
      return "Not concluded";
  }
}

/**
 * Tone for the posture badge. Abstention is deliberately neutral, not danger:
 * the check did not find a violation, it declined to conclude. Rendering it red
 * would read as an accusation the system never made.
 */
export function postureTone(posture: FindingUncertainty["posture"]): "success" | "warning" | "neutral" {
  if (posture === "supported") return "success";
  if (posture === "needs_human_confirmation") return "warning";
  return "neutral";
}

export function conditionStateLabel(state: ConditionState): string {
  if (state === "satisfied") return "Met";
  if (state === "unsatisfied") return "Not met";
  return "Unknown";
}

/** Conditions a reviewer still has to resolve, blocking ones first. */
export function outstandingConditions(uncertainty: FindingUncertainty): FindingUncertaintyCondition[] {
  return uncertainty.conditions
    .filter((condition) => condition.state !== "satisfied")
    .sort((left, right) => Number(right.blocking) - Number(left.blocking));
}
