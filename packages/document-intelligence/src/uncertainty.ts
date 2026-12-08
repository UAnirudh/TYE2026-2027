/**
 * Determination uncertainty.
 *
 * The product must never present a confidence percentage as if it were a
 * probability, and it must never let "nobody checked" read the same as "checked
 * and fine". This module takes the evidence verification and applicability
 * results for one candidate finding and produces the disposition the UI and the
 * database record:
 *
 *   supported               the trail supports the recommendation
 *   needs_human_confirmation the trail is usable but has a named gap
 *   abstained                the system declines to assert anything
 *
 * Abstention is explicit and carries the information that would resolve it.
 * There are no scores, no percentages, and no inferred probabilities.
 */

import type { EvidenceCheck, EvidenceVerification } from "./evidence-verification";
import type { ApplicabilityAssessment } from "@civiclayer/rules-engine";

export type DeterminationPosture = "supported" | "needs_human_confirmation" | "abstained";

export type DeterminationLabel = "evidence_verified" | "needs_confirmation" | "insufficient_evidence";

export type UncertaintyConditionId =
  | "document_located"
  | "excerpt_quoted"
  | "citation_approved"
  | "citation_in_force"
  | "numbers_supported"
  | "facts_complete"
  | "applicability_decided"
  | "cross_document_agreement";

export type ConditionPosture = "satisfied" | "unsatisfied" | "unknown";

export interface UncertaintyCondition {
  id: UncertaintyConditionId;
  label: string;
  state: ConditionPosture;
  detail: string;
  /** True when an unsatisfied state rules out any conclusion. */
  blocking: boolean;
}

export interface DeterminationAssessment {
  posture: DeterminationPosture;
  label: DeterminationLabel;
  conditions: UncertaintyCondition[];
  abstained: boolean;
  abstentionReason: string | null;
  /** Concrete items that would let this determination be made. */
  resolvingInformation: string[];
  /** What a reviewer should do next, in one sentence. */
  reviewerAction: string;
  limitations: string[];
}

export interface DeterminationInput {
  verification: EvidenceVerification;
  /** Applicability result, when the rule declares scope conditions. */
  applicability: ApplicabilityAssessment | null;
  /** Fact labels the rule required but the submission did not supply. */
  missingFacts: string[];
  /** True when the finding asserts a fact rather than requesting information. */
  isActionable: boolean;
  /** Declared values that disagree with the drawings, if the caller detected any. */
  contradictions?: string[];
}

const CONDITION_LABELS: Record<UncertaintyConditionId, string> = {
  document_located: "Cited document region is located",
  excerpt_quoted: "Quoted excerpt is on the cited page",
  citation_approved: "Citation is an approved regulation",
  citation_in_force: "Citation was in force on the submission date",
  numbers_supported: "Numbers in the finding appear in the cited material",
  facts_complete: "Every fact the check requires is supplied",
  applicability_decided: "Applicability is decided, not assumed",
  cross_document_agreement: "Documents agree with the application",
};

/** Condition ids that mirror a verification check rather than a computed fact. */
type CheckConditionId = Extract<
  UncertaintyConditionId,
  "document_located" | "excerpt_quoted" | "citation_approved" | "citation_in_force" | "numbers_supported"
>;

function stateFromStatus(status: EvidenceCheck["status"]): ConditionPosture {
  if (status === "pass") return "satisfied";
  if (status === "fail") return "unsatisfied";
  return "unknown";
}

/**
 * Build the condition for a verification check, emitting nothing when that check
 * never ran. Reporting "not re-examined" as an unresolved condition would
 * manufacture a gap the record never had: the citation gate runs before a
 * finding exists, and verification stops early once the trail is unusable.
 */
function conditionFromCheck(
  verification: EvidenceVerification,
  id: CheckConditionId,
  checkId: EvidenceCheck["id"],
  blocking: boolean,
): UncertaintyCondition[] {
  const check = verification.checks.find((entry) => entry.id === checkId);
  if (!check) return [];
  return [{ id, label: CONDITION_LABELS[id], state: stateFromStatus(check.status), detail: check.detail, blocking }];
}

/**
 * Interpretive or under-specified applicability is an abstention from a
 * compliance conclusion, but it is not a failure of the applicant's submission.
 */
function applicabilityState(
  applicability: ApplicabilityAssessment | null,
): { state: ConditionPosture; detail: string; blocking: boolean } {
  if (!applicability) {
    return {
      state: "satisfied",
      detail: "The rule has no scope conditions, so it applies to every submission of this type.",
      blocking: false,
    };
  }
  switch (applicability.decision) {
    case "applicable":
      return { state: "satisfied", detail: "Every stated applicability condition is met.", blocking: false };
    case "not_applicable":
      return {
        state: "satisfied",
        detail: "The requirement is definitively out of scope for this project.",
        blocking: false,
      };
    case "requires_human_interpretation":
      return { state: "unsatisfied", detail: applicability.reasoning, blocking: true };
    case "insufficient_information":
      return { state: "unknown", detail: applicability.reasoning, blocking: true };
    case "potentially_applicable":
    default:
      return { state: "unknown", detail: applicability.reasoning, blocking: true };
  }
}

