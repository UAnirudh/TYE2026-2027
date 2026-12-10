import "server-only";
import { all } from "@civiclayer/database";
import {
  assessmentHash,
  planClarification,
  sha256Hex,
  verifyAssessment,
  type AssessmentContent,
  type AssessmentFailure,
  type AssessmentVerification,
  type ClarificationNeed,
} from "@civiclayer/rules-engine";

/**
 * Read model for proof-carrying assessment records.
 *
 * The review pipeline seals every rule-based recommendation. This module reads
 * the stored record, re-runs its own verifier, and checks the links the pure
 * verifier cannot see: the citation text, the document version, the page, and
 * the tenant. A record that fails any check is shown as failed, never as a
 * compliant result.
 */

export type AssessmentIntegrity = "verified" | "failed";

export interface StoredAssessmentView {
  id: string;
  findingId: string;
  ruleKey: string;
  ruleName: string;
  ruleVersion: number;
  outcome: string;
  citation: string | null;
  disposition: string;
  superseded: boolean;
  integrity: AssessmentIntegrity;
  failures: AssessmentFailure[];
  limitations: string[];
  factCount: number;
  unresolvedDependencies: number;
  createdAt: string;
}

export interface AssessmentReport {
  summary: {
    total: number;
    verified: number;
    failed: number;
    superseded: number;
    withoutRecord: number;
    activeFindings: number;
  };
  assessments: StoredAssessmentView[];
  clarification: ReturnType<typeof planClarification>;
  limitations: string[];
}

interface AssessmentRow {
  id: string;
  finding_id: string;
  rule_key: string;
  rule_version: number;
  regulation_section_id: string | null;
  assessment_hash: string;
  content_json: string;
  validation_status: string;
  created_at: string;
  reviewer_disposition: string;
  superseded_at: string | null;
  finding_outcome: string;
  finding_rule_key: string | null;
  section_text: string | null;
  regulation_municipality_id: string | null;
  regulation_status: string | null;
  regulation_effective_from: string | null;
  regulation_effective_to: string | null;
}

