/**
 * Proof-carrying assessments.
 *
 * A finding alone says "this may be wrong". An assessment record carries the
 * inputs that produced it: the frozen rule, the typed facts and their
 * provenance, the applicability result, the executed evaluation, the citation
 * snapshot, the evidence pointer, the unresolved dependencies, and the reviewer
 * disposition slot. `verifyAssessment` recomputes the rule from the record
 * without trusting the stored conclusion.
 *
 * This is not a mathematical proof and it does not establish regulatory
 * compliance. It is a deterministic, independently checkable record of one
 * individual assessment. A human still makes every legal decision.
 */

import type { AssessmentOutcome, Severity } from "@civiclayer/contracts";
import { canonicalJson } from "./completeness";
import { sha256Hex } from "./hash";
import type { ApplicabilityAssessment } from "./applicability";
import { assessCitationWindow } from "./temporal";
import type { ComplianceRule, Fact, FactMap, RuleEvaluation, RuleLogic } from "./types";
import { evaluateRuleWithIntervals } from "./intervals";

export const ASSESSMENT_VERSION = "2026-12-10.pca-v1";

export type AssessmentEvidenceStatus = "located" | "cited_only" | "declared" | "system_derived";

export interface AssessmentFactRecord {
  key: string;
  label: string;
  value: string | number | boolean | null;
  unit: string | null;
  source: Fact["source"];
  evidenceStatus: AssessmentEvidenceStatus;
  documentId: string | null;
  documentVersionId: string | null;
  pageNo: number | null;
  excerpt: string | null;
  bbox: { x: number; y: number; width: number; height: number } | null;
  /** The range the documents recorded for a measurement, when it was a range. */
  bounds: { low: number; high: number } | null;
  /** Evidence pointers, one per contributing reading. */
  evidence: string[];
}

export interface AssessmentCitationRecord {
  regulationId: string | null;
  sectionId: string;
  codeRef: string;
  sectionNo: string;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  /** SHA-256 of the section text that was used, so a later text edit is visible. */
  sectionTextHash: string;
}

export interface AssessmentDependency {
  kind: "rule_version" | "regulation_version" | "document_version" | "fact";
  key: string;
  label: string;
  resolved: boolean;
  detail: string;
}

export interface AssessmentEvaluationRecord {
  outcome: AssessmentOutcome;
  checked: boolean;
  message: string;
  skippedReason: string | null;
  conditions: RuleEvaluation["conditions"];
}

export type AssessmentDisposition = "pending" | "recorded_by_reviewer";

export interface AssessmentContent {
  assessmentVersion: string;
  permitId: string;
  municipalityId: string;
  submittedAt: string;
  project: { classification: string; jurisdiction: string };
  rule: {
    key: string;
    name: string;
    version: number;
    category: ComplianceRule["category"];
    severity: Severity;
    logic: RuleLogic;
  };
  citation: AssessmentCitationRecord;
  applicability: ApplicabilityAssessment | null;
  facts: AssessmentFactRecord[];
  evaluation: AssessmentEvaluationRecord;
  exceptions: { considered: string[]; applied: string[] };
  dependencies: AssessmentDependency[];
  humanDisposition: AssessmentDisposition;
  limitations: string[];
}

export interface SealedAssessment {
  content: AssessmentContent;
  hash: string;
}

export interface AssessmentFailure {
  code: string;
  message: string;
}

export interface AssessmentVerification {
  valid: boolean;
  failures: AssessmentFailure[];
  limitations: string[];
  reexecuted: { outcome: AssessmentOutcome; checked: boolean; message: string } | null;
  factsChecked: number;
}

export interface AssessmentInput {
  permitId: string;
  municipalityId: string;
  submittedAt: string;
  project: { classification: string; jurisdiction: string };
  rule: ComplianceRule;
  citation: Omit<AssessmentCitationRecord, "sectionTextHash"> & { sectionText: string };
  applicability: ApplicabilityAssessment | null;
  facts: FactMap;
  evaluation: RuleEvaluation;
  exceptions?: { considered?: string[]; applied?: string[] };
  humanDisposition?: AssessmentDisposition;
  limitations?: string[];
}

// A sealed assessment is created before any reviewer acts. Allowing it to claim
// a human disposition would let a machine record a decision it cannot support.
const VALID_DISPOSITIONS: AssessmentDisposition[] = ["pending"];
const VALID_OUTCOMES: AssessmentOutcome[] = [
  "satisfied",
  "potential_noncompliance",
  "missing_information",
  "not_applicable",
  "unable_to_determine",
];