export function assessDetermination(input: DeterminationInput): DeterminationAssessment {
  const contradictions = input.contradictions ?? [];
  const applicability = applicabilityState(input.applicability);
  const conditions: UncertaintyCondition[] = [
    // An information request or a satisfied record that rests on declared or
    // system-derived values has no document region by design. Requiring one
    // would turn every such record into an abstention, which overstates the gap
    // in the opposite direction.
    ...conditionFromCheck(input.verification, "document_located", "document_present", input.isActionable),
    ...conditionFromCheck(input.verification, "excerpt_quoted", "excerpt_present", false),
    // The pipeline's citation gate has already passed by the time a finding
    // exists, so an emitted citation condition is one the record depends on.
    ...conditionFromCheck(input.verification, "citation_approved", "citation_present", true),
    ...conditionFromCheck(input.verification, "citation_in_force", "citation_in_force", true),
    ...conditionFromCheck(input.verification, "numbers_supported", "numeric_support", false),
    {
      id: "facts_complete",
      label: CONDITION_LABELS.facts_complete,
      state: input.missingFacts.length === 0 ? "satisfied" : "unsatisfied",
      detail:
        input.missingFacts.length === 0
          ? "The check ran with every fact it requires."
          : `The check could not run because ${input.missingFacts.join(", ")} ${input.missingFacts.length === 1 ? "is" : "are"} not supplied.`,
      blocking: false,
    },
    {
      id: "applicability_decided",
      label: CONDITION_LABELS.applicability_decided,
      state: applicability.state,
      detail: applicability.detail,
      blocking: applicability.blocking,
    },
    {
      id: "cross_document_agreement",
      label: CONDITION_LABELS.cross_document_agreement,
      state: contradictions.length === 0 ? "satisfied" : "unsatisfied",
      detail:
        contradictions.length === 0
          ? "No conflicting values were detected between the application and the drawings."
          : `Conflicting values were detected: ${contradictions.join("; ")}.`,
      blocking: contradictions.length > 0,
    },
  ];

  const blockingUnsatisfied = conditions.filter((entry) => entry.blocking && entry.state !== "satisfied");
  const gaps = conditions.filter((entry) => !entry.blocking && entry.state !== "satisfied");
  const unverifiedTrail =
    input.verification.quality === "contradictory" ||
    (input.isActionable &&
      (input.verification.quality === "unverified" || input.verification.quality === "missing"));

  const resolvingInformation: string[] = [];
  for (const condition of conditions) {
    switch (condition.id) {
      case "document_located":
        if (condition.state !== "satisfied") {
          resolvingInformation.push("A readable upload of the document the finding cites, at the reviewed version.");
        }
        break;
      case "excerpt_quoted":
        if (condition.state !== "satisfied") {
          resolvingInformation.push("The exact text from the drawing that the finding relies on.");
        }
        break;
      case "citation_approved":
        if (condition.state !== "satisfied") {
          resolvingInformation.push("An approved regulation section linked to this rule.");
        }
        break;
      case "citation_in_force":
        if (condition.state !== "satisfied") {
          // A draft or superseded regulation is not fixed by finding a different
          // edition; it needs an approved section before it can support anything.
          resolvingInformation.push(
            /not approved/i.test(condition.detail)
              ? "An approved regulation section linked to this rule."
              : "The code edition that was in force on the submission date.",
          );
        }
        break;
      case "numbers_supported":
        if (condition.state !== "satisfied") {
          resolvingInformation.push("The source measurement behind each value quoted in the finding.");
        }
        break;
      case "facts_complete":
        if (condition.state !== "satisfied") {
          resolvingInformation.push(`Missing submission facts: ${input.missingFacts.join(", ")}.`);
        }
        break;
      case "applicability_decided":
        if (condition.state !== "satisfied") {
          resolvingInformation.push(
            "A reviewer decision on whether this requirement applies to the project at all.",
          );
        }
        break;
      case "cross_document_agreement":
        if (condition.state !== "satisfied") {
          resolvingInformation.push("A corrected drawing or a corrected application value, so the two agree.");
        }
        break;
    }
  }

  let posture: DeterminationPosture;
  let abstentionReason: string | null = null;

  if (blockingUnsatisfied.length > 0 || unverifiedTrail) {
    posture = "abstained";
    abstentionReason =
      blockingUnsatisfied.length > 0
        ? `No conclusion is asserted: ${blockingUnsatisfied.map((entry) => entry.label.toLowerCase()).join("; ")}.`
        : "No conclusion is asserted because the evidence trail does not support one.";
  } else if (gaps.length > 0) {
    posture = "needs_human_confirmation";
  } else {
    posture = "supported";
  }

  const label: DeterminationLabel =
    posture === "supported"
      ? "evidence_verified"
      : posture === "needs_human_confirmation"
        ? "needs_confirmation"
        : "insufficient_evidence";

  const reviewerAction =
    posture === "supported"
      ? "Review the cited page and record a disposition; this is a recommendation, not a decision."
      : posture === "needs_human_confirmation"
        ? `Confirm the outstanding item(s) before relying on this finding: ${gaps
            .map((entry) => entry.label.toLowerCase())
            .join("; ")}.`
        : input.isActionable
          ? "Treat this as an information request, not a compliance conclusion, until the missing material is supplied."
          : "Do not rely on this check; it did not establish anything about the submission.";

  const limitations = [...new Set(input.verification.limitations)];
  if (posture === "abstained" && input.isActionable) {
    limitations.push("The system abstained; the outstanding question must be resolved by a person.");
  }

  return {
    posture,
    label,
    conditions,
    abstained: posture === "abstained",
    abstentionReason,
    resolvingInformation: [...new Set(resolvingInformation)],
    reviewerAction,
    limitations,
  };
}

/** One-line summary that distinguishes "no issue" from "could not check". */
export function summariseDetermination(assessment: DeterminationAssessment): string {
  if (assessment.posture === "abstained") {
    return `Not concluded: ${assessment.abstentionReason ?? "insufficient evidence"}`;
  }
  if (assessment.posture === "needs_human_confirmation") {
    return "Usable with confirmation: the evidence trail has a named gap.";
  }
  return "Evidence located and cited; awaiting reviewer disposition.";
}
