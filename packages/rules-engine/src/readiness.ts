import type { CompletenessItem, CompletenessReport } from "./completeness";

/**
 * Applicant-facing readiness.
 *
 * The completeness report is written for staff: it names configuration
 * versions, internal requirement keys, and every unsupported check. This module
 * translates the same deterministic report into short, actionable statements
 * for the person who is preparing the application.
 *
 * The mapping adds no new decision. It only groups the existing report items and
 * explains what the applicant can do. It never calls a model, never changes the
 * outcome, and never turns a review item into an automatic pass.
 */

export type ApplicantReadinessStatus =
  | "ready"
  | "missing_information"
  | "needs_clarification"
  | "manual_verification"
  | "unsupported"
  | "configuration_problem";

export type ApplicantReadinessOverall =
  | "ready_to_submit"
  | "missing_information"
  | "needs_clarification"
  | "manual_verification"
  | "configuration_problem";

export interface ApplicantReadinessItem {
  key: string;
  label: string;
  status: ApplicantReadinessStatus;
  detail: string;
  /** A concrete next action for the applicant, or null when none exists. */
  action: string | null;
  sourceLabel: string;
  sourceVersion: string;
  kind: "field" | "document" | "consistency" | "unsupported" | "configuration";
}

export interface ApplicantReadinessCounts {
  missingInformation: number;
  needsClarification: number;
  manualVerification: number;
  unsupported: number;
  configurationProblems: number;
}

export interface ApplicantReadiness {
  schemaVersion: "1.0";
  overall: ApplicantReadinessOverall;
  summary: string;
  items: ApplicantReadinessItem[];
  counts: ApplicantReadinessCounts;
  /** Null only when no report could be produced because the configuration is invalid. */
  inputsFingerprint: string | null;
  deterministic: true;
  disclaimer: string;
}

const DISCLAIMER =
  "This check uses the municipality's configured checklist. It is not an approval, a compliance decision, or a guarantee. A person will review the content and the regulations. Items marked for review do not stop you from submitting.";

function fieldItem(item: CompletenessItem, status: ApplicantReadinessStatus): ApplicantReadinessItem {
  const action =
    status === "missing_information"
      ? "Go back and answer this question."
      : "Answer the related question so we can tell whether this is needed.";
  return {
    key: `field:${item.requirementKey}`,
    label: item.label,
    status,
    detail: item.detail,
    action,
    sourceLabel: item.source.label,
    sourceVersion: item.source.version,
    kind: "field",
  };
}

function documentItem(item: CompletenessItem): ApplicantReadinessItem {
  if (item.status === "not_processed") {
    return {
      key: item.requirementKey,
      label: item.label,
      status: "manual_verification",
      detail: item.detail,
      action:
        "If the file is still processing, wait a moment and check again. If processing failed, upload a clearer copy.",
      sourceLabel: item.source.label,
      sourceVersion: item.source.version,
      kind: "document",
    };
  }
  return {
    key: item.requirementKey,
    label: item.label,
    status: "missing_information",
    detail: item.detail,
    action:
      item.status === "superseded_only"
        ? "Upload the current version in the Documents step."
        : "Upload this document in the Documents step.",
    sourceLabel: item.source.label,
    sourceVersion: item.source.version,
    kind: "document",
  };
}

const SUMMARY: Record<ApplicantReadinessOverall, string> = {
  ready_to_submit:
    "The configured fields and documents are present. Staff will check the content and the regulations.",
  missing_information: "Some required information is missing. Add it before you submit.",
  needs_clarification:
    "Some answers or documents do not agree, or a requirement cannot be decided yet. Check the items below.",
  manual_verification:
    "No configured gap was found, but some items still need processing or a person to check them.",
  configuration_problem:
    "The municipality's checklist has a problem. You can still submit, and staff will review the application.",
};

/**
 * Map one deterministic completeness report to the applicant view.
 *
 * Priority for the overall state is: configuration problem, missing
 * information, clarification, manual verification, ready. An unsupported check
 * is listed but does not change the state, because it was never a configured
 * requirement.
 */