function isPresent(value: Fact["value"]): boolean {
  return value !== null && value !== undefined && value !== "";
}

function evidenceStatusOf(fact: Fact | undefined): AssessmentEvidenceStatus {
  if (!fact) return "declared";
  if (fact.documentVersionId && fact.pageNo !== null && fact.pageNo !== undefined) return "located";
  if (fact.documentId || fact.documentVersionId) return "cited_only";
  if (fact.source === "system") return "system_derived";
  return "declared";
}

/** Every fact a rule could read, so the record is complete even for absent facts. */
export function assessmentFactKeys(logic: RuleLogic, evaluation: RuleEvaluation): string[] {
  const keys = new Set<string>();
  for (const condition of logic.appliesWhen ?? []) keys.add(condition.fact);
  for (const key of logic.requires ?? []) keys.add(key);
  for (const condition of logic.all ?? []) keys.add(condition.fact);
  for (const condition of logic.any ?? []) keys.add(condition.fact);
  for (const condition of evaluation.conditions) keys.add(condition.fact);
  for (const condition of evaluation.applicability?.conditions ?? []) keys.add(condition.fact);
  return [...keys].sort();
}

function recordFact(key: string, fact: Fact | undefined): AssessmentFactRecord {
  const located = evidenceStatusOf(fact) === "located";
  const raw = fact?.value;
  const value = typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean" ? raw : null;
  const bounds =
    fact?.bounds &&
    Number.isFinite(fact.bounds.low) &&
    Number.isFinite(fact.bounds.high) &&
    fact.bounds.low <= fact.bounds.high
      ? { low: fact.bounds.low, high: fact.bounds.high }
      : null;
  return {
    key,
    label: fact?.label ?? key.replace(/[._]/g, " "),
    value,
    unit: fact?.unit ?? null,
    source: fact?.source ?? "system",
    evidenceStatus: evidenceStatusOf(fact),
    documentId: fact?.documentId ?? null,
    documentVersionId: fact?.documentVersionId ?? null,
    pageNo: located ? (fact?.pageNo ?? null) : null,
    excerpt: fact?.evidenceExcerpt ?? null,
    bbox: fact?.bbox ?? null,
    bounds,
    evidence: bounds && located ? (fact?.evidence ?? []) : [],
  };
}

function toFactMap(facts: AssessmentFactRecord[]): FactMap {
  const map: FactMap = {};
  for (const fact of facts) {
    map[fact.key] = {
      key: fact.key,
      label: fact.label,
      value: fact.value,
      unit: fact.unit ?? undefined,
      source: fact.source,
      confidence:
        fact.bounds && fact.evidenceStatus === "located"
          ? "verified"
          : fact.evidenceStatus === "located"
            ? "extracted"
            : fact.evidenceStatus === "system_derived"
              ? "verified"
              : "declared",
      documentId: fact.documentId ?? undefined,
      documentVersionId: fact.documentVersionId ?? undefined,
      pageNo: fact.pageNo ?? undefined,
      evidenceExcerpt: fact.excerpt ?? undefined,
      bbox: fact.bbox,
      bounds: fact.bounds ?? undefined,
      evidence: fact.evidence.length > 0 ? fact.evidence : undefined,
    };
  }
  return map;
}

function citationInForce(citation: AssessmentCitationRecord, submittedAt: string): boolean {
  return assessCitationWindow(citation, submittedAt).problem === null;
}

function buildDependencies(
  rule: ComplianceRule,
  citation: AssessmentCitationRecord,
  facts: AssessmentFactRecord[],
  evaluation: RuleEvaluation,
  submittedAt: string,
): AssessmentDependency[] {
  const dependencies: AssessmentDependency[] = [
    {
      kind: "rule_version",
      key: `${rule.key}@${rule.version}`,
      label: `${rule.name} (rule version ${rule.version})`,
      resolved: Number.isInteger(rule.version) && rule.version > 0,
      detail: "Rule definition frozen into the assessment record.",
    },
    {
      kind: "regulation_version",
      key: citation.sectionId,
      label: `${citation.codeRef} ${citation.sectionNo}`,
      resolved: citationInForce(citation, submittedAt),
      detail: citation.status === "approved" ? "Approved citation snapshot." : `Citation status is ${citation.status}.`,
    },
  ];
  const requires = rule.logic.requires ?? [];
  for (const key of requires) {
    const fact = facts.find((entry) => entry.key === key);
    if (fact && fact.value !== null) continue;
    dependencies.push({
      kind: "fact",
      key,
      label: fact?.label ?? key.replace(/[._]/g, " "),
      resolved: false,
      detail: evaluation.skippedReason?.includes(key)
        ? `Not supplied: the check abstained because this fact is missing.`
        : "Not supplied by the submission.",
    });
  }
  for (const fact of facts) {
    if (fact.evidenceStatus !== "located" && fact.evidenceStatus !== "cited_only") continue;
    const resolved = Boolean(fact.documentVersionId && fact.pageNo !== null);
    dependencies.push({
      kind: "document_version",
      key: fact.documentVersionId ?? fact.documentId ?? fact.key,
      label: fact.label,
      resolved,
      detail: resolved
        ? `Evidence located on page ${fact.pageNo ?? "?"}.`
        : "A document is referenced without a usable version and page.",
    });
  }
  return dependencies;
}

