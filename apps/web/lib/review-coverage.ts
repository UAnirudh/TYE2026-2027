import "server-only";
import { all, one, parseJson } from "@civiclayer/database";

export type CoverageStatus =
  | "checked"
  | "issue_detected"
  | "insufficient_information"
  | "not_applicable"
  | "not_supported"
  | "awaiting_human_verification";

export interface CoverageRow {
  key: string;
  label: string;
  status: CoverageStatus;
  detail: string;
}

const LABELS: Record<CoverageStatus, string> = {
  checked: "Checked",
  issue_detected: "Potential issue detected",
  insufficient_information: "Insufficient information",
  not_applicable: "Not applicable",
  not_supported: "Not supported",
  awaiting_human_verification: "Awaiting human verification",
};

export function coverageLabel(status: CoverageStatus): string {
  return LABELS[status];
}

/**
 * Build an explicit account of what the pipeline examined for this permit.
 * Absence of findings is never presented as proof of compliance: categories with
 * no deterministic check are marked not supported or awaiting verification.
 */
export function reviewCoverage(permitId: string): { rows: CoverageRow[]; notExamined: string[]; lastRun: string | null } {
  const documents = all<{ category: string; processing_status: string | null }>(
    `SELECT d.category, v.processing_status FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL`,
    [permitId],
  );
  const findings = all<{ category: string; outcome: string; verification_status: string; reviewer_disposition: string }>(
    "SELECT category, outcome, verification_status, reviewer_disposition FROM findings WHERE permit_id = ? AND superseded_at IS NULL",
    [permitId],
  );
  const run = one<{ finished_at: string | null; checks_skipped_json: string | null }>(
    "SELECT finished_at, checks_skipped_json FROM review_runs WHERE permit_id = ? AND status = 'completed' ORDER BY created_at DESC LIMIT 1",
    [permitId],
  );
  const configuredRules = all<{ category: string; key: string }>(
    `SELECT cr.category, cr.key
     FROM compliance_rules cr JOIN permits p ON p.municipality_id = cr.municipality_id
     WHERE p.id = ? AND cr.enabled = 1`,
    [permitId],
  );
  const skippedKeys = new Set(
    parseJson<{ ruleKey?: string }[]>(run?.checks_skipped_json, [])
      .map((entry) => entry.ruleKey)
      .filter((key): key is string => typeof key === "string"),
  );
  const hasConfiguredRule = (categories: string[]) =>
    configuredRules.some((rule) => categories.includes(rule.category));
  const allRulesSkipped = (categories: string[]) => {
    const rules = configuredRules.filter((rule) => categories.includes(rule.category));
    return rules.length > 0 && rules.every((rule) => skippedKeys.has(rule.key));
  };

  const statusFor = (categories: string[], options?: { requiresDocument?: string }): CoverageStatus => {
    const relevant = findings.filter((finding) => categories.includes(finding.category));
    if (options?.requiresDocument && !documents.some((document) => document.category === options.requiresDocument)) {
      return "insufficient_information";
    }
    if (relevant.some((finding) => finding.reviewer_disposition === "pending")) {
      return "awaiting_human_verification";
    }
    if (
      relevant.some(
        (finding) =>
          (finding.outcome === "potential_noncompliance" || finding.outcome === "missing_information") &&
          finding.reviewer_disposition !== "dismissed",
      )
    ) {
      return "issue_detected";
    }
    if (relevant.some((finding) => finding.outcome === "unable_to_determine")) return "insufficient_information";
    if (allRulesSkipped(categories)) return "insufficient_information";
    if (relevant.length > 0) return "checked";
    // A completed run with enabled rules in this category means the checks ran
    // even when they produced no finding. Without a run or configured rules we
    // must not describe the category as checked.
    if (run?.finished_at && hasConfiguredRule(categories)) return "checked";
    return "not_applicable";
  };

  const processed = documents.filter((document) => document.processing_status === "ready").length;
  const rows: CoverageRow[] = [
    {
      key: "completeness",
      label: "Application completeness",
      status: processed === 0 ? "insufficient_information" : statusFor(["administrative", "documentation"]),
      detail:
        processed === 0
          ? "No document version has finished extraction."
          : `${processed} of ${documents.length} document(s) processed.`,
    },
    {
      key: "documents",
      label: "Required documentation",
      status: statusFor(["documentation"]),
      detail: documents.length === 0 ? "No documents were submitted." : `${documents.length} document type(s) on file.`,
    },
    {
      key: "zoning",
      label: "Zoning applicability",
      status: statusFor(["zoning"]),
      detail: "Checks whether the stated use and setbacks match the illustrative zoning requirements.",
    },
    {
      key: "dimensions",
      label: "Stated dimensional requirements",
      status: statusFor(["zoning", "building"]),
      detail: "Compares dimensions stated in the drawings and application; does not scale geometry.",
    },
    {
      key: "consistency",
      label: "Cross-document consistency",
      status: statusFor(["administrative", "documentation"]),
      detail: "Compares declared values with values extracted from drawings and forms.",
    },
    {
      key: "administrative",
      label: "Administrative requirements",
      status: statusFor(["administrative"]),
      detail: "Required fields, identifiers, and sheet numbers.",
    },
    {
      key: "technical",
      label: "Structural, fire, electrical and energy engineering",
      status: "not_supported",
      detail: "CivicLayer does not perform professional engineering review or certify life-safety compliance.",
    },
  ];

  return {
    rows,
    notExamined: [
      "Structural load calculations and lateral design",
      "Fire-resistance ratings, egress modelling, and sprinkler design",
      "Electrical load and arc-fault calculations",
      "Energy-code compliance modelling",
      "Measurements inferred from drawing scale or unverified geometry",
      "Field conditions and as-built verification",
    ],
    lastRun: run?.finished_at ?? null,
  };
}
