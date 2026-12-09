import "server-only";
import { z } from "zod";
import { all, nowIso, one, parseJson, run, uid } from "@civiclayer/database";
import { appendAuditEvent } from "@civiclayer/database";
import {
  evaluateCompleteness,
  fingerprint,
  type ApplicationDocumentSnapshot,
  type ApplicationFieldRequirement,
  type ApplicationSnapshot,
  type CompletenessConfiguration,
  type CompletenessOutcome,
  type CompletenessReport,
  type ExtractedFactSnapshot,
  type RequirementSource,
} from "@civiclayer/rules-engine";
import { DOCUMENT_CATEGORIES } from "@civiclayer/contracts";
import { ApiError } from "./api";
import type { PermitAccess } from "./permits";

/**
 * Assemble the completeness configuration from administrator-controlled
 * records, evaluate one submission, and store the result idempotently.
 *
 * The configuration is read from the tenant's permit type only. A caller can
 * never supply a requirement set, a jurisdiction, or another municipality's
 * identifiers.
 */

const fieldConfigSchema = z.object({
  key: z.string().min(1).max(100),
  label: z.string().min(1).max(200),
  type: z.enum(["text", "textarea", "number", "select", "checkbox"]),
  required: z.boolean().default(false),
  options: z.array(z.string().max(200)).max(100).optional(),
  help: z.string().max(1000).optional(),
  unit: z.string().max(20).optional(),
  /** Compact administrator-authored condition: this field equals one value. */
  requiredWhen: z
    .object({
      field: z.string().min(1).max(100),
      equals: z.union([z.string().max(200), z.number(), z.boolean()]),
    })
    .optional(),
});

const formConfigSchema = z.array(fieldConfigSchema).max(120);
const documentConfigSchema = z.array(z.string().min(1).max(60)).max(50);

/** Field keys the PDF extractor can produce, so a comparison is possible. */
const EXTRACTABLE_NUMERIC_KEYS = new Set([
  "proposed_building_area_sqft",
  "building_height_ft",
  "lot_area_sqft",
  "front_setback_ft",
  "side_setback_north_ft",
  "side_setback_south_ft",
  "rear_setback_ft",
  "adu_area_sqft",
]);

const UNSUPPORTED_CHECKS = [
  {
    label: "Structural, fire, electrical and energy engineering",
    reason: "CivicLayer does not perform professional engineering review or certify life-safety compliance.",
  },
  {
    label: "Drawing scale and unverified geometry",
    reason: "No verified scale or geometric measurement is used by this check.",
  },
  {
    label: "Field conditions and as-built verification",
    reason: "Requires a site inspection by an authorised person.",
  },
];

interface PermitTypeRow {
  code: string;
  name: string;
  form_schema_json: string;
  required_documents_json: string;
  municipality_id: string;
}

function parseConfigurationSources(row: PermitTypeRow): {
  fields: z.infer<typeof formConfigSchema>;
  documents: string[];
} {
  const form = formConfigSchema.safeParse(parseJson<unknown>(row.form_schema_json, []));
  if (!form.success) {
    throw new ApiError(
      422,
      "invalid_form_configuration",
      "This permit type's form configuration is not valid. An administrator must correct it before a completeness check can run.",
    );
  }
  const documents = documentConfigSchema.safeParse(parseJson<unknown>(row.required_documents_json, []));
  if (!documents.success) {
    throw new ApiError(
      422,
      "invalid_document_configuration",
      "This permit type's required-document configuration is not valid. An administrator must correct it before a completeness check can run.",
    );
  }
  return { fields: form.data, documents: documents.data };
}

