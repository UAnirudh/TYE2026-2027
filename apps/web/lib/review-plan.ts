import "server-only";
import { all, one, parseJson } from "@civiclayer/database";
import {
  planReview,
  type PlanCitationInput,
  type PlanDocumentInput,
  type PlanRuleInput,
  type ReviewPlan,
} from "@civiclayer/document-intelligence";

/**
 * Read model for the pre-review plan (CL6-005).
 *
 * The plan says what the stored rules could check, what they would ask for, and
 * what the product cannot assess. It never reports a check as passed. Facts are
 * "supplied" when the submission already contains them or the pipeline derives
 * them deterministically; that is availability, not a result.
 */

interface PlanPermitRow {
  id: string;
  permit_type_id: string;
  submitted_at: string | null;
  created_at: string;
  description: string | null;
  valuation_cents: number | null;
  type_code: string;
  required_documents_json: string;
  zoning: string | null;
  lot_area_sqft: number | null;
}

interface PlanDocumentRow {
  id: string;
  name: string;
  category: string;
  version_id: string | null;
  processing_status: string | null;
  page_count: number | null;
  page_rows: number;
  text_pages: number;
}

interface PlanFieldRow {
  field_key: string;
  normalized_value: string | null;
}

interface PlanRuleRow {
  key: string;
  name: string;
  category: string;
  severity: string;
  logic_json: string;
  section_id: string | null;
  section_no: string | null;
  code_ref: string | null;
  status: string | null;
  effective_from: string | null;
  effective_to: string | null;
}

const FIELD_FACT: Record<string, string> = {
  "property.address": "docs.address_on_plans",
  parcel_id: "docs.parcel_id",
  zoning: "docs.zoning",
  sheet_number: "docs.sheet_number",
};

const DRAWING_CATEGORIES = new Set([
  "site_plan",
  "floor_plan",
  "elevation",
  "building_section",
  "structural_drawing",
]);

/** Return the readiness inputs, or null when the stored rule cannot run. */
function parseRuleNeed(raw: string): { requires: string[]; hasScope: boolean } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const logic = parsed as {
    requires?: unknown;
    appliesWhen?: unknown;
    passMessage?: unknown;
    failMessage?: unknown;
  };
  if (typeof logic.passMessage !== "string" || typeof logic.failMessage !== "string") return null;
  const requires = Array.isArray(logic.requires)
    ? logic.requires.filter((key): key is string => typeof key === "string")
    : [];
  const hasScope = Array.isArray(logic.appliesWhen) && logic.appliesWhen.length > 0;
  return { requires, hasScope };
}

