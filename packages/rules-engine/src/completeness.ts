/**
 * Application completeness.
 *
 * This module answers one narrow question: given the municipality's recorded
 * configuration of required fields, documents, and consistency comparisons,
 * does this submission contain what a person needs to start a review?
 *
 * Deliberate constraints:
 *  - It never decides compliance. A complete application is not a compliant
 *    application, and the report says so.
 *  - An absent controlling answer makes a conditional requirement
 *    *undetermined*, not "not applicable". Silently dropping a requirement
 *    because a question was unanswered is how applicants get surprised later.
 *  - A document that exists but has not finished processing does not satisfy a
 *    requirement. "Uploaded" is not "available".
 *  - A superseded version does not satisfy a requirement.
 *  - Conflicting values are reported with both sources. The engine never picks
 *    one by confidence, order, or recency.
 *  - Requirements outside their effective window are recorded, not applied.
 *  - The result is a pure function of the configuration and the snapshot.
 *    Repeated input produces the same fingerprint and the same report.
 *
 * No model call, no clock, no I/O, no code evaluation.
 */

export type CompletenessRequirementKind = "field" | "document";

export interface CompletenessCitation {
  sectionNo: string;
  text: string;
  sourceUrl: string | null;
}

export interface RequirementSource {
  /** Where the requirement came from: configuration or an approved regulation. */
  kind: "permit_type_configuration" | "regulatory_requirement";
  /** Human-readable name, e.g. "SFR required documents". */
  label: string;
  /** Configuration or regulation version this requirement was read from. */
  version: string;
  citation?: CompletenessCitation;
}

/**
 * A condition on application answers.
 *
 * Structured on purpose: there is no expression string and no evaluator that
 * can execute arbitrary code.
 */
export type CompletenessCondition =
  | { op: "equals" | "not_equals"; field: string; value: string | number | boolean }
  | { op: "in" | "not_in"; field: string; values: (string | number)[] }
  | {
      op: "greater_than" | "greater_or_equal" | "less_than" | "less_or_equal";
      field: string;
      value: number;
    }
  | { op: "is_true" | "is_false" | "present" | "absent"; field: string }
  | { op: "all"; conditions: CompletenessCondition[] }
  | { op: "any"; conditions: CompletenessCondition[] }
  | { op: "not"; condition: CompletenessCondition };

export type CompletenessConditionState = "true" | "false" | "unknown";

export interface ApplicationFieldRequirement {
  key: string;
  label: string;
  /** A required answer must be present; an optional one is only checked if supplied. */
  required: boolean;
  unit?: string;
  /** When the condition is unmet the requirement does not apply at this submission. */
  requiredWhen?: CompletenessCondition;
  /** Configured values an answer must match when supplied. */
  acceptedValues?: string[];
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  source: RequirementSource;
  /** A person must confirm this even when the field is present. */
  requiresHumanVerification?: boolean;
}

export interface ApplicationDocumentRequirement {
  key: string;
  label: string;
  /** Any one of these categories satisfies the requirement. */
  categories: string[];
  /** Defaults to true: the current version must have finished processing. */
  requiresProcessed?: boolean;
  requiredWhen?: CompletenessCondition;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  source: RequirementSource;
  /** A person must confirm the content even when the document is present. */
  requiresHumanVerification?: boolean;
}

export type ConsistencyMode = "number" | "text";

export interface ConsistencyCheck {
  key: string;
  label: string;
  /** Field key on the application (application_answers.field_key). */
  answerField: string;
  /** Field key extracted from a submitted document. */
  documentFactKey: string;
  mode?: ConsistencyMode;
  unit?: string;
  /** Absolute tolerance for numeric comparisons. Defaults to 0. */
  tolerance?: number;
  source: RequirementSource;
}

export interface UnsupportedCheck {
  label: string;
  reason: string;
}

export interface CompletenessConfiguration {
  jurisdictionId: string;
  permitTypeCode: string;
  /** Version or fingerprint of the configuration these requirements came from. */
  configurationVersion: string;
  /** Where the requirement set itself came from, for the report header. */
  source: RequirementSource;
  fields: ApplicationFieldRequirement[];
  documents: ApplicationDocumentRequirement[];
  consistencyChecks?: ConsistencyCheck[];
  /** Checks this configuration knows it cannot perform, stated explicitly. */
  unsupportedChecks?: UnsupportedCheck[];
}

