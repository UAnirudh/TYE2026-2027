/** Finding vocabulary shared by the pipeline, the workbench, and reporting. */

export const ASSESSMENT_OUTCOMES = [
  "satisfied",
  "potential_noncompliance",
  "missing_information",
  "not_applicable",
  "unable_to_determine",
] as const;

export type AssessmentOutcome = (typeof ASSESSMENT_OUTCOMES)[number];

export const OUTCOME_LABELS: Record<AssessmentOutcome, string> = {
  satisfied: "Requirement appears satisfied",
  potential_noncompliance: "Potential noncompliance",
  missing_information: "Missing information",
  not_applicable: "Not applicable",
  unable_to_determine: "Unable to determine",
};

export const REVIEWER_DISPOSITIONS = [
  "pending",
  "confirmed",
  "modified",
  "dismissed",
  "additional_information_required",
] as const;

export type ReviewerDisposition = (typeof REVIEWER_DISPOSITIONS)[number];

export const DISPOSITION_LABELS: Record<ReviewerDisposition, string> = {
  pending: "Pending review",
  confirmed: "Confirmed",
  modified: "Modified",
  dismissed: "Dismissed",
  additional_information_required: "Additional information required",
};

export const SEVERITIES = ["critical", "high", "medium", "low", "info"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  info: "Advisory",
};

/**
 * Verification status describes the strength of the evidence trail, not a
 * probability. We deliberately do not surface model confidence scores as
 * calibrated probabilities.
 */
export const VERIFICATION_STATUSES = [
  "verified",
  "partially_verified",
  "unverified",
  "rejected",
] as const;

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  verified: "Evidence verified",
  partially_verified: "Partially verified",
  unverified: "Not verified",
  rejected: "Rejected by evidence check",
};

export const DOCUMENT_CATEGORIES = [
  "site_plan",
  "floor_plan",
  "elevation",
  "building_section",
  "structural_drawing",
  "application_form",
  "engineering_report",
  "energy_documentation",
  "supporting_documentation",
  "unknown",
] as const;

export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_CATEGORY_LABELS: Record<DocumentCategory, string> = {
  site_plan: "Site plan",
  floor_plan: "Floor plan",
  elevation: "Elevation",
  building_section: "Building section",
  structural_drawing: "Structural drawing",
  application_form: "Application form",
  engineering_report: "Engineering report",
  energy_documentation: "Energy documentation",
  supporting_documentation: "Supporting documentation",
  unknown: "Unclassified",
};

export const INSPECTION_RESULTS = [
  "passed",
  "failed",
  "partially_completed",
  "additional_information_required",
  "cancelled",
] as const;

export type InspectionResultValue = (typeof INSPECTION_RESULTS)[number];

export const INSPECTION_RESULT_LABELS: Record<InspectionResultValue, string> = {
  passed: "Passed",
  failed: "Failed",
  partially_completed: "Partially completed",
  additional_information_required: "Additional information required",
  cancelled: "Cancelled",
};