export function loadReviewPlan(permitId: string, municipalityId: string): ReviewPlan | null {
  const permit = one<PlanPermitRow>(
    `SELECT p.id, p.permit_type_id, p.submitted_at, p.created_at, p.description, p.valuation_cents,
            t.code AS type_code, t.required_documents_json, pr.zoning, pr.lot_area_sqft
     FROM permits p
     JOIN permit_types t ON t.id = p.permit_type_id
     JOIN properties pr ON pr.id = p.property_id
     WHERE p.id = ? AND p.municipality_id = ? AND p.deleted_at IS NULL`,
    [permitId, municipalityId],
  );
  if (!permit) return null;

  const documentRows = all<PlanDocumentRow>(
    `SELECT d.id, d.name, d.category, v.id AS version_id, v.processing_status, v.page_count,
            (SELECT COUNT(*) FROM document_pages pg WHERE pg.document_version_id = v.id) AS page_rows,
            (SELECT COUNT(*) FROM document_pages pg
              WHERE pg.document_version_id = v.id AND pg.text IS NOT NULL AND TRIM(pg.text) <> '') AS text_pages
     FROM documents d
     LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.municipality_id = ? AND d.deleted_at IS NULL
     ORDER BY d.created_at`,
    [permitId, municipalityId],
  );
  const versionIds = documentRows
    .map((document) => document.version_id)
    .filter((id): id is string => Boolean(id));
  const fields = versionIds.length
    ? all<PlanFieldRow>(
        `SELECT field_key, normalized_value FROM extracted_fields
         WHERE document_version_id IN (${versionIds.map(() => "?").join(", ")})`,
        versionIds,
      )
    : [];
  const answers = all<{ field_key: string }>(
    "SELECT field_key FROM application_answers WHERE permit_id = ?",
    [permitId],
  );
  const ruleRows = all<PlanRuleRow>(
    `SELECT cr.key, cr.name, cr.category, cr.severity, cr.logic_json,
            s.id AS section_id, s.section_no, r.code_ref, r.status, r.effective_from, r.effective_to
     FROM compliance_rules cr
     LEFT JOIN regulation_sections s ON s.id = cr.regulation_section_id
     LEFT JOIN regulations r ON r.id = s.regulation_id
     WHERE cr.municipality_id = ? AND cr.enabled = 1
     ORDER BY cr.key`,
    [municipalityId],
  );

  const documents: PlanDocumentInput[] = documentRows.map((document) => ({
    id: document.id,
    name: document.name,
    category: document.category,
    processingStatus: document.processing_status ?? "missing",
    pageCount: document.page_count,
    hasTextLayer: document.page_rows === 0 ? null : document.text_pages > 0,
  }));

  const supplied = new Set<string>([
    "project.address",
    "project.permit_type_code",
    "project.description",
    "docs.sheet_numbers_present",
  ]);
  if (permit.zoning) supplied.add("project.zoning");
  if (permit.lot_area_sqft !== null) supplied.add("project.lot_area_sqft");
  if (permit.valuation_cents !== null) supplied.add("project.valuation_cents");
  for (const document of documentRows) {
    if (document.processing_status === "ready") supplied.add(`docs.has_${document.category}`);
  }

  const fieldKeys = new Set<string>();
  for (const field of fields) {
    supplied.add(FIELD_FACT[field.field_key] ?? `doc.${field.field_key}`);
    fieldKeys.add(field.field_key);
  }
  const hasPlanAddress = fields.some(
    (field) => field.field_key === "property.address" && (field.normalized_value ?? "").trim() !== "",
  );
  if (hasPlanAddress) supplied.add("docs.address_match");
  if (fieldKeys.has("revision_date")) supplied.add("doc.revision_age_days");
  const hasFootprint = fieldKeys.has("building_footprint_sqft") || fieldKeys.has("proposed_building_area_sqft");
  if ((permit.lot_area_sqft ?? 0) > 0 && hasFootprint) supplied.add("calc.lot_coverage_pct");

  for (const answer of answers) {
    supplied.add(`declared.${answer.field_key}`);
    if (answer.field_key === "relationship") supplied.add("applicant.relationship");
    if (answer.field_key === "contractor_license") supplied.add("applicant.contractor_license");
  }

  const rules: PlanRuleInput[] = [];
  let unreadableRules = 0;
  for (const row of ruleRows) {
    const need = parseRuleNeed(row.logic_json);
    if (!need) {
      unreadableRules += 1;
      continue;
    }
    const citation: PlanCitationInput | null = row.section_id
      ? {
          codeRef: row.code_ref,
          sectionNo: row.section_no,
          status: row.status,
          effectiveFrom: row.effective_from,
          effectiveTo: row.effective_to,
        }
      : null;
    rules.push({
      key: row.key,
      name: row.name,
      category: row.category,
      severity: row.severity,
      requires: need.requires,
      citation,
      hasScopeConditions: need.hasScope,
    });
  }

  const plan = planReview({
    documents,
    rules,
    suppliedFacts: [...supplied],
    requiredDocumentCategories: parseJson<string[]>(permit.required_documents_json, []),
    applicationDate: permit.submitted_at ?? permit.created_at,
  });
  if (unreadableRules > 0) {
    plan.unsupported.push({
      area: "Rule configuration",
      reason: `${unreadableRules} enabled rule${unreadableRules === 1 ? "" : "s"} cannot be parsed or lacks pass/fail text, so the pipeline will skip ${unreadableRules === 1 ? "it" : "them"}.`,
    });
  }
  return plan;
}