function buildConfiguration(row: PermitTypeRow): CompletenessConfiguration {
  const { fields, documents } = parseConfigurationSources(row);
  const knownCategories = new Set<string>(DOCUMENT_CATEGORIES);
  const configurationFingerprint = fingerprint({ fields, documents });
  const source: RequirementSource = {
    kind: "permit_type_configuration",
    label: `${row.code} required fields and documents`,
    version: configurationFingerprint,
  };

  const fieldRequirements: ApplicationFieldRequirement[] = fields.map((field) => ({
    key: field.key,
    label: field.label,
    required: field.required,
    unit: field.unit,
    acceptedValues: field.type === "select" && field.options && field.options.length > 0 ? field.options : undefined,
    requiredWhen: field.requiredWhen
      ? { op: "equals", field: field.requiredWhen.field, value: field.requiredWhen.equals }
      : undefined,
    source,
  }));

  const documentRequirements = documents.map((category) => ({
    key: `document:${category}`,
    label: category.replace(/_/g, " "),
    categories: [category],
    requiresProcessed: true,
    source,
  }));

  const consistencyChecks = fields
    .filter(
      (field) =>
        field.type === "number" && field.unit !== undefined && EXTRACTABLE_NUMERIC_KEYS.has(field.key),
    )
    .map((field) => ({
      key: `consistency:${field.key}`,
      label: `${field.label} on the application and in the documents`,
      answerField: field.key,
      documentFactKey: field.key,
      mode: "number" as const,
      unit: field.unit,
      tolerance: 0,
      source,
    }));

  const unknownCategories = documents
    .filter((category) => !knownCategories.has(category))
    .map((category) => ({
      label: `Document category "${category}"`,
      reason: "This category is not recognised by the document classifier, so a person must confirm the correct file.",
    }));

  return {
    jurisdictionId: row.municipality_id,
    permitTypeCode: row.code,
    configurationVersion: configurationFingerprint,
    source,
    fields: fieldRequirements,
    documents: documentRequirements,
    consistencyChecks,
    unsupportedChecks: [...UNSUPPORTED_CHECKS, ...unknownCategories],
  };
}

function loadPermitTypeById(permitTypeId: string, municipalityId: string): PermitTypeRow {
  const row = one<PermitTypeRow>(
    `SELECT code, name, form_schema_json, required_documents_json, municipality_id
     FROM permit_types WHERE id = ? AND municipality_id = ?`,
    [permitTypeId, municipalityId],
  );
  if (!row) throw new ApiError(404, "permit_type_not_found", "That permit type is not configured for this municipality.");
  return row;
}

function loadPermitTypeByCode(municipalityId: string, code: string): PermitTypeRow {
  const row = one<PermitTypeRow>(
    `SELECT code, name, form_schema_json, required_documents_json, municipality_id
     FROM permit_types WHERE municipality_id = ? AND code = ? AND enabled = 1`,
    [municipalityId, code],
  );
  if (!row) {
    throw new ApiError(404, "permit_type_not_found", "That permit type is not configured for this municipality.");
  }
  return row;
}

function loadDocuments(permitId: string): ApplicationDocumentSnapshot[] {
  const rows = all<{
    id: string;
    category: string;
    processing_status: string;
    version_no: number;
    is_current: number;
  }>(
    `SELECT v.id, d.category, v.processing_status, v.version_no,
            CASE WHEN d.current_version_id = v.id THEN 1 ELSE 0 END AS is_current
     FROM documents d JOIN document_versions v ON v.document_id = d.id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL
     ORDER BY d.created_at, v.version_no`,
    [permitId],
  );
  return rows.map((row) => ({
    id: row.id,
    category: row.category,
    processingStatus: ["queued", "processing", "ready", "failed"].includes(row.processing_status)
      ? (row.processing_status as ApplicationDocumentSnapshot["processingStatus"])
      : "queued",
    version: row.version_no,
    superseded: row.is_current === 0,
  }));
}

function loadFacts(permitId: string): ExtractedFactSnapshot[] {
  const rows = all<{
    field_key: string;
    normalized_value: string | null;
    unit: string | null;
    page_no: number | null;
    document_id: string;
  }>(
    `SELECT ef.field_key, ef.normalized_value, ef.unit, ef.page_no, d.id AS document_id
     FROM extracted_fields ef
     JOIN document_versions v ON v.id = ef.document_version_id
     JOIN documents d ON d.id = v.document_id
     WHERE ef.permit_id = ? AND d.current_version_id = v.id AND d.deleted_at IS NULL
       AND ef.normalized_value IS NOT NULL`,
    [permitId],
  );
  return rows.map((row) => ({
    key: row.field_key,
    value: row.normalized_value ?? "",
    unit: row.unit,
    documentId: row.document_id,
    page: row.page_no,
  }));
}

