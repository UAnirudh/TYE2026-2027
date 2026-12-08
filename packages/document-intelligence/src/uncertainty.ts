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

import type { EvidenceVerification } from "./evidence-verification";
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

function checkState(
  verification: EvidenceVerification,
  id: "document_present" | "excerpt_present" | "citation_present" | "citation_in_force" | "numeric_support",
): ConditionPosture {
  const check = verification.checks.find((entry) => entry.id === id);
  if (!check) return "unknown";
  if (check.status === "pass") return "satisfied";
  if (check.status === "fail") return "unsatisfied";
  return "unknown";
}

function detailFor(
  verification: EvidenceVerification,
  id: "document_present" | "excerpt_present" | "citation_present" | "citation_in_force" | "numeric_support",
  fallback: string,
): string {
  return verification.checks.find((entry) => entry.id === id)?.detail ?? fallback;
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
  // verifyEvidence short-circuits when a finding cites nothing, so a missing
  // check means "never examined", not "examined and unknown". Only a check that
  // actually ran can block on its state; the pipeline's citation gate has
  // already suppressed findings that lack an approved section.
  const ran = (id: UncertaintyConditionId): boolean => {
    const verifyId =
      id === "citation_approved" ? "citation_present" : id === "citation_in_force" ? "citation_in_force" : null;
    if (!verifyId) return true;
    return input.verification.checks.some((entry) => entry.id === verifyId);
  };

  const conditions: UncertaintyCondition[] = [
    {
      id: "document_located",
      label: CONDITION_LABELS.document_located,
      state: checkState(input.verification, "document_present"),
      detail: detailFor(input.verification, "document_present", "No document check was recorded."),
      // An information request or a satisfied record that rests on declared or
      // system-derived values has no document region by design. Requiring one
      // would turn every such record into an abstention, which overstates the
      // gap in the opposite direction.
      blocking: input.isActionable,
    },
    {
      id: "excerpt_quoted",
      label: CONDITION_LABELS.excerpt_quoted,
      state: checkState(input.verification, "excerpt_present"),
      detail: detailFor(input.verification, "excerpt_present", "No excerpt check was recorded."),
      blocking: false,
    },
    {
      id: "citation_approved",
      label: CONDITION_LABELS.citation_approved,
      state: checkState(input.verification, "citation_present"),
      detail: detailFor(input.verification, "citation_present", "The citation was not re-examined for this record; the pipeline citation gate already ran."),
      blocking: ran("citation_approved"),
    },
    {
      id: "citation_in_force",
      label: CONDITION_LABELS.citation_in_force,
      state: checkState(input.verification, "citation_in_force"),
      detail: detailFor(input.verification, "citation_in_force", "The code edition was not re-examined for this record."),
      blocking: ran("citation_in_force"),
    },
    {
      id: "numbers_supported",
      label: CONDITION_LABELS.numbers_supported,
      state: checkState(input.verification, "numeric_support"),
      detail: detailFor(input.verification, "numeric_support", "Numbers in the finding were not checked."),
      blocking: false,
    },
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

  // A condition backed by a verification check only exists when that check ran.
  // Reporting "not re-examined" as an unresolved condition would manufacture a
  // gap the record never had: the citation gate runs before a finding exists,
  // and verification stops early once the trail is unusable.
  const VERIFY_CHECK: Partial<Record<UncertaintyCondition["id"], string>> = {
    document_located: "document_present",
    excerpt_quoted: "excerpt_present",
    citation_approved: "citation_present",
    citation_in_force: "citation_in_force",
    numbers_supported: "numeric_support",
  };
  const examined = conditions.filter((entry) => {
    const checkId = VERIFY_CHECK[entry.id];
    return !checkId || input.verification.checks.some((check) => check.id === checkId);
  });

  const blockingUnsatisfied = examined.filter((entry) => entry.blocking && entry.state !== "satisfied");
  const gaps = examined.filter((entry) => !entry.blocking && entry.state !== "satisfied");
  const unverifiedTrail =
    input.verification.quality === "contradictory" ||
    (input.isActionable &&
      (input.verification.quality === "unverified" || input.verification.quality === "missing"));

  const resolvingInformation: string[] = [];
  for (const condition of examined) {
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
    conditions: examined,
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