/** Build and seal an assessment record. Validation runs before the caller stores it. */
export function buildAssessment(input: AssessmentInput): SealedAssessment {
  const facts = assessmentFactKeys(input.rule.logic, input.evaluation).map((key) => recordFact(key, input.facts[key]));
  const citation: AssessmentCitationRecord = {
    regulationId: input.citation.regulationId,
    sectionId: input.citation.sectionId,
    codeRef: input.citation.codeRef,
    sectionNo: input.citation.sectionNo,
    status: input.citation.status,
    effectiveFrom: input.citation.effectiveFrom,
    effectiveTo: input.citation.effectiveTo,
    sectionTextHash: sha256Hex(input.citation.sectionText.trim()),
  };
  const content: AssessmentContent = {
    assessmentVersion: ASSESSMENT_VERSION,
    permitId: input.permitId,
    municipalityId: input.municipalityId,
    submittedAt: input.submittedAt,
    project: input.project,
    rule: {
      key: input.rule.key,
      name: input.rule.name,
      version: input.rule.version,
      category: input.rule.category,
      severity: input.rule.severity,
      logic: input.rule.logic,
    },
    citation,
    applicability: input.applicability,
    facts,
    evaluation: {
      outcome: input.evaluation.outcome,
      checked: input.evaluation.checked,
      message: input.evaluation.message,
      skippedReason: input.evaluation.skippedReason ?? null,
      conditions: input.evaluation.conditions,
    },
    exceptions: {
      considered: input.exceptions?.considered ?? [],
      applied: input.exceptions?.applied ?? [],
    },
    dependencies: buildDependencies(input.rule, citation, facts, input.evaluation, input.submittedAt),
    humanDisposition: input.humanDisposition ?? "pending",
    limitations: [...new Set(input.limitations ?? [])],
  };
  return { content, hash: assessmentHash(content) };
}

export function assessmentHash(content: AssessmentContent): string {
  return sha256Hex(canonicalJson(content));
}