export interface ApplicationDocumentSnapshot {
  /** Optional caller identifier. The engine never uses it to decide anything. */
  id?: string;
  category: string;
  processingStatus: "queued" | "processing" | "ready" | "failed";
  version: number;
  /** True when the document row itself is deleted or replaced. */
  superseded: boolean;
}

export interface ExtractedFactSnapshot {
  key: string;
  value: string | number;
  unit?: string | null;
  documentId: string;
  page?: number | null;
}

export interface ApplicationSnapshot {
  permitTypeCode: string;
  /** ISO date or timestamp used for effective-window checks. */
  asOf: string;
  answers: Record<string, string | number | boolean | null>;
  documents: ApplicationDocumentSnapshot[];
  facts?: ExtractedFactSnapshot[];
}

export interface ConfigurationIssue {
  code:
    | "duplicate_field_requirement"
    | "duplicate_document_requirement"
    | "duplicate_consistency_check"
    | "invalid_condition"
    | "invalid_document_requirement"
    | "invalid_consistency_check"
    | "empty_configuration";
  message: string;
  requirementKey: string;
}

export type CompletenessItemStatus =
  | "missing"
  | "not_processed"
  | "superseded_only"
  | "invalid_value"
  | "undetermined"
  | "disagrees";

export interface CompletenessItem {
  requirementKey: string;
  kind: CompletenessRequirementKind | "consistency";
  label: string;
  status: CompletenessItemStatus;
  detail: string;
  source: RequirementSource;
  requiresHumanVerification: boolean;
}

export interface NotInForceRequirement {
  requirementKey: string;
  label: string;
  reason: string;
}

export type CompletenessOutcome = "complete" | "incomplete" | "needs_human_review" | "configuration_invalid";

export interface CompletenessReport {
  schemaVersion: "1.0";
  jurisdictionId: string;
  permitTypeCode: string;
  configurationVersion: string;
  configurationSource: RequirementSource;
  asOf: string;
  outcome: CompletenessOutcome;
  requirementsTotal: number;
  requirementsApplicable: number;
  requirementsSatisfied: number;
  requirementsNotApplicable: number;
  requirementsUndetermined: number;
  missingFields: CompletenessItem[];
  missingDocuments: CompletenessItem[];
  invalidValues: CompletenessItem[];
  undeterminedRequirements: CompletenessItem[];
  potentialInconsistencies: CompletenessItem[];
  consistencyNotEvaluated: string[];
  notInForce: NotInForceRequirement[];
  unsupportedChecks: UnsupportedCheck[];
  requiredHumanVerification: string[];
  sourceReferences: RequirementSource[];
  configurationIssues: ConfigurationIssue[];
  /** Deterministic non-cryptographic fingerprint of the inputs. */
  inputsFingerprint: string;
  deterministic: true;
  disclaimer: string;
}

const DISCLAIMER =
  "Completeness is not compliance and not a permit decision. This report checks only whether configured fields and documents are present, and whether configured values match. A person must review the content, applicability, and every regulatory requirement.";

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] === undefined) continue;
      out[key] = canonicalValue(record[key]);
    }
    return out;
  }
  return value;
}

/**
 * Stable serialisation: object keys sorted, arrays in order, undefined dropped.
 * Used only for the fingerprint, never for display or storage of content.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalValue(value));
}

function compareText(left: string, right: string): number {
  // Code-unit order is stable across hosts and ICU versions. localeCompare is
  // not, and a fingerprint must not depend on the machine that evaluates it.
  return left < right ? -1 : left > right ? 1 : 0;
}

function compareCanonical(left: unknown, right: unknown): number {
  return compareText(canonicalJson(left), canonicalJson(right));
}

/** FNV-1a 64-bit, written as 16 hex characters. Not a security hash. */
export function fingerprint(value: unknown): string {
  const text = canonicalJson(value);
  const prime = 1099511628211n;
  const mask = 18446744073709551615n;
  let hash = 14695981039346656037n;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = (hash * prime) & mask;
  }
  return `fnv1a64:${hash.toString(16).padStart(16, "0")}`;
}

function day(value: string): string {
  return value.slice(0, 10);
}