function mergeFailures(...groups: AssessmentFailure[][]): AssessmentFailure[] {
  const seen = new Set<string>();
  const merged: AssessmentFailure[] = [];
  for (const group of groups) {
    for (const failure of group) {
      const key = `${failure.code}:${failure.message}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(failure);
    }
  }
  return merged;
}

function parseContent(raw: string): AssessmentContent | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as AssessmentContent;
  } catch {
    return null;
  }
}

export function loadAssessmentReport(permitId: string, municipalityId: string): AssessmentReport {
  const rows = all<AssessmentRow>(
    `SELECT a.id, a.finding_id, a.rule_key, a.rule_version, a.regulation_section_id, a.assessment_hash,
            a.content_json, a.validation_status, a.created_at,
            f.reviewer_disposition, f.superseded_at, f.outcome AS finding_outcome, f.rule_key AS finding_rule_key,
            s.text AS section_text, r.municipality_id AS regulation_municipality_id, r.status AS regulation_status,
            r.effective_from AS regulation_effective_from, r.effective_to AS regulation_effective_to
     FROM assessment_records a
     JOIN findings f ON f.id = a.finding_id
     LEFT JOIN regulation_sections s ON s.id = a.regulation_section_id
     LEFT JOIN regulations r ON r.id = s.regulation_id
     WHERE a.permit_id = ? AND a.municipality_id = ?
     ORDER BY a.created_at, a.rule_key`,
    [permitId, municipalityId],
  );

  const versions = all<{ id: string }>(
    `SELECT v.id
     FROM document_versions v JOIN documents d ON d.id = v.document_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL`,
    [permitId],
  );
  const versionIds = new Set(versions.map((version) => version.id));
  const pages = all<{ version_id: string; page_no: number }>(
    `SELECT p.document_version_id AS version_id, p.page_no
     FROM document_pages p
     JOIN document_versions v ON v.id = p.document_version_id
     JOIN documents d ON d.id = v.document_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL`,
    [permitId],
  );
  const pageKeys = new Set(pages.map((page) => `${page.version_id}:${page.page_no}`));

  const activeFindings = all<{ id: string; rule_key: string | null; content: string | null }>(
    `SELECT f.id, f.rule_key, a.content_json AS content
     FROM findings f
     LEFT JOIN assessment_records a ON a.finding_id = f.id
     WHERE f.permit_id = ? AND f.municipality_id = ? AND f.superseded_at IS NULL`,
    [permitId, municipalityId],
  );

  const assessments: StoredAssessmentView[] = [];
  const needs: ClarificationNeed[] = [];
  const seenNeeds = new Set<string>();

  for (const row of rows) {
    const content = parseContent(row.content_json);
    if (!content) {
      assessments.push({
        id: row.id,
        findingId: row.finding_id,
        ruleKey: row.rule_key,
        ruleName: row.rule_key,
        ruleVersion: row.rule_version,
        outcome: row.finding_outcome,
        citation: null,
        disposition: row.reviewer_disposition,
        superseded: row.superseded_at !== null,
        integrity: "failed",
        failures: [{ code: "record_unreadable", message: "The stored assessment content is not valid JSON." }],
        limitations: [],
        factCount: 0,
        unresolvedDependencies: 0,
        createdAt: row.created_at,
      });
      continue;
    }

    let verification: AssessmentVerification;
    try {
      verification = verifyAssessment(content);
    } catch (error) {
      verification = {
        valid: false,
        failures: [
          {
            code: "record_malformed",
            message: `The stored assessment could not be verified: ${(error as Error).message}`,
          },
        ],
        limitations: [],
        reexecuted: null,
        factsChecked: 0,
      };
    }
    const external: AssessmentFailure[] = [];
    const externalLimitations: string[] = [];

    if (content.permitId !== permitId) {
      external.push({ code: "permit_mismatch", message: "The record belongs to a different application." });
    }
    if (content.municipalityId !== municipalityId) {
      external.push({ code: "municipality_mismatch", message: "The record belongs to a different municipality." });
    }
    if (assessmentHash(content) !== row.assessment_hash) {
      external.push({
        code: "hash_mismatch",
        message: "The stored content does not match its integrity hash. The record was changed after sealing.",
      });
    }
    if (!row.section_text) {
      external.push({ code: "citation_section_missing", message: "The cited regulation section no longer exists." });
    } else if (sha256Hex(row.section_text.trim()) !== content.citation.sectionTextHash) {
      external.push({
        code: "citation_text_changed",
        message: "The cited regulation text changed after this assessment was sealed.",
      });
    }
    if (row.regulation_municipality_id && row.regulation_municipality_id !== municipalityId) {
      external.push({ code: "citation_tenant_mismatch", message: "The cited regulation belongs to another municipality." });
    }
    if (
      row.regulation_effective_from !== content.citation.effectiveFrom ||
      row.regulation_effective_to !== content.citation.effectiveTo
    ) {
      external.push({
        code: "citation_window_changed",
        message: "The regulation's recorded effective window changed after this assessment was sealed.",
      });
    }
    if (row.regulation_status !== "approved") {
      externalLimitations.push(
        `The regulation is now "${row.regulation_status ?? "unknown"}". The record describes the version in force at submission and does not assert current law.`,
      );
    }
    if (row.finding_rule_key !== null && row.finding_rule_key !== content.rule.key) {
      external.push({ code: "finding_link_mismatch", message: "The finding is linked to a different rule." });
    }
    if (row.finding_outcome !== content.evaluation.outcome) {
      external.push({ code: "finding_outcome_mismatch", message: "The finding outcome differs from the sealed assessment." });
    }
    if (row.validation_status !== "valid") {
      external.push({
        code: "invalid_at_creation",
        message: "The pipeline recorded this assessment as failing its own verification at creation time.",
      });
    }
    for (const fact of content.facts) {
      if (!fact.documentVersionId) continue;
      if (fact.source !== "document") continue;
      if (!versionIds.has(fact.documentVersionId)) {
        external.push({
          code: "evidence_not_owned",
          message: `The evidence version for "${fact.label}" is not a document of this application.`,
        });
        continue;
      }
      if (fact.pageNo !== null && !pageKeys.has(`${fact.documentVersionId}:${fact.pageNo}`)) {
        external.push({
          code: "evidence_page_missing",
          message: `The cited page ${fact.pageNo} for "${fact.label}" no longer exists in that version.`,
        });
      }
    }

    const failures = mergeFailures(verification.failures, external);
    const integrity: AssessmentIntegrity = failures.length === 0 ? "verified" : "failed";

    assessments.push({
      id: row.id,
      findingId: row.finding_id,
      ruleKey: content.rule.key,
      ruleName: content.rule.name,
      ruleVersion: content.rule.version,
      outcome: content.evaluation.outcome,
      citation: content.citation.codeRef ? `${content.citation.codeRef} ${content.citation.sectionNo ?? ""}`.trim() : null,
      disposition: row.reviewer_disposition,
      superseded: row.superseded_at !== null,
      integrity,
      failures,
      limitations: [...new Set([...verification.limitations, ...content.limitations, ...externalLimitations])],
      factCount: content.facts.length,
      unresolvedDependencies: content.dependencies.filter((dependency) => !dependency.resolved).length,
      createdAt: row.created_at,
    });

    if (row.superseded_at !== null || row.reviewer_disposition === "dismissed") continue;
    if (integrity !== "verified") continue;
    if (content.evaluation.outcome !== "unable_to_determine" && content.evaluation.outcome !== "missing_information") {
      continue;
    }
    const labels = new Map(
      (content.applicability?.conditions ?? []).map((condition) => [condition.fact, condition.label]),
    );
    const missing = new Set<string>([
      ...content.dependencies.filter((dependency) => dependency.kind === "fact" && !dependency.resolved).map((dependency) => dependency.key),
      ...(content.applicability?.missingFacts ?? []),
    ]);
    for (const key of missing) {
      const dependency = content.dependencies.find((entry) => entry.key === key);
      const id = `${content.rule.key}:${key}`;
      if (seenNeeds.has(id)) continue;
      seenNeeds.add(id);
      needs.push({
        requirementKey: content.rule.key,
        requirementLabel: content.rule.name,
        source: "applicant",
        paths: [{ facts: [{ key, label: dependency?.label ?? labels.get(key) ?? key.replace(/[._]/g, " ") }] }],
      });
    }
    if (content.applicability?.decision === "requires_human_interpretation") {
      const id = `${content.rule.key}:interpretation`;
      if (!seenNeeds.has(id)) {
        seenNeeds.add(id);
        needs.push({
          requirementKey: content.rule.key,
          requirementLabel: content.rule.name,
          source: "staff",
          paths: [],
        });
      }
    }
  }

  const verified = assessments.filter((assessment) => assessment.integrity === "verified").length;
  const withoutRecord = activeFindings.filter((finding) => finding.content === null).length;

  return {
    summary: {
      total: assessments.length,
      verified,
      failed: assessments.length - verified,
      superseded: assessments.filter((assessment) => assessment.superseded).length,
      withoutRecord,
      activeFindings: activeFindings.length,
    },
    assessments,
    clarification: planClarification(needs),
    limitations: [
      "A verified record means the rule, facts, citation snapshot, and evidence pointer agree. It is not a compliance result and not a legal decision.",
      "Cross-document contradiction findings have no rule to re-execute, so they are deliberately stored without an assessment record.",
      "The integrity hash detects accidental or simple tampering in the same database. It is not a signature.",
    ],
  };
}