function sameConditions(left: RuleEvaluation["conditions"], right: RuleEvaluation["conditions"]): boolean {
  return canonicalJson(left) === canonicalJson(right);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

/**
 * A stored record is untrusted input to the reader. A malformed row must render
 * as a failed record, never throw and take down the review page.
 */
function looksLikeAssessment(value: unknown): value is AssessmentContent {
  if (!isObject(value)) return false;
  const rule = value.rule;
  const citation = value.citation;
  const evaluation = value.evaluation;
  const applicability = value.applicability;
  return (
    typeof value.assessmentVersion === "string" &&
    typeof value.permitId === "string" &&
    typeof value.municipalityId === "string" &&
    typeof value.submittedAt === "string" &&
    typeof value.humanDisposition === "string" &&
    isObject(rule) &&
    typeof rule.key === "string" &&
    typeof rule.name === "string" &&
    typeof rule.version === "number" &&
    isObject(rule.logic) &&
    isObject(citation) &&
    typeof citation.sectionId === "string" &&
    typeof citation.codeRef === "string" &&
    typeof citation.sectionNo === "string" &&
    isStringOrNull(citation.status) &&
    isStringOrNull(citation.effectiveFrom) &&
    isStringOrNull(citation.effectiveTo) &&
    typeof citation.sectionTextHash === "string" &&
    (applicability === null ||
      (isObject(applicability) &&
        typeof applicability.decision === "string" &&
        Array.isArray(applicability.conditions) &&
        Array.isArray(applicability.missingFacts))) &&
    Array.isArray(value.facts) &&
    value.facts.every((fact) => isObject(fact) && typeof fact.key === "string" && typeof fact.label === "string") &&
    Array.isArray(value.dependencies) &&
    value.dependencies.every((dependency) => isObject(dependency) && typeof dependency.kind === "string") &&
    Array.isArray(value.limitations) &&
    value.limitations.every((limitation) => typeof limitation === "string") &&
    isObject(evaluation) &&
    typeof evaluation.outcome === "string" &&
    typeof evaluation.checked === "boolean" &&
    typeof evaluation.message === "string" &&
    Array.isArray(evaluation.conditions) &&
    evaluation.conditions.every(
      (condition) => isObject(condition) && typeof condition.fact === "string" && typeof condition.met === "boolean",
    )
  );
}

function malformedVerification(message: string): AssessmentVerification {
  return {
    valid: false,
    failures: [{ code: "record_malformed", message }],
    limitations: [],
    reexecuted: null,
    factsChecked: 0,
  };
}

export function verifyAssessment(content: AssessmentContent): AssessmentVerification {
  if (!looksLikeAssessment(content)) {
    return malformedVerification("The stored assessment record is incomplete or has the wrong shape.");
  }
  const failures: AssessmentFailure[] = [];
  const limitations: string[] = [...content.limitations];
  const addFailure = (code: string, message: string): void => {
    failures.push({ code, message });
  };

  if (content.assessmentVersion !== ASSESSMENT_VERSION) {
    addFailure(
      "version_unsupported",
      `Assessment version ${content.assessmentVersion} is not supported (expected ${ASSESSMENT_VERSION}).`,
    );
  }
  if (!VALID_OUTCOMES.includes(content.evaluation.outcome)) {
    addFailure("outcome_invalid", `Recorded outcome ${String(content.evaluation.outcome)} is not a known outcome.`);
  }
  if (!VALID_DISPOSITIONS.includes(content.humanDisposition)) {
    addFailure(
      "disposition_invalid",
      `A sealed assessment must record disposition "pending", not "${String(content.humanDisposition)}". The finding holds any human decision.`,
    );
  }
  if (!Number.isInteger(content.rule.version) || content.rule.version <= 0) {
    addFailure("rule_version_invalid", "The recorded rule version is not a positive integer.");
  }
  if (!content.rule.logic.passMessage || !content.rule.logic.failMessage) {
    addFailure("rule_logic_invalid", "The recorded rule logic has no pass/fail messages and cannot be re-executed.");
  }

  const citation = content.citation;
  const citationComplete = Boolean(citation.sectionId && citation.codeRef && citation.sectionNo && citation.sectionTextHash);
  if (!citationComplete) {
    addFailure("citation_incomplete", "The citation snapshot is missing a section, code reference, or text hash.");
  }
  const window = assessCitationWindow(citation, content.submittedAt);
  if (window.problem === "not_approved") {
    addFailure("citation_not_approved", window.reason ?? `Regulation ${citation.codeRef} is not approved.`);
  } else if (window.problem === "not_yet_effective" || window.problem === "superseded") {
    addFailure("citation_not_in_force", window.reason ?? "The regulation was not in force on the submission date.");
  } else if (window.problem === "invalid_date") {
    addFailure("citation_date_invalid", window.reason ?? "The submission or effective date is not a valid ISO date.");
  }
  if (!citation.effectiveFrom) {
    limitations.push("The citation has no recorded effective date, so the in-force check could not confirm a start date.");
  }

  const applicability = content.applicability;
  if (applicability) {
    if (applicability.decision === "not_applicable" && content.evaluation.outcome !== "not_applicable") {
      addFailure(
        "applicability_contradiction",
        "Applicability is recorded as not applicable, but the evaluation still produced a compliance outcome.",
      );
    }
    if (
      (applicability.decision === "requires_human_interpretation" ||
        applicability.decision === "potentially_applicable" ||
        applicability.decision === "insufficient_information") &&
      content.evaluation.outcome !== "unable_to_determine"
    ) {
      addFailure(
        "applicability_contradiction",
        `Applicability is "${applicability.decision}", but the evaluation records a definitive outcome.`,
      );
    }
    if (applicability.decision === "applicable" && content.evaluation.outcome === "not_applicable") {
      addFailure("applicability_contradiction", "Applicability is recorded as applicable, but the outcome is not applicable.");
    }
  }

  const facts = toFactMap(content.facts);
  if (content.evaluation.checked) {
    for (const key of content.rule.logic.requires ?? []) {
      const fact = facts[key];
      if (!fact || !isPresent(fact.value)) {
        addFailure("missing_required_fact", `The check is recorded as performed, but required fact "${key}" is absent.`);
      }
    }
  }

  let reexecuted: AssessmentVerification["reexecuted"] = null;
  try {
    const rule: ComplianceRule = {
      key: content.rule.key,
      name: content.rule.name,
      description: "",
      category: content.rule.category,
      severity: content.rule.severity,
      requirementKey: content.rule.key,
      logic: content.rule.logic,
      version: content.rule.version,
    };
    const evaluation = evaluateRuleWithIntervals(rule, facts);
    reexecuted = { outcome: evaluation.outcome, checked: evaluation.checked, message: evaluation.message };
    if (
      evaluation.outcome !== content.evaluation.outcome ||
      evaluation.checked !== content.evaluation.checked ||
      evaluation.message !== content.evaluation.message ||
      !sameConditions(evaluation.conditions, content.evaluation.conditions)
    ) {
      addFailure(
        "rule_reexecution_mismatch",
        `Re-executing the frozen rule produced ${evaluation.outcome} (checked: ${String(evaluation.checked)}), not the recorded ${content.evaluation.outcome} (checked: ${String(content.evaluation.checked)}).`,
      );
    }
    if (canonicalJson(evaluation.applicability ?? null) !== canonicalJson(content.applicability)) {
      addFailure(
        "applicability_not_reproducible",
        "The recorded applicability conditions do not match the conditions re-derived from the frozen rule and facts.",
      );
    }
    const derivedDependencies = buildDependencies(rule, content.citation, content.facts, evaluation, content.submittedAt);
    if (canonicalJson(derivedDependencies) !== canonicalJson(content.dependencies)) {
      addFailure(
        "dependencies_not_reproducible",
        "The recorded dependencies do not match the dependencies re-derived from the rule, facts, citation, and submission date.",
      );
    }
  } catch (error) {
    addFailure("rule_reexecution_failed", `The frozen rule could not be re-executed: ${(error as Error).message}`);
  }

  const isActionable =
    content.evaluation.outcome === "potential_noncompliance" || content.evaluation.outcome === "missing_information";
  if (isActionable) {
    const decidingKeys = new Set(
      content.evaluation.conditions.filter((condition) => !condition.met).map((condition) => condition.fact),
    );
    if (decidingKeys.size === 0) {
      for (const condition of content.evaluation.conditions) decidingKeys.add(condition.fact);
    }
    for (const fact of content.facts) {
      if (!decidingKeys.has(fact.key)) continue;
      if (fact.source !== "document") continue;
      if (fact.evidenceStatus !== "located") {
        addFailure(
          "evidence_not_located",
          `The check rests on document fact "${fact.label}", but no document region is recorded for it.`,
        );
      }
    }
    for (const fact of content.facts) {
      if (fact.evidenceStatus !== "located") continue;
      if (!fact.documentVersionId || fact.pageNo === null) {
        addFailure(
          "evidence_pointer_incomplete",
          `Fact "${fact.label}" claims a located region without both a document version and a page.`,
        );
      }
      if (fact.bbox) {
        const { x, y, width, height } = fact.bbox;
        const values = [x, y, width, height];
        if (
          values.some((value) => !Number.isFinite(value)) ||
          width <= 0 ||
          height <= 0 ||
          x < 0 ||
          y < 0 ||
          x + width > 1.001 ||
          y + height > 1.001
        ) {
          limitations.push(`The highlight box for "${fact.label}" is outside the page and was not trusted.`);
        }
      }
    }
  }

  for (const dependency of content.dependencies) {
    if (dependency.resolved) continue;
    limitations.push(`Unresolved dependency (${dependency.kind}): ${dependency.label}. ${dependency.detail}`);
  }

  return {
    valid: failures.length === 0,
    failures,
    limitations: [...new Set(limitations)],
    reexecuted,
    factsChecked: content.facts.length,
  };
}

/** Verify a sealed record, including its integrity hash. */
export function verifySealedAssessment(sealed: SealedAssessment): AssessmentVerification {
  const verification = verifyAssessment(sealed.content);
  if (assessmentHash(sealed.content) !== sealed.hash) {
    return {
      ...verification,
      valid: false,
      failures: [
        {
          code: "hash_mismatch",
          message: "The stored content does not match its integrity hash. The record was changed after sealing.",
        },
        ...verification.failures,
      ],
    };
  }
  return verification;
}

/** One-line label for a list view. Never describes integrity as legal compliance. */
export function summariseAssessment(sealed: SealedAssessment): string {
  const verification = verifySealedAssessment(sealed);
  const outcome = sealed.content.evaluation.outcome.replace(/_/g, " ");
  return verification.valid
    ? `${sealed.content.rule.name}: ${outcome} (record verified)`
    : `${sealed.content.rule.name}: ${outcome} (record failed verification)`;
}