function loadAnswers(permitId: string): Record<string, string> {
  const rows = all<{ field_key: string; value: string | null }>(
    "SELECT field_key, value FROM application_answers WHERE permit_id = ?",
    [permitId],
  );
  const answers: Record<string, string> = {};
  for (const row of rows) {
    if (row.value !== null) answers[row.field_key] = row.value;
  }
  return answers;
}

export interface StoredCompletenessCheck {
  checkId: string;
  checkedAt: string;
  cached: boolean;
  report: CompletenessReport;
}

/**
 * Evaluate a stored permit and persist the result.
 *
 * The caller must have checked record access with `ensurePermitAccess` first.
 * Auditors are read-only and are rejected by the route, not here.
 */
function buildSnapshot(permit: PermitAccess, permitType: PermitTypeRow): ApplicationSnapshot {
  return {
    permitTypeCode: permitType.code,
    asOf: permit.submitted_at ?? nowIso(),
    answers: loadAnswers(permit.id),
    documents: loadDocuments(permit.id),
    facts: loadFacts(permit.id),
  };
}

/**
 * Evaluate the stored permit against its current permit-type configuration.
 * Pure with respect to application records: no write, no model call, no clock.
 * Callers must have checked record access first.
 */
export function evaluateCurrentCompleteness(permit: PermitAccess): CompletenessReport {
  const permitType = loadPermitTypeById(permit.permit_type_id, permit.municipality_id);
  const configuration = buildConfiguration(permitType);
  return evaluateCompleteness({ configuration, snapshot: buildSnapshot(permit, permitType) });
}

export function runCompletenessCheck(input: { permit: PermitAccess; actorId: string | null }): StoredCompletenessCheck {
  const { permit, actorId } = input;
  const report = evaluateCurrentCompleteness(permit);

  const now = nowIso();
  const inserted = run(
    `INSERT OR IGNORE INTO completeness_checks
       (id, municipality_id, permit_id, permit_type_id, outcome, requirements_evaluated,
        missing_fields, missing_documents, inconsistencies, fingerprint, result_json, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      uid("cmp"),
      permit.municipality_id,
      permit.id,
      permit.permit_type_id,
      report.outcome,
      report.requirementsApplicable,
      report.missingFields.length,
      report.missingDocuments.length,
      report.potentialInconsistencies.length,
      report.inputsFingerprint,
      JSON.stringify(report),
      actorId,
      now,
    ],
  );

  if (inserted.changes > 0) {
    appendAuditEvent({
      municipalityId: permit.municipality_id,
      actorUserId: actorId,
      actorRole: null,
      action: "completeness.checked",
      entityType: "permit",
      entityId: permit.id,
      metadata: {
        outcome: report.outcome,
        fingerprint: report.inputsFingerprint,
        missingFields: report.missingFields.length,
        missingDocuments: report.missingDocuments.length,
        inconsistencies: report.potentialInconsistencies.length,
      },
    });
  }

  const stored = one<{ id: string; created_at: string; result_json: string }>(
    `SELECT id, created_at, result_json FROM completeness_checks
     WHERE permit_id = ? AND fingerprint = ? AND municipality_id = ?`,
    [permit.id, report.inputsFingerprint, permit.municipality_id],
  );
  if (!stored) {
    // The row was just written in this transaction-ordered connection; if this
    // ever fails, return the fresh report rather than a misleading cached one.
    return { checkId: "", checkedAt: now, cached: false, report };
  }
  const storedReport = parseJson<CompletenessReport | null>(stored.result_json, null);
  return {
    checkId: stored.id,
    checkedAt: stored.created_at,
    cached: inserted.changes === 0,
    report: storedReport ?? report,
  };
}

export interface LatestCompletenessCheck {
  checkId: string;
  checkedAt: string;
  report: CompletenessReport;
  /** True when the stored fingerprint no longer matches the current inputs. */
  stale: boolean;
  staleReason: string | null;
}

/**
 * The most recent stored check for a permit, or null when none has run.
 *
 * The stored report is compared with a fresh evaluation of the current answers,
 * documents, and configuration. A stored "complete" must not keep a green
 * badge after the inputs have changed. This performs no write and no model
 * call.
 */
export function readLatestCompletenessCheck(permit: PermitAccess): LatestCompletenessCheck | null {
  const row = one<{ id: string; created_at: string; result_json: string }>(
    `SELECT id, created_at, result_json FROM completeness_checks
     WHERE permit_id = ? AND municipality_id = ?
     ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    [permit.id, permit.municipality_id],
  );
  if (!row) return null;
  const report = parseJson<CompletenessReport | null>(row.result_json, null);
  if (!report || report.schemaVersion !== "1.0") return null;

  try {
    const current = evaluateCurrentCompleteness(permit);
    const stale = current.inputsFingerprint !== report.inputsFingerprint;
    return {
      checkId: row.id,
      checkedAt: row.created_at,
      report,
      stale,
      staleReason: stale
        ? "The answers, documents, or permit-type configuration changed after this check. Run it again to replace this report."
        : null,
    };
  } catch {
    // A configuration that cannot be parsed must not leave an old report
    // looking current.
    return {
      checkId: row.id,
      checkedAt: row.created_at,
      report,
      stale: true,
      staleReason: "The current configuration could not be evaluated. An administrator must correct it before this report can be trusted.",
    };
  }
}