function inWindow(requirement: { effectiveFrom?: string | null; effectiveTo?: string | null }, asOf: string): boolean {
  const target = day(asOf);
  if (requirement.effectiveFrom && day(requirement.effectiveFrom) > target) return false;
  if (requirement.effectiveTo && day(requirement.effectiveTo) < target) return false;
  return true;
}

function isBlank(value: string | number | boolean | null | undefined): boolean {
  return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
}

function numeric(value: string | number | boolean | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function sameText(left: string | number | boolean, right: string | number | boolean): boolean {
  return String(left).trim().toLowerCase() === String(right).trim().toLowerCase();
}

/**
 * Equality that respects the declared type. A numeric condition matches a
 * numeric answer stored as "2.0"; a text condition stays textual. Comparing
 * everything as text would silently drop a numeric conditional requirement.
 */
function matchesValue(actual: string | number | boolean, expected: string | number | boolean): boolean {
  if (typeof actual === "number" || typeof expected === "number") {
    const left = numeric(actual);
    const right = numeric(expected);
    if (left !== null && right !== null) return Math.abs(left - right) < 1e-9;
  }
  return sameText(actual, expected);
}

/**
 * Compare units by meaning, not spelling. "sq ft", "sqft", and "SF" are the
 * same unit; "ft" and "m" are not and must never be silently converted.
 */
export function normalizeUnit(value: string | null | undefined): string | null {
  if (!value) return null;
  const unit = value.trim().toLowerCase().replace(/[.\s]/g, "");
  if (["sqft", "sf", "squarefeet", "squarefoot", "ft2", "ft²"].includes(unit)) return "sqft";
  if (["ft", "feet", "foot", "linearfeet", "lf"].includes(unit)) return "ft";
  if (["m", "meter", "meters", "metre", "metres"].includes(unit)) return "m";
  if (["sqm", "m2", "m²", "squaremeters", "squaremetres"].includes(unit)) return "sqm";
  if (["count", "stories", "story", "rooms", "people", "persons"].includes(unit)) return "count";
  return unit;
}

/**
 * Evaluate a condition against the answers.
 *
 * Three-valued logic is the point: a missing controlling answer returns
 * "unknown", which the caller must treat as unresolved rather than as false.
 */
export function evaluateCondition(
  condition: CompletenessCondition,
  answers: Record<string, string | number | boolean | null>,
): CompletenessConditionState {
  switch (condition.op) {
    case "all": {
      if (condition.conditions.length === 0) return "unknown";
      let unknown = false;
      for (const child of condition.conditions) {
        const state = evaluateCondition(child, answers);
        if (state === "false") return "false";
        if (state === "unknown") unknown = true;
      }
      return unknown ? "unknown" : "true";
    }
    case "any": {
      if (condition.conditions.length === 0) return "unknown";
      let unknown = false;
      for (const child of condition.conditions) {
        const state = evaluateCondition(child, answers);
        if (state === "true") return "true";
        if (state === "unknown") unknown = true;
      }
      return unknown ? "unknown" : "false";
    }
    case "not": {
      const state = evaluateCondition(condition.condition, answers);
      return state === "unknown" ? "unknown" : state === "true" ? "false" : "true";
    }
    case "present": {
      return isBlank(answers[condition.field]) ? "false" : "true";
    }
    case "absent": {
      return isBlank(answers[condition.field]) ? "true" : "false";
    }
    default:
      break;
  }

  const actual = answers[condition.field];
  if (isBlank(actual)) return "unknown";

  switch (condition.op) {
    case "is_true":
      return actual === true || String(actual).toLowerCase() === "true" ? "true" : "false";
    case "is_false":
      return actual === false || String(actual).toLowerCase() === "false" ? "true" : "false";
    case "equals":
      return matchesValue(actual as string | number | boolean, condition.value) ? "true" : "false";
    case "not_equals":
      return matchesValue(actual as string | number | boolean, condition.value) ? "false" : "true";
    case "in":
      return condition.values.some((entry) => matchesValue(actual as string | number | boolean, entry)) ? "true" : "false";
    case "not_in":
      return condition.values.some((entry) => matchesValue(actual as string | number | boolean, entry)) ? "false" : "true";
    case "greater_than":
    case "greater_or_equal":
    case "less_than":
    case "less_or_equal": {
      const left = numeric(actual);
      if (left === null) return "unknown";
      if (condition.op === "greater_than") return left > condition.value ? "true" : "false";
      if (condition.op === "greater_or_equal") return left >= condition.value ? "true" : "false";
      if (condition.op === "less_than") return left < condition.value ? "true" : "false";
      return left <= condition.value ? "true" : "false";
    }
    default:
      return "unknown";
  }
}

function conditionIsValid(condition: CompletenessCondition): boolean {
  switch (condition.op) {
    case "all":
    case "any":
      return condition.conditions.length > 0 && condition.conditions.every(conditionIsValid);
    case "not":
      return conditionIsValid(condition.condition);
    case "in":
    case "not_in":
      return condition.values.length > 0;
    default:
      return true;
  }
}

function sourceKey(source: RequirementSource): string {
  return `${source.kind}|${source.label}|${source.version}|${source.citation?.sectionNo ?? ""}`;
}

export interface EvaluateCompletenessInput {
  configuration: CompletenessConfiguration;
  snapshot: ApplicationSnapshot;
}

/**
 * Evaluate one submission against one configuration.
 *
 * Pure and synchronous: callers supply the configuration, answers, document
 * inventory, extracted facts, and the effective date.
 */
export function evaluateCompleteness(input: EvaluateCompletenessInput): CompletenessReport {
  const { configuration, snapshot } = input;
  const issues: ConfigurationIssue[] = [];
  const missingFields: CompletenessItem[] = [];
  const missingDocuments: CompletenessItem[] = [];
  const invalidValues: CompletenessItem[] = [];
  const undetermined: CompletenessItem[] = [];
  const inconsistencies: CompletenessItem[] = [];
  const consistencyNotEvaluated: string[] = [];
  const notInForce: NotInForceRequirement[] = [];
  const humanVerification: string[] = [];

  const sources = new Map<string, RequirementSource>();
  const addSource = (source: RequirementSource) => {
    sources.set(sourceKey(source), source);
  };
  addSource(configuration.source);

  // An empty configuration would return "complete" with nothing checked. That
  // is a configuration defect, not a pass.
  if (
    configuration.fields.length === 0 &&
    configuration.documents.length === 0 &&
    (configuration.consistencyChecks ?? []).length === 0
  ) {
    issues.push({
      code: "empty_configuration",
      message:
        "This permit type has no required fields or documents. A completeness result would be meaningless, so none is reported. An administrator must configure the checklist.",
      requirementKey: "configuration",
    });
  }

  const fieldKeys = new Set<string>();
  const documentKeys = new Set<string>();
  const consistencyKeys = new Set<string>();

  let applicable = 0;
  let satisfied = 0;
  let notApplicable = 0;
  let undeterminedCount = 0;

  for (const requirement of configuration.fields) {
    addSource(requirement.source);
    if (fieldKeys.has(requirement.key)) {
      issues.push({
        code: "duplicate_field_requirement",
        message: `Field requirement "${requirement.key}" appears more than once. One value must govern.`,
        requirementKey: requirement.key,
      });
      continue;
    }
    fieldKeys.add(requirement.key);

    if (requirement.requiredWhen && !conditionIsValid(requirement.requiredWhen)) {
      issues.push({
        code: "invalid_condition",
        message: `Field requirement "${requirement.key}" has an invalid condition and cannot be evaluated.`,
        requirementKey: requirement.key,
      });
      continue;
    }
    if (!inWindow(requirement, snapshot.asOf)) {
      notInForce.push({
        requirementKey: requirement.key,
        label: requirement.label,
        reason: `Not in force on ${day(snapshot.asOf)}.`,
      });
      notApplicable += 1;
      continue;
    }

    const condition = requirement.requiredWhen ? evaluateCondition(requirement.requiredWhen, snapshot.answers) : "true";
    if (condition === "false") {
      notApplicable += 1;
      continue;
    }
    if (condition === "unknown") {
      applicable += 1;
      undeterminedCount += 1;
      undetermined.push({
        requirementKey: requirement.key,
        kind: "field",
        label: requirement.label,
        status: "undetermined",
        detail: `Whether "${requirement.label}" is required depends on an answer that is not present. A person must establish applicability.`,
        source: requirement.source,
        requiresHumanVerification: true,
      });
      humanVerification.push(`Establish whether "${requirement.label}" applies before relying on this check.`);
      continue;
    }

    applicable += 1;
    const value = snapshot.answers[requirement.key];
    // A conditional requirement is required while its condition is true, even
    // when the static `required` flag is false.
    if ((requirement.required || requirement.requiredWhen) && isBlank(value)) {
      missingFields.push({
        requirementKey: requirement.key,
        kind: "field",
        label: requirement.label,
        status: "missing",
        detail: `Required answer "${requirement.label}" is not present.`,
        source: requirement.source,
        requiresHumanVerification: true,
      });
      humanVerification.push(`A person must obtain or confirm "${requirement.label}".`);
      continue;
    }
    if (isBlank(value)) {
      // Optional field not supplied: nothing to validate.
      satisfied += 1;
      continue;
    }
    if (requirement.acceptedValues && requirement.acceptedValues.length > 0) {
      const accepted = requirement.acceptedValues.some((entry) => sameText(value as string | number | boolean, entry));
      if (!accepted) {
        invalidValues.push({
          requirementKey: requirement.key,
          kind: "field",
          label: requirement.label,
          status: "invalid_value",
          detail: `Answer "${String(value)}" is not one of the configured values: ${requirement.acceptedValues.join(", ")}.`,
          source: requirement.source,
          requiresHumanVerification: true,
        });
        humanVerification.push(`Confirm the answer recorded for "${requirement.label}".`);
        continue;
      }
    }
    satisfied += 1;
    if (requirement.requiresHumanVerification) {
      humanVerification.push(`A person must verify "${requirement.label}".`);
    }
  }

  for (const requirement of configuration.documents) {
    addSource(requirement.source);
    if (documentKeys.has(requirement.key)) {
      issues.push({
        code: "duplicate_document_requirement",
        message: `Document requirement "${requirement.key}" appears more than once. One value must govern.`,
        requirementKey: requirement.key,
      });
      continue;
    }
    documentKeys.add(requirement.key);

    if (requirement.categories.length === 0) {
      issues.push({
        code: "invalid_document_requirement",
        message: `Document requirement "${requirement.key}" accepts no document category.`,
        requirementKey: requirement.key,
      });
      continue;
    }
    if (requirement.requiredWhen && !conditionIsValid(requirement.requiredWhen)) {
      issues.push({
        code: "invalid_condition",
        message: `Document requirement "${requirement.key}" has an invalid condition and cannot be evaluated.`,
        requirementKey: requirement.key,
      });
      continue;
    }
    if (!inWindow(requirement, snapshot.asOf)) {
      notInForce.push({
        requirementKey: requirement.key,
        label: requirement.label,
        reason: `Not in force on ${day(snapshot.asOf)}.`,
      });
      notApplicable += 1;
      continue;
    }

    const condition = requirement.requiredWhen ? evaluateCondition(requirement.requiredWhen, snapshot.answers) : "true";
    if (condition === "false") {
      notApplicable += 1;
      continue;
    }
    if (condition === "unknown") {
      applicable += 1;
      undeterminedCount += 1;
      undetermined.push({
        requirementKey: requirement.key,
        kind: "document",
        label: requirement.label,
        status: "undetermined",
        detail: `Whether "${requirement.label}" is required depends on an answer that is not present. A person must establish applicability.`,
        source: requirement.source,
        requiresHumanVerification: true,
      });
      humanVerification.push(`Establish whether "${requirement.label}" is required before relying on this check.`);
      continue;
    }

    applicable += 1;
    const requiresProcessed = requirement.requiresProcessed !== false;
    const current = snapshot.documents.filter(
      (document) => !document.superseded && requirement.categories.includes(document.category),
    );
    if (current.length === 0) {
      const supersededOnly = snapshot.documents.some(
        (document) => document.superseded && requirement.categories.includes(document.category),
      );
      missingDocuments.push({
        requirementKey: requirement.key,
        kind: "document",
        label: requirement.label,
        status: supersededOnly ? "superseded_only" : "missing",
        detail: supersededOnly
          ? `Only a superseded version is on file. A current version is required.`
          : `No current document supplies ${requirement.categories.map((category) => category.replace(/_/g, " ")).join(" or ")}.`,
        source: requirement.source,
        requiresHumanVerification: true,
      });
      humanVerification.push(`A person must obtain "${requirement.label}".`);
      continue;
    }
    const ready = current.filter((document) => !requiresProcessed || document.processingStatus === "ready");
    if (ready.length === 0) {
      undeterminedCount += 1;
      undetermined.push({
        requirementKey: requirement.key,
        kind: "document",
        label: requirement.label,
        status: "not_processed",
        detail: `A document is on file, but no current version has finished processing. Content was not available to this check.`,
        source: requirement.source,
        requiresHumanVerification: true,
      });
      humanVerification.push(`Wait for processing or inspect "${requirement.label}" manually.`);
      continue;
    }
    satisfied += 1;
    if (requirement.requiresHumanVerification) {
      humanVerification.push(`A person must verify the content of "${requirement.label}".`);
    }
  }

  // Group facts by key. A duplicate key is not resolved by row order: if the
  // values differ, that is a recorded disagreement, because choosing the first
  // row would make the result depend on database order.
  const factsByKey = new Map<string, ExtractedFactSnapshot[]>();
  for (const fact of snapshot.facts ?? []) {
    const existing = factsByKey.get(fact.key) ?? [];
    existing.push(fact);
    factsByKey.set(fact.key, existing);
  }

  for (const check of configuration.consistencyChecks ?? []) {
    addSource(check.source);
    if (consistencyKeys.has(check.key)) {
      issues.push({
        code: "duplicate_consistency_check",
        message: `Consistency check "${check.key}" appears more than once.`,
        requirementKey: check.key,
      });
      continue;
    }
    consistencyKeys.add(check.key);
    if (check.answerField.trim() === "" || check.documentFactKey.trim() === "" || check.label.trim() === "") {
      issues.push({
        code: "invalid_consistency_check",
        message: `Consistency check "${check.key}" must name an application field, a document field, and a label.`,
        requirementKey: check.key,
      });
      continue;
    }

    const answer = snapshot.answers[check.answerField];
    const candidates = factsByKey.get(check.documentFactKey) ?? [];
    if (isBlank(answer) || candidates.length === 0) {
      consistencyNotEvaluated.push(
        candidates.length === 0
          ? `"${check.label}" was not compared: no extracted value is on file for ${check.documentFactKey}.`
          : `"${check.label}" was not compared: the application answer "${check.answerField}" is absent.`,
      );
      continue;
    }
    const fact = candidates[0];
    if (candidates.length > 1) {
      const signatures = new Set(
        candidates.map((candidate) => `${String(candidate.value).trim().toLowerCase()}|${normalizeUnit(candidate.unit) ?? ""}`),
      );
      if (signatures.size > 1) {
        const listing = candidates
          .map((candidate) => `${String(candidate.value)}${candidate.unit ? ` ${candidate.unit}` : ""}`)
          .join("; ");
        inconsistencies.push({
          requirementKey: check.key,
          kind: "consistency",
          label: check.label,
          status: "disagrees",
          detail: `The document set contains ${candidates.length} different values for "${check.label}": ${listing}. They were not resolved by order. A person must confirm which value governs.`,
          source: check.source,
          requiresHumanVerification: true,
        });
        humanVerification.push(`Resolve the duplicate values recorded for "${check.label}".`);
        continue;
      }
    }

    const declaredUnit = normalizeUnit(check.unit);
    const extractedUnit = normalizeUnit(fact.unit);
    if (declaredUnit && extractedUnit && declaredUnit !== extractedUnit) {
      consistencyNotEvaluated.push(
        `"${check.label}" was not compared: the application uses ${check.unit} and the document uses ${fact.unit}. A person must convert or confirm the unit.`,
      );
      humanVerification.push(`Confirm the unit used for "${check.label}".`);
      continue;
    }

    const mode = check.mode ?? "number";
    let agrees: boolean | null = null;
    let detail = "";
    if (mode === "number") {
      const declared = numeric(answer);
      const extracted = numeric(fact.value);
      if (declared === null || extracted === null) {
        consistencyNotEvaluated.push(
          `"${check.label}" was not compared: at least one value is not numeric as configured.`,
        );
        continue;
      }
      const tolerance = Math.abs(check.tolerance ?? 0);
      agrees = Math.abs(declared - extracted) <= tolerance;
      detail = `The application states ${declared}${check.unit ? ` ${check.unit}` : ""}; the document states ${extracted}${fact.unit ? ` ${fact.unit}` : ""}.`;
    } else {
      agrees = sameText(answer as string | number | boolean, fact.value);
      detail = `The application states "${String(answer)}"; the document states "${String(fact.value)}".`;
    }

    if (agrees === false) {
      inconsistencies.push({
        requirementKey: check.key,
        kind: "consistency",
        label: check.label,
        status: "disagrees",
        detail: `${detail} Both values were preserved. A person must confirm which value governs.`,
        source: check.source,
        requiresHumanVerification: true,
      });
      humanVerification.push(`Resolve the difference recorded for "${check.label}".`);
    }
  }

  const configurationInvalid = issues.length > 0;
  const incomplete = missingFields.length > 0 || missingDocuments.length > 0 || invalidValues.length > 0;
  const needsReview =
    undetermined.length > 0 || inconsistencies.length > 0 || consistencyNotEvaluated.length > 0;

  const outcome: CompletenessOutcome = configurationInvalid
    ? "configuration_invalid"
    : incomplete
      ? "incomplete"
      : needsReview
        ? "needs_human_review"
        : "complete";

  const requiredHumanVerification = [
    ...new Set([
      ...humanVerification,
      // Presence is not validity. This statement is always present so a clean
      // report cannot be mistaken for an automated approval.
      "A person must confirm that each supplied document is the correct document, is current, and supports the application.",
    ]),
  ];

  // Requirement order is not semantic: two configurations that differ only in
  // the order of their requirements must produce the same fingerprint. The
  // canonical serialiser sorts object keys, so only these arrays need sorting.
  const byKey = <T extends { key: string }>(left: T, right: T) => compareText(left.key, right.key);
  const normalizedConfiguration = {
    ...configuration,
    fields: [...configuration.fields].sort(byKey),
    documents: [...configuration.documents].sort(byKey),
    consistencyChecks: [...(configuration.consistencyChecks ?? [])].sort(byKey),
    unsupportedChecks: [...(configuration.unsupportedChecks ?? [])].sort((left, right) =>
      compareText(left.label, right.label),
    ),
  };

  // Document and fact order is not semantic either. Sorting before hashing
  // keeps a stored report current when only the database row order changes.
  const normalizedDocuments = snapshot.documents
    .map((document) => ({
      category: document.category,
      processingStatus: document.processingStatus,
      version: document.version,
      superseded: document.superseded,
    }))
    .sort(compareCanonical);
  const normalizedFacts = (snapshot.facts ?? [])
    .map((fact) => ({
      key: fact.key,
      value: fact.value,
      unit: fact.unit ?? null,
    }))
    .sort(compareCanonical);

  const inputsFingerprint = fingerprint({
    configuration: normalizedConfiguration,
    permitTypeCode: snapshot.permitTypeCode,
    asOf: day(snapshot.asOf),
    answers: snapshot.answers,
    documents: normalizedDocuments,
    facts: normalizedFacts,
  });

  return {
    schemaVersion: "1.0",
    jurisdictionId: configuration.jurisdictionId,
    permitTypeCode: configuration.permitTypeCode,
    configurationVersion: configuration.configurationVersion,
    configurationSource: configuration.source,
    asOf: snapshot.asOf,
    outcome,
    requirementsTotal: configuration.fields.length + configuration.documents.length,
    requirementsApplicable: applicable,
    requirementsSatisfied: satisfied,
    requirementsNotApplicable: notApplicable,
    requirementsUndetermined: undeterminedCount,
    missingFields,
    missingDocuments,
    invalidValues,
    undeterminedRequirements: undetermined,
    potentialInconsistencies: inconsistencies,
    consistencyNotEvaluated,
    notInForce,
    unsupportedChecks: configuration.unsupportedChecks ?? [],
    requiredHumanVerification,
    sourceReferences: [...sources.values()],
    configurationIssues: issues,
    inputsFingerprint,
    deterministic: true,
    disclaimer: DISCLAIMER,
  };
}