export function buildApplicantReadiness(report: CompletenessReport): ApplicantReadiness {
  const items: ApplicantReadinessItem[] = [];

  for (const issue of report.configurationIssues) {
    items.push({
      key: `configuration:${issue.code}:${issue.requirementKey}`,
      label: "Checklist problem",
      status: "configuration_problem",
      detail: issue.message,
      action: "Contact the municipality. This is a configuration problem, not a problem with your application.",
      sourceLabel: report.configurationSource.label,
      sourceVersion: report.configurationVersion,
      kind: "configuration",
    });
  }

  for (const item of report.missingFields) items.push(fieldItem(item, "missing_information"));
  for (const item of report.missingDocuments) items.push(documentItem(item));
  for (const item of report.invalidValues) {
    items.push({
      key: `field:${item.requirementKey}`,
      label: item.label,
      status: "needs_clarification",
      detail: item.detail,
      action: "Choose one of the listed values.",
      sourceLabel: item.source.label,
      sourceVersion: item.source.version,
      kind: "field",
    });
  }
  for (const item of report.undeterminedRequirements) {
    if (item.kind === "document") {
      items.push(documentItem(item));
      continue;
    }
    items.push(fieldItem(item, "needs_clarification"));
  }
  for (const item of report.potentialInconsistencies) {
    items.push({
      key: item.requirementKey,
      label: item.label,
      status: "needs_clarification",
      detail: item.detail,
      action: "Open the document and compare the two values. Correct the value that is wrong.",
      sourceLabel: item.source.label,
      sourceVersion: item.source.version,
      kind: "consistency",
    });
  }
  report.consistencyNotEvaluated.forEach((detail, index) => {
    items.push({
      key: `consistency-not-evaluated:${index}`,
      label: "Value comparison",
      status: "manual_verification",
      detail,
      action: "A staff member will compare these values during review.",
      sourceLabel: report.configurationSource.label,
      sourceVersion: report.configurationVersion,
      kind: "consistency",
    });
  });
  for (const check of report.unsupportedChecks) {
    items.push({
      key: `unsupported:${check.label}`,
      label: check.label,
      status: "unsupported",
      detail: check.reason,
      action: null,
      sourceLabel: report.configurationSource.label,
      sourceVersion: report.configurationVersion,
      kind: "unsupported",
    });
  }

  const counts: ApplicantReadinessCounts = {
    missingInformation: items.filter((item) => item.status === "missing_information").length,
    needsClarification: items.filter((item) => item.status === "needs_clarification").length,
    manualVerification: items.filter((item) => item.status === "manual_verification").length,
    unsupported: items.filter((item) => item.status === "unsupported").length,
    configurationProblems: items.filter((item) => item.status === "configuration_problem").length,
  };

  const overall: ApplicantReadinessOverall =
    counts.configurationProblems > 0
      ? "configuration_problem"
      : counts.missingInformation > 0
        ? "missing_information"
        : counts.needsClarification > 0
          ? "needs_clarification"
          : counts.manualVerification > 0
            ? "manual_verification"
            : "ready_to_submit";

  if (overall === "ready_to_submit") {
    items.unshift({
      key: "ready:configured-checklist",
      label: "Configured checklist",
      status: "ready",
      detail: "Every configured field and document is present, and no configured value comparison disagreed.",
      action: "Review the details and submit when you are ready.",
      sourceLabel: report.configurationSource.label,
      sourceVersion: report.configurationVersion,
      kind: "configuration",
    });
  }

  return {
    schemaVersion: "1.0",
    overall,
    summary: SUMMARY[overall],
    items,
    counts,
    inputsFingerprint: report.inputsFingerprint,
    deterministic: true,
    disclaimer: DISCLAIMER,
  };
}

/**
 * A readiness result for a checklist that cannot be read at all. This is still
 * editable and submittable: a malformed internal configuration must not block
 * an applicant from reaching the municipality.
 */
export function configurationProblemReadiness(message: string): ApplicantReadiness {
  return {
    schemaVersion: "1.0",
    overall: "configuration_problem",
    summary: SUMMARY.configuration_problem,
    items: [
      {
        key: "configuration:unreadable",
        label: "Checklist problem",
        status: "configuration_problem",
        detail: message,
        action: "Contact the municipality. You can still submit this application for manual review.",
        sourceLabel: "Permit-type configuration",
        sourceVersion: "unreadable",
        kind: "configuration",
      },
    ],
    counts: {
      missingInformation: 0,
      needsClarification: 0,
      manualVerification: 0,
      unsupported: 0,
      configurationProblems: 1,
    },
    inputsFingerprint: null,
    deterministic: true,
    disclaimer: DISCLAIMER,
  };
}

