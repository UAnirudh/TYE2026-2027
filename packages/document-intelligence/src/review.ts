import { createHash } from "node:crypto";
import { all, count, json, nowIso, one, parseJson, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, recordAgentExecution, recordAiUsage } from "@civiclayer/database";
import type {
  AssessmentOutcome,
  DocumentCategory,
  Severity,
  VerificationStatus,
} from "@civiclayer/contracts";
import {
  DEFAULT_LIMITS,
  assessCitationWindow,
  buildAssessment,
  evaluateRuleWithIntervals,
  verifySealedAssessment,
  type ComplianceRule,
  type FactMap,
  type RuleEvaluation,
  type SealedAssessment,
} from "@civiclayer/rules-engine";
import { getAiProvider } from "./ai/provider";
import { verifyEvidence } from "./evidence-verification";
import { assessDetermination, type DeterminationAssessment } from "./uncertainty";

export interface ReviewFinding {
  id: string;
  title: string;
  explanation: string;
  category: string;
  severity: Severity;
  outcome: AssessmentOutcome;
  verificationStatus: VerificationStatus;
  ruleKey: string | null;
  requirementKey: string | null;
  regulationSectionId: string | null;
  codeRef: string | null;
  sectionNo: string | null;
  citedText: string | null;
  sourceUrl: string | null;
  evidenceDocumentId: string | null;
  evidenceVersionId: string | null;
  evidencePage: number | null;
  evidenceExcerpt: string | null;
  bbox: { x: number; y: number; width: number; height: number } | null;
  disposition: string;
  /** Evidence conditions and abstention state for this finding, when recorded. */
  uncertainty: DeterminationAssessment | null;
}

export interface ReviewOutcome {
  runId: string;
  status: "completed" | "failed";
  cached: boolean;
  findings: ReviewFinding[];
  checksPerformed: number;
  checksSkipped: { ruleKey: string; reason: string }[];
  summary: string;
  riskLevel: "low" | "medium" | "high";
  provider: string;
  model: string;
  documentsAnalyzed: number;
  durationMs: number;
  limitations: string[];
}

interface PermitRow {
  id: string;
  municipality_id: string;
  permit_number: string;
  permit_type_id: string;
  property_id: string;
  applicant_user_id: string | null;
  applicant_name: string;
  applicant_email: string;
  description: string;
  valuation_cents: number;
  status: string;
  submitted_at: string | null;
  created_at: string;
  type_code: string;
  type_name: string;
  required_documents_json: string;
  address_line1: string;
  city: string;
  state: string;
  postal_code: string;
  zoning: string | null;
  lot_area_sqft: number | null;
}

interface RuleRow {
  id: string;
  key: string;
  name: string;
  description: string | null;
  category: string;
  severity: string;
  logic_json: string;
  version: number;
  regulation_section_id: string | null;
  section_no: string | null;
  section_heading: string | null;
  section_text: string | null;
  regulation_id: string | null;
  code_ref: string | null;
  source_url: string | null;
  regulation_status: string | null;
  effective_from: string | null;
  effective_to: string | null;
  regulation_version: number | null;
  authority_level: string | null;
}

interface DocumentRow {
  id: string;
  name: string;
  category: string;
  current_version_id: string | null;
  version_id: string | null;
  processing_status: string | null;
  page_count: number | null;
  filename: string | null;
  change_note: string | null;
}

interface FieldRow {
  id: string;
  document_version_id: string;
  page_no: number;
  field_key: string;
  label: string;
  normalized_value: string;
  unit: string | null;
  evidence_excerpt: string | null;
  bbox_json: string | null;
  verification_status: string;
}

interface EvidenceInfo {
  documentId: string;
  versionId: string;
  pageNo: number;
  excerpt: string;
  bbox: { x: number; y: number; width: number; height: number } | null;
}

const DOC_CATEGORIES: DocumentCategory[] = [
  "site_plan",
  "floor_plan",
  "elevation",
  "building_section",
  "structural_drawing",
  "application_form",
  "engineering_report",
  "energy_documentation",
  "supporting_documentation",
];

function normaliseAddress(value: string): string {
  const expanded = value
    .toLowerCase()
    .replace(/\bave\b\.?/g, "avenue")
    .replace(/\bave\.\b/g, "avenue")
    .replace(/\bst\b\.?/g, "street")
    .replace(/\bdr\b\.?/g, "drive")
    .replace(/\brd\b\.?/g, "road")
    .replace(/\bln\b\.?/g, "lane")
    .replace(/\bct\b\.?/g, "court")
    .replace(/\bpl\b\.?/g, "place")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return expanded;
}

function addressesMatch(a: string, b: string): boolean {
  const left = normaliseAddress(a).split(" ").filter(Boolean);
  const right = new Set(normaliseAddress(b).split(" ").filter(Boolean));
  if (left.length === 0 || right.size === 0) return false;
  const matched = left.filter((token) => right.has(token)).length;
  return matched / left.length >= 0.8;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const iso = new Date(value);
  if (!Number.isNaN(iso.getTime()) && /^\d{4}-\d{2}-\d{2}/.test(value)) return iso;
  const us = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (us) {
    const year = Number(us[3]) < 100 ? 2000 + Number(us[3]) : Number(us[3]);
    return new Date(Date.UTC(year, Number(us[1]) - 1, Number(us[2])));
  }
  return Number.isNaN(iso.getTime()) ? null : iso;
}