export interface CompletenessCheckSummary {
  id: string;
  outcome: CompletenessOutcome;
  checkedAt: string;
  requirementsEvaluated: number;
  missingFields: number;
  missingDocuments: number;
  inconsistencies: number;
}

/** Recent stored checks for one permit, newest first. Read-only. */
export function listCompletenessChecks(
  permitId: string,
  municipalityId: string,
  limit = 5,
): CompletenessCheckSummary[] {
  const bounded = Math.min(20, Math.max(1, Math.trunc(limit)));
  const rows = all<{
    id: string;
    outcome: string;
    checked_at: string;
    requirements_evaluated: number;
    missing_fields: number;
    missing_documents: number;
    inconsistencies: number;
  }>(
    `SELECT id, outcome, created_at AS checked_at, requirements_evaluated, missing_fields, missing_documents, inconsistencies
     FROM completeness_checks WHERE permit_id = ? AND municipality_id = ?
     ORDER BY created_at DESC, rowid DESC LIMIT ?`,
    [permitId, municipalityId, bounded],
  );
  const outcomes: CompletenessOutcome[] = ["complete", "incomplete", "needs_human_review", "configuration_invalid"];
  return rows.map((row) => ({
    id: row.id,
    outcome: outcomes.includes(row.outcome as CompletenessOutcome)
      ? (row.outcome as CompletenessOutcome)
      : "configuration_invalid",
    checkedAt: row.checked_at,
    requirementsEvaluated: row.requirements_evaluated,
    missingFields: row.missing_fields,
    missingDocuments: row.missing_documents,
    inconsistencies: row.inconsistencies,
  }));
}

export interface StandaloneEvaluationInput {
  municipalityId: string;
  permitTypeCode: string;
  asOf: string;
  answers: Record<string, string | number | boolean | null>;
  documents: ApplicationDocumentSnapshot[];
  facts: ExtractedFactSnapshot[];
}

/**
 * Evaluate a supplied snapshot against the tenant's own permit-type
 * configuration. No report or permit is stored: the caller receives a report
 * and a deterministic fingerprint, and the route records one audit event with
 * counts only. The same payload and `asOf` return the same report and
 * fingerprint by construction.
 */
export function evaluateCompletenessSnapshot(input: StandaloneEvaluationInput): {
  report: CompletenessReport;
  permitType: { code: string; name: string };
} {
  const permitType = loadPermitTypeByCode(input.municipalityId, input.permitTypeCode);
  const configuration = buildConfiguration(permitType);
  const report = evaluateCompleteness({
    configuration,
    snapshot: {
      permitTypeCode: permitType.code,
      asOf: input.asOf,
      answers: input.answers,
      documents: input.documents,
      facts: input.facts,
    },
  });
  return { report, permitType: { code: permitType.code, name: permitType.name } };
}