/**
 * Parse a stored rule definition without inventing a default.
 *
 * `parseJson` returns a fallback for invalid JSON, which would turn a broken
 * configuration into a rule that is silently skipped for the wrong reason. An
 * administrator debugging their own rule needs to be told the JSON is invalid.
 */
function parseRuleLogic(raw: string): ComplianceRule["logic"] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  return parsed as ComplianceRule["logic"];
}

function severityFromRule(value: string): Severity {
  return (["critical", "high", "medium", "low", "info"] as const).includes(value as Severity)
    ? (value as Severity)
    : "medium";
}

/**
 * Run the evidence-first review pipeline.
 *
 * Order is deliberate: gather facts (with provenance) -> deterministic rules ->
 * retrieve authoritative citations -> validate evidence -> persist findings as
 * recommendations. Nothing here changes permit status or approves anything.
 */
/**
 * Bump when review behaviour changes (evidence rules, fact extraction, citation
 * gate). Cached runs are keyed on this value, so a code change can never keep
 * serving findings produced by an older pipeline.
 */
export const REVIEW_PIPELINE_VERSION = "2026-12-10.reasoning-v7";

export async function runPermitReview(
  permitId: string,
  options: { actorId?: string | null; trigger?: string; runnerRole?: string | null } = {},
): Promise<ReviewOutcome> {
  const startedAt = Date.now();
  const provider = getAiProvider();
  const info = provider.info();

  const permit = one<PermitRow>(
    `SELECT p.id, p.municipality_id, p.permit_number, p.permit_type_id, p.property_id, p.applicant_user_id,
            p.applicant_name, p.applicant_email, p.description, p.valuation_cents, p.status, p.submitted_at, p.created_at,
            t.code AS type_code, t.name AS type_name, t.required_documents_json,
            pr.address_line1, pr.city, pr.state, pr.postal_code, pr.zoning, pr.lot_area_sqft
     FROM permits p
     JOIN permit_types t ON t.id = p.permit_type_id
     JOIN properties pr ON pr.id = p.property_id
     WHERE p.id = ? AND p.deleted_at IS NULL`,
    [permitId],
  );
  if (!permit) throw new Error("Permit not found.");

  const documents = all<DocumentRow>(
    `SELECT d.id, d.name, d.category, d.current_version_id, v.id AS version_id, v.processing_status,
            v.page_count, v.filename, v.change_note
     FROM documents d
     LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL
     ORDER BY d.created_at`,
    [permitId],
  );
  const currentVersions = documents.map((d) => d.version_id).filter((id): id is string => Boolean(id));

  const fields = currentVersions.length
    ? all<FieldRow>(
        `SELECT id, document_version_id, page_no, field_key, label, normalized_value, unit, evidence_excerpt, bbox_json, verification_status
         FROM extracted_fields WHERE document_version_id IN (${currentVersions.map(() => "?").join(",")})`,
        currentVersions,
      )
    : [];

  const rules = all<RuleRow>(
    `SELECT cr.id, cr.key, cr.name, cr.description, cr.category, cr.severity, cr.logic_json, cr.version,
            cr.regulation_section_id, s.section_no, s.heading AS section_heading, s.text AS section_text,
            r.id AS regulation_id, r.code_ref, r.source_url, r.status AS regulation_status,
            r.effective_from, r.effective_to, r.version AS regulation_version, r.authority_level
     FROM compliance_rules cr
     LEFT JOIN regulation_sections s ON s.id = cr.regulation_section_id
     LEFT JOIN regulations r ON r.id = s.regulation_id
     WHERE cr.municipality_id = ? AND cr.enabled = 1
     ORDER BY cr.key`,
    [permit.municipality_id],
  );

  const answers = all<{ field_key: string; value: string | null }>(
    "SELECT field_key, value FROM application_answers WHERE permit_id = ?",
    [permitId],
  );
  const answerMap = new Map(answers.map((row) => [row.field_key, row.value ?? ""]));

  const versionInputs = all<{ id: string; checksum_sha256: string }>(
    currentVersions.length
      ? `SELECT id, checksum_sha256 FROM document_versions WHERE id IN (${currentVersions.map(() => "?").join(",")}) ORDER BY id`
      : "SELECT id, checksum_sha256 FROM document_versions WHERE 1 = 0",
    currentVersions,
  );
  const inputsHash = createHash("sha256")
    .update(
      JSON.stringify({
        permitId,
        documents: versionInputs.map((v) => `${v.id}:${v.checksum_sha256}`),
        rules: rules.map((rule) => `${rule.key}:${rule.version}`),
        provider: info.provider,
        model: info.textModel,
        pipeline: REVIEW_PIPELINE_VERSION,
      }),
    )
    .digest("hex")
    .slice(0, 40);
  const idempotencyKey = `${permitId}:${inputsHash}`;

  const existing = one<{ id: string }>(
    "SELECT id FROM review_runs WHERE idempotency_key = ? AND status = 'completed'",
    [idempotencyKey],
  );
  if (existing) {
    const previousFindings = all<{
      id: string;
      title: string;
      explanation: string;
      category: string;
      severity: string;
      outcome: string;
      verification_status: string;
      rule_key: string | null;
      requirement_key: string | null;
      regulation_section_id: string | null;
      cited_text: string | null;
      source_url: string | null;
      evidence_document_id: string | null;
      evidence_version_id: string | null;
      evidence_page: number | null;
      evidence_excerpt: string | null;
      bbox_json: string | null;
      reviewer_disposition: string;
      uncertainty_json: string | null;
      section_no: string | null;
      code_ref: string | null;
    }>(
      `SELECT f.*, s.section_no, r.code_ref FROM findings f
       LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
       LEFT JOIN regulations r ON r.id = f.regulation_id
       WHERE f.review_run_id = ? AND f.superseded_at IS NULL ORDER BY f.created_at`,
      [existing.id],
    );
    const runRow = one<{ summary: string | null; checks_performed: number; checks_skipped_json: string | null }>(
      "SELECT checks_performed, checks_skipped_json, error FROM review_runs WHERE id = ?",
      [existing.id],
    );
    const actionable = previousFindings.filter(
      (finding) => finding.outcome === "potential_noncompliance" || finding.outcome === "missing_information",
    );
    return {
      runId: existing.id,
      status: "completed",
      cached: true,
      findings: previousFindings.map((finding) => ({
        id: finding.id,
        title: finding.title,
        explanation: finding.explanation,
        category: finding.category,
        severity: severityFromRule(finding.severity),
        outcome: finding.outcome as AssessmentOutcome,
        verificationStatus: finding.verification_status as VerificationStatus,
        ruleKey: finding.rule_key,
        requirementKey: finding.requirement_key,
        regulationSectionId: finding.regulation_section_id,
        codeRef: finding.code_ref,
        sectionNo: finding.section_no,
        citedText: finding.cited_text,
        sourceUrl: finding.source_url,
        evidenceDocumentId: finding.evidence_document_id,
        evidenceVersionId: finding.evidence_version_id,
        evidencePage: finding.evidence_page,
        evidenceExcerpt: finding.evidence_excerpt,
        bbox: parseJson(finding.bbox_json, null),
        disposition: finding.reviewer_disposition,
        uncertainty: parseJson<DeterminationAssessment | null>(finding.uncertainty_json, null),
      })),
      checksPerformed: runRow?.checks_performed ?? 0,
      checksSkipped: parseJson(runRow?.checks_skipped_json, []),
      summary: `${actionable.length} item(s) require attention. Cached result for unchanged inputs.`,
      riskLevel: actionable.some((f) => f.severity === "high" || f.severity === "critical")
        ? "high"
        : actionable.length > 0
          ? "medium"
          : "low",
      provider: info.provider,
      model: info.textModel,
      documentsAnalyzed: documents.filter((d) => d.processing_status === "ready").length,
      durationMs: Date.now() - startedAt,
      limitations: ["Result reused because the documents, rules, and provider are unchanged."],
    };
  }

  const runId = uid("rev");
  const now = nowIso();
  run(
    `INSERT INTO review_runs (id, municipality_id, permit_id, status, trigger, model, provider, rule_set_version,
      started_at, created_by, inputs_hash, idempotency_key, created_at)
     VALUES (?, ?, ?, 'running', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      runId,
      permit.municipality_id,
      permitId,
      options.trigger ?? "manual",
      info.textModel,
      info.provider,
      rules.map((rule) => `${rule.key}@${rule.version}`).join(",").slice(0, 200) || "none",
      now,
      options.actorId ?? null,
      inputsHash,
      idempotencyKey,
      now,
    ],
  );

  try {
    const facts: FactMap = {};
    const evidenceMap = new Map<string, EvidenceInfo>();
    const setFact = (
      key: string,
      label: string,
      value: string | number | boolean | null,
      source: "application" | "document" | "property" | "system",
      unit?: string,
      evidence?: EvidenceInfo,
    ) => {
      facts[key] = { key, label, value, source, unit, confidence: source === "document" ? "extracted" : "declared" };
      if (evidence) {
        evidenceMap.set(key, evidence);
        facts[key].documentId = evidence.documentId;
        facts[key].documentVersionId = evidence.versionId;
        facts[key].pageNo = evidence.pageNo;
        facts[key].evidenceExcerpt = evidence.excerpt;
        facts[key].bbox = evidence.bbox;
      }
    };

    setFact("project.address", "Project address", `${permit.address_line1}, ${permit.city}`, "application");
    setFact("project.zoning", "Zoning district", permit.zoning, "property");
    setFact("project.lot_area_sqft", "Lot area", permit.lot_area_sqft, "property", "sqft");
    setFact("project.valuation_cents", "Declared valuation (cents)", permit.valuation_cents, "application");
    setFact("project.permit_type_code", "Permit type", permit.type_code, "application");
    setFact("project.description", "Project description", permit.description, "application");
    setFact("applicant.relationship", "Applicant relationship", answerMap.get("relationship") ?? null, "application");
    setFact(
      "applicant.contractor_license",
      "Contractor licence number",
      answerMap.get("contractor_license") ?? null,
      "application",
    );

    const readyDocuments = documents.filter((doc) => doc.processing_status === "ready" && doc.version_id);
    for (const category of DOC_CATEGORIES) {
      const present = readyDocuments.some((doc) => doc.category === category);
      setFact(`docs.has_${category}`, `A ${category.replace(/_/g, " ")} is included`, present, "system");
    }

    // A measurement can appear on more than one sheet. Collect every reading so
    // a rule reads the range, never one arbitrary sheet.
    const numericReadings = new Map<string, { value: number; unit?: string; evidence: EvidenceInfo }[]>();
    for (const field of fields) {
      const bbox = parseJson<{ x: number; y: number; width: number; height: number } | null>(field.bbox_json, null);
      const document = documents.find((doc) => doc.version_id === field.document_version_id);
      if (!document) continue;
      const key =
        field.field_key === "property.address"
          ? "docs.address_on_plans"
          : field.field_key === "parcel_id"
            ? "docs.parcel_id"
            : field.field_key === "zoning"
              ? "docs.zoning"
              : field.field_key === "sheet_number"
                ? "docs.sheet_number"
                : `doc.${field.field_key}`;
      const numeric = field.unit === "ft" || field.unit === "sqft" || field.unit === "count";
      const value = numeric ? Number(field.normalized_value) : field.normalized_value;
      setFact(key, field.label, Number.isNaN(value as number) ? field.normalized_value : value, "document", field.unit ?? undefined, {
        documentId: document.id,
        versionId: field.document_version_id,
        pageNo: field.page_no,
        excerpt: field.evidence_excerpt ?? "",
        bbox,
      });
      if (numeric) setFact(`declared.${field.field_key}`, `Declared ${field.label.toLowerCase()}`, answerMap.get(field.field_key) || null, "application");
      if (numeric && typeof value === "number" && Number.isFinite(value)) {
        const readings = numericReadings.get(key) ?? [];
        readings.push({
          value,
          unit: field.unit ?? undefined,
          evidence: {
            documentId: document.id,
            versionId: field.document_version_id,
            pageNo: field.page_no,
            excerpt: field.evidence_excerpt ?? "",
            bbox,
          },
        });
        numericReadings.set(key, readings);
      }
    }

    // Only readings on located pages, in one unit, can form a verified range.
    // A range that crosses a threshold makes its check abstain instead of
    // trusting whichever sheet was read last.
    for (const [key, readings] of numericReadings) {
      const fact = facts[key];
      if (!fact || readings.length < 2) continue;
      if (new Set(readings.map((reading) => reading.unit ?? "")).size !== 1) continue;
      const values = readings.map((reading) => reading.value);
      const low = Math.min(...values);
      const high = Math.max(...values);
      if (low === high) continue;
      const pointers = readings
        .filter((reading) => Boolean(reading.evidence.versionId) && reading.evidence.pageNo !== null)
        .map((reading) => `${reading.evidence.versionId}:${reading.evidence.pageNo}`);
      if (pointers.length === 0) continue;
      fact.bounds = { low, high };
      fact.evidence = pointers;
      if (pointers.length === readings.length) fact.confidence = "verified";
    }

    // Address correspondence
    const addressOnPlans = String(facts["docs.address_on_plans"]?.value ?? "");
    if (addressOnPlans) {
      setFact(
        "docs.address_match",
        "Address on plans matches the application",
        addressesMatch(addressOnPlans, permit.address_line1),
        "system",
      );
    }

    // Sheet numbering across all drawing pages
    const drawingDocs = readyDocuments.filter((doc) =>
      ["site_plan", "floor_plan", "elevation", "building_section", "structural_drawing"].includes(doc.category),
    );
    if (drawingDocs.length > 0) {
      const pageRows = all<{ text: string | null }>(
        `SELECT text FROM document_pages WHERE document_version_id IN (${drawingDocs.map(() => "?").join(",")})`,
        drawingDocs.map((doc) => doc.version_id),
      );
      const numbered = pageRows.length > 0 && pageRows.every((row) =>
        /(?:SHEET|DWG)\s*(?:NO\.?|#)?\s*[:#]?\s*[A-Z]{1,3}[0-9]{0,2}\.[0-9]{1,2}|\bA[0-9]\.[0-9]\b/i.test(row.text ?? ""),
      );
      setFact("docs.sheet_numbers_present", "Every sheet carries a sheet number", numbered, "system");
    } else {
      setFact("docs.sheet_numbers_present", "Every sheet carries a sheet number", false, "system");
    }

    // Derived measurements
    const lotArea = Number(facts["doc.lot_area_sqft"]?.value ?? facts["project.lot_area_sqft"]?.value ?? 0);
    const footprint = Number(
      facts["doc.building_footprint_sqft"]?.value ??
        facts["doc.proposed_building_area_sqft"]?.value ??
        0,
    );
    if (lotArea > 0 && footprint > 0) {
      setFact("calc.lot_coverage_pct", "Lot coverage (%)", Number(((footprint / lotArea) * 100).toFixed(1)), "system", "%");
    }

    const revisionDate = facts["doc.revision_date"]?.value;
    const parsedRevision = typeof revisionDate === "string" ? parseDate(revisionDate) : null;
    if (parsedRevision) {
      const ageDays = Math.max(0, Math.round((Date.now() - parsedRevision.getTime()) / 86_400_000));
      setFact("doc.revision_age_days", "Drawing revision age", ageDays, "system", "days", evidenceMap.get("doc.revision_date"));
    }

    const checksSkipped: { ruleKey: string; reason: string }[] = [];
    const evaluations: { rule: RuleRow; definition: ComplianceRule; evaluation: RuleEvaluation }[] = [];

    for (const rule of rules) {
      const logic = parseRuleLogic(rule.logic_json);
      if (!logic) {
        checksSkipped.push({ ruleKey: rule.key, reason: "Rule configuration is not valid JSON." });
        continue;
      }
      if (!logic.passMessage || !logic.failMessage) {
        checksSkipped.push({ ruleKey: rule.key, reason: "Rule is missing pass/fail messages." });
        continue;
      }
      const complianceRule: ComplianceRule = {
        key: rule.key,
        name: rule.name,
        description: rule.description ?? "",
        category: rule.category as ComplianceRule["category"],
        severity: severityFromRule(rule.severity),
        requirementKey: rule.key,
        citationHint: rule.section_no ?? undefined,
        logic,
        version: rule.version,
      };
      evaluations.push({ rule, definition: complianceRule, evaluation: evaluateRuleWithIntervals(complianceRule, facts) });
    }

    const submittedAt = permit.submitted_at ?? permit.created_at;
    const findingsToInsert: {
      id: string;
      rule: RuleRow | null;
      /** The rule that produced the finding; null for a cross-document contradiction. */
      ruleKey: string | null;
      evaluation: RuleEvaluation | null;
      title: string;
      explanation: string;
      category: string;
      severity: Severity;
      outcome: AssessmentOutcome;
      verification: VerificationStatus;
      evidence: EvidenceInfo | null;
      extracted: Record<string, unknown>;
      expected: Record<string, unknown>;
      reviewerNote?: string;
      uncertainty: DeterminationAssessment;
      assessment: SealedAssessment | null;
    }[] = [];

    for (const { rule, definition, evaluation } of evaluations) {
      if (evaluation.outcome === "not_applicable") continue;

      // Citation gate: a finding without an approved, effective citation is not
      // shown to reviewers. It is recorded as skipped instead of being softened.
      let citationOk = Boolean(rule.regulation_section_id && rule.section_text && rule.code_ref);
      let citationReason = "";
      const citationWindow = assessCitationWindow(
        {
          status: rule.regulation_status,
          effectiveFrom: rule.effective_from,
          effectiveTo: rule.effective_to,
          codeRef: rule.code_ref,
        },
        submittedAt,
      );
      if (!citationOk) {
        citationReason = "No approved regulation section is linked to this rule.";
      } else if (citationWindow.problem === "not_approved") {
        citationOk = false;
        citationReason = `Regulation ${rule.code_ref} is in "${rule.regulation_status}" status, not approved.`;
      } else if (citationWindow.problem === "not_yet_effective") {
        citationOk = false;
        citationReason = `Regulation ${rule.code_ref} takes effect after this application was submitted.`;
      } else if (citationWindow.problem === "superseded") {
        citationOk = false;
        citationReason = `Regulation ${rule.code_ref} was superseded before this application was submitted.`;
      } else if (citationWindow.problem === "invalid_date") {
        citationOk = false;
        citationReason = `Regulation ${rule.code_ref} has an invalid effective date or the submission date is invalid.`;
      }

      if (!citationOk) {
        checksSkipped.push({ ruleKey: rule.key, reason: citationReason });
        continue;
      }

      const failedCondition = evaluation.conditions.find((condition) => !condition.met);
      const evidence =
        (failedCondition ? evidenceMap.get(failedCondition.fact) : undefined) ??
        (evaluation.conditions.map((condition) => evidenceMap.get(condition.fact)).find(Boolean)) ??
        null;

      const isActionable =
        evaluation.outcome === "potential_noncompliance" || evaluation.outcome === "missing_information";
      let explanation = evaluation.message;

      // Evidence verification is shared with the rest of the product rather than
      // reimplemented here, so the rules about citations, pages, excerpts, and
      // unsupported numbers stay in one tested place.
      const citedPage = evidence
        ? one<{ text: string | null }>(
            "SELECT text FROM document_pages WHERE document_version_id = ? AND page_no = ?",
            [evidence.versionId, evidence.pageNo],
          )
        : null;
      const evidenceCheck = verifyEvidence({
        claimText: evaluation.message,
        subject: evidence
          ? {
              documentId: evidence.documentId,
              versionId: evidence.versionId,
              pageNo: evidence.pageNo,
              excerpt: evidence.excerpt || null,
              bbox: evidence.bbox,
            }
          : { documentId: null, versionId: null, pageNo: null, excerpt: null, bbox: null },
        document: evidence
          ? {
              documentId: evidence.documentId,
              versionId: evidence.versionId,
              pageNo: evidence.pageNo,
              text: citedPage?.text ?? null,
            }
          : null,
        regulation: {
          sectionId: rule.regulation_section_id,
          codeRef: rule.code_ref,
          sectionNo: rule.section_no,
          status: rule.regulation_status,
          effectiveFrom: rule.effective_from,
          effectiveTo: rule.effective_to,
          sectionText: rule.section_text,
        },
        applicationDate: submittedAt,
        isActionable,
        extraAllowedText: [rule.section_text ?? "", evidence?.excerpt ?? ""],
      });

      // A passed check on declared facts has no evidence trail to verify; keep
      // its historical label rather than claiming evidence that does not exist.
      const verification: VerificationStatus =
        evidence || isActionable || evaluation.outcome === "unable_to_determine"
          ? evidenceCheck.verificationStatus
          : "verified";

      const limitations = [...evidenceCheck.limitations];
      if (!evidence && evaluation.outcome === "unable_to_determine") {
        limitations.push(
          "This check did not run because a required measurement is missing from the submission. It is a request for information, not a conclusion.",
        );
      }

      if (limitations.length > 0) {
        explanation = `${explanation}\n\nReviewer note: ${[...new Set(limitations)].join(" ")}`;
      }

      // Uncertainty is a set of named evidence conditions, never a score. It
      // decides whether this candidate may be presented as supported, needs a
      // person to confirm one named gap, or is an abstention.
      const determination = assessDetermination({
        verification: evidenceCheck,
        applicability: evaluation.applicability ?? null,
        missingFacts:
          evaluation.applicability?.missingFacts ??
          (evaluation.skippedReason ? [evaluation.skippedReason] : []),
        isActionable,
      });

      // A proof-carrying record freezes the rule, facts, citation snapshot, and
      // evidence pointer that produced this recommendation. Its own verifier
      // re-executes the rule later; the record is not a legal decision.
      const assessment = buildAssessment({
        permitId,
        municipalityId: permit.municipality_id,
        submittedAt,
        project: { classification: permit.type_code, jurisdiction: permit.city },
        rule: definition,
        citation: {
          regulationId: rule.regulation_id,
          sectionId: rule.regulation_section_id ?? "",
          codeRef: rule.code_ref ?? "",
          sectionNo: rule.section_no ?? "",
          status: rule.regulation_status ?? "unknown",
          effectiveFrom: rule.effective_from,
          effectiveTo: rule.effective_to,
          sectionText: rule.section_text ?? "",
        },
        applicability: evaluation.applicability ?? null,
        facts,
        evaluation,
        exceptions: { considered: [], applied: [] },
        limitations,
      });

      findingsToInsert.push({
        id: uid("fnd"),
        rule,
        ruleKey: rule.key,
        evaluation,
        title: evaluation.ruleName,
        explanation,
        category: rule.category,
        severity: severityFromRule(rule.severity),
        outcome: evaluation.outcome,
        verification,
        evidence,
        extracted: Object.fromEntries(
          evaluation.conditions.map((condition) => [condition.fact, condition.actual]),
        ),
        expected: Object.fromEntries(
          evaluation.conditions.map((condition) => [condition.fact, condition.expected]),
        ),
        reviewerNote: evaluation.reviewerNote,
        uncertainty: determination,
        assessment,
      });
    }

    // Declared values must agree with the drawings. A mismatch is a finding even
    // when both values are individually plausible. The same field can appear on
    // more than one sheet, so at most one mismatch per field is recorded.
    const mismatchFields = new Set<string>();
    for (const field of fields) {
      if (!["proposed_building_area_sqft", "building_height_ft", "lot_area_sqft", "front_setback_ft"].includes(field.field_key)) {
        continue;
      }
      const declaredRaw = answerMap.get(field.field_key);
      if (!declaredRaw) continue;
      const declared = Number(declaredRaw.replace(/[^0-9.]/g, ""));
      const extracted = Number(field.normalized_value);
      if (!Number.isFinite(declared) || !Number.isFinite(extracted)) continue;
      const difference = Math.abs(declared - extracted);
      const tolerance = field.unit === "ft" ? 0.5 : Math.max(5, extracted * 0.05);
      if (difference <= tolerance) continue;
      const document = documents.find((doc) => doc.version_id === field.document_version_id);
      const citation = rules.find((rule) => rule.key === "DOC-ADDRESS-MATCH");
      const mismatchDescription =
        `Declared ${declared} ${field.unit ?? ""} for ${field.label.toLowerCase()} disagrees with the drawing's ${extracted} ${field.unit ?? ""}`;
      const evidence: EvidenceInfo | null = document
        ? {
            documentId: document.id,
            versionId: field.document_version_id,
            pageNo: field.page_no,
            excerpt: field.evidence_excerpt ?? "",
            bbox: parseJson(field.bbox_json, null),
          }
        : null;
      const mismatchText =
        `The application declares ${declared} ${field.unit ?? ""} for ${field.label.toLowerCase()}, but the drawings show ${extracted} ${field.unit ?? ""}. ` +
        `Confirm which value is correct before the permit is approved.`;
      // Two sources that disagree cannot be "verified" against each other, so the
      // evidence trail is scored the same way as any other finding and the
      // contradiction itself is recorded as the reason for abstaining.
      const citedPageRow = evidence
        ? one<{ text: string | null }>(
            "SELECT text FROM document_pages WHERE document_version_id = ? AND page_no = ?",
            [evidence.versionId, evidence.pageNo],
          )
        : null;
      const mismatchVerification = verifyEvidence({
        claimText: mismatchText,
        subject: evidence
          ? {
              documentId: evidence.documentId,
              versionId: evidence.versionId,
              pageNo: evidence.pageNo,
              excerpt: evidence.excerpt || null,
              bbox: evidence.bbox,
            }
          : { documentId: null, versionId: null, pageNo: null, excerpt: null, bbox: null },
        document: evidence
          ? {
              documentId: evidence.documentId,
              versionId: evidence.versionId,
              pageNo: evidence.pageNo,
              text: citedPageRow?.text ?? null,
            }
          : null,
        regulation: citation
          ? {
              sectionId: citation.regulation_section_id,
              codeRef: citation.code_ref,
              sectionNo: citation.section_no,
              status: citation.regulation_status,
              effectiveFrom: citation.effective_from,
              effectiveTo: citation.effective_to,
              sectionText: citation.section_text,
            }
          : null,
        applicationDate: submittedAt,
        isActionable: true,
        extraAllowedText: [String(declared), String(extracted), declaredRaw],
        contradictions: [mismatchDescription],
      });
      if (mismatchFields.has(field.field_key)) continue;
      mismatchFields.add(field.field_key);
      const mismatchDetermination = assessDetermination({
        verification: mismatchVerification,
        applicability: null,
        missingFacts: [],
        isActionable: true,
        contradictions: [mismatchDescription],
      });
      findingsToInsert.push({
        id: uid("fnd"),
        // Cross-document consistency is an administrative filing requirement;
        // attach the approved section so the finding is citable in a notice.
        rule: citation ?? null,
        ruleKey: null,
        evaluation: null,
        title: "Application value differs from the drawings",
        explanation: mismatchText,
        category: "administrative",
        severity: "medium",
        outcome: "potential_noncompliance",
        verification: mismatchVerification.verificationStatus,
        evidence,
        extracted: { declared, drawing: extracted },
        expected: { difference: Number(difference.toFixed(2)) },
        reviewerNote: citation?.section_no
          ? `See ${citation.code_ref} ${citation.section_no} for the filing requirement.`
          : undefined,
        uncertainty: mismatchDetermination,
        // A contradiction between two sources is not a rule assessment. It has
        // no frozen rule to re-execute, so it is deliberately left without an
        // assessment record and is labelled as such in the review panel.
        assessment: null,
      });
    }

    // Missing required documents are shown by the deterministic checklist on
    // the staff page and enforced at submission. They are not emitted as
    // findings here because a checklist gap has no regulation citation and must
    // never become an evidence-free correction item.

    const actionable = findingsToInsert.filter(
      (finding) => finding.outcome === "potential_noncompliance" || finding.outcome === "missing_information",
    );
    const highSeverity = actionable.filter((finding) => finding.severity === "high" || finding.severity === "critical");
    const riskLevel: "low" | "medium" | "high" =
      highSeverity.length > 0 ? "high" : actionable.length > 0 ? "medium" : "low";

    const summary = `${findingsToInsert.length} checks produced recorded outcomes across ${readyDocuments.length} processed document${readyDocuments.length === 1 ? "" : "s"}. ${actionable.length} item${actionable.length === 1 ? "" : "s"} need attention${highSeverity.length > 0 ? `, including ${highSeverity.length} high-severity` : ""}. Recommendations require reviewer disposition.`;

    const tokensIn = 0;
    const tokensOut = 0;
    const costCents = 0;

    tx(() => {
      run(
        "UPDATE findings SET superseded_at = ? WHERE permit_id = ? AND reviewer_disposition = 'pending' AND superseded_at IS NULL",
        [now, permitId],
      );
      for (const finding of findingsToInsert) {
        const evidence = finding.evidence;
        run(
          `INSERT INTO findings (id, municipality_id, permit_id, review_run_id, requirement_key, category, title, explanation,
            severity, outcome, regulation_id, regulation_section_id, cited_text, evidence_document_id, evidence_version_id,
            evidence_page, evidence_excerpt, bbox_json, extracted_values_json, expected_values_json, verification_status,
            rule_key, ai_model, confidence_label, uncertainty_json, reviewer_disposition, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
          [
            finding.id,
            permit.municipality_id,
            permitId,
            runId,
            finding.rule?.key ?? finding.title.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 60),
            finding.category,
            finding.title,
            finding.explanation,
            finding.severity,
            finding.outcome,
            finding.rule?.regulation_id ?? null,
            finding.rule?.regulation_section_id ?? null,
            finding.rule?.section_text ?? null,
            evidence?.documentId ?? null,
            evidence?.versionId ?? null,
            evidence?.pageNo ?? null,
            evidence?.excerpt ?? null,
            evidence?.bbox ? json(evidence.bbox) : null,
            json(finding.extracted),
            json(finding.expected),
            finding.verification,
            finding.ruleKey,
            info.textModel,
            finding.uncertainty.label,
            json(finding.uncertainty),
            now,
          ],
        );
        if (evidence) {
          run(
            `INSERT INTO finding_evidence (id, finding_id, document_version_id, page_no, excerpt, bbox_json, kind, created_at)
             VALUES (?, ?, ?, ?, ?, ?, 'text', ?)`,
            [
              uid("fev"),
              finding.id,
              evidence.versionId,
              evidence.pageNo,
              evidence.excerpt,
              evidence.bbox ? json(evidence.bbox) : null,
              now,
            ],
          );
        }
        if (finding.assessment) {
          const verification = verifySealedAssessment(finding.assessment);
          run(
            `INSERT INTO assessment_records (id, municipality_id, permit_id, finding_id, review_run_id, rule_key, rule_version,
               regulation_section_id, assessment_hash, content_json, validation_status, validation_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              uid("asm"),
              permit.municipality_id,
              permitId,
              finding.id,
              runId,
              finding.assessment.content.rule.key,
              finding.assessment.content.rule.version,
              finding.assessment.content.citation.sectionId || null,
              finding.assessment.hash,
              json(finding.assessment.content),
              verification.valid ? "valid" : "invalid",
              json(verification),
              now,
            ],
          );
        }
      }
      run(
        `UPDATE review_runs SET status = 'completed', documents_analyzed = ?, checks_performed = ?, checks_skipped_json = ?,
           tokens_in = ?, tokens_out = ?, cost_cents = ?, finished_at = ? WHERE id = ?`,
        [readyDocuments.length, evaluations.length, json(checksSkipped), tokensIn, tokensOut, costCents, nowIso(), runId],
      );
      run("UPDATE permits SET ai_summary = ?, risk_level = ?, updated_at = ? WHERE id = ?", [
        summary,
        riskLevel,
        nowIso(),
        permitId,
      ]);
    });

    recordAgentExecution({
      municipalityId: permit.municipality_id,
      reviewRunId: runId,
      agentKey: "compliance_review",
      startedAt: now,
      finishedAt: nowIso(),
      input: { permitId, ruleCount: rules.length },
      output: { checks: findingsToInsert.length, actionable: actionable.length },
    });
    recordAgentExecution({
      municipalityId: permit.municipality_id,
      reviewRunId: runId,
      agentKey: "evidence_verification",
      startedAt: now,
      finishedAt: nowIso(),
      input: { findings: findingsToInsert.length },
      output: {
        verified: findingsToInsert.filter((f) => f.verification === "verified").length,
        unverified: findingsToInsert.filter((f) => f.verification !== "verified").length,
      },
    });
    recordAiUsage({
      municipalityId: permit.municipality_id,
      permitId,
      purpose: "permit_review",
      provider: info.provider,
      model: info.textModel,
      tokensIn,
      tokensOut,
      costCents,
    });
    appendAuditEvent({
      municipalityId: permit.municipality_id,
      actorUserId: options.actorId ?? null,
      actorRole: options.runnerRole ?? "system",
      action: "review.completed",
      entityType: "permit",
      entityId: permitId,
      metadata: {
        runId,
        checks: findingsToInsert.length,
        actionable: actionable.length,
        provider: info.provider,
        model: info.textModel,
        riskLevel,
      },
    });

    return {
      runId,
      status: "completed",
      cached: false,
      findings: findingsToInsert.map((finding) => ({
        id: finding.id,
        title: finding.title,
        explanation: finding.explanation,
        category: finding.category,
        severity: finding.severity,
        outcome: finding.outcome,
        verificationStatus: finding.verification,
        ruleKey: finding.ruleKey,
        requirementKey: finding.ruleKey,
        regulationSectionId: finding.rule?.regulation_section_id ?? null,
        codeRef: finding.rule?.code_ref ?? null,
        sectionNo: finding.rule?.section_no ?? null,
        citedText: finding.rule?.section_text ?? null,
        sourceUrl: finding.rule?.source_url ?? null,
        evidenceDocumentId: finding.evidence?.documentId ?? null,
        evidenceVersionId: finding.evidence?.versionId ?? null,
        evidencePage: finding.evidence?.pageNo ?? null,
        evidenceExcerpt: finding.evidence?.excerpt ?? null,
        bbox: finding.evidence?.bbox ?? null,
        disposition: "pending",
        uncertainty: finding.uncertainty,
      })),
      checksPerformed: evaluations.length,
      checksSkipped,
      summary,
      riskLevel,
      provider: info.provider,
      model: info.textModel,
      documentsAnalyzed: readyDocuments.length,
      durationMs: Date.now() - startedAt,
      limitations: [
        "Deterministic checks only: no structural engineering or life-safety analysis is performed.",
        "Scanned pages without a text layer are not read (OCR is not enabled).",
        "Every finding is a recommendation and requires reviewer disposition.",
      ],
    };
  } catch (error) {
    run("UPDATE review_runs SET status = 'failed', error = ?, finished_at = ? WHERE id = ?", [
      (error as Error).message.slice(0, 900),
      nowIso(),
      runId,
    ]);
    throw error;
  }
}

/** Extract the rule library limits actually in use for a municipality. */
export function configuredRuleCount(municipalityId: string): number {
  return count("SELECT COUNT(*) AS c FROM compliance_rules WHERE municipality_id = ? AND enabled = 1", [
    municipalityId,
  ]);
}

export { DEFAULT_LIMITS };
