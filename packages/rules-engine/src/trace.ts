import type { AssessmentOutcome } from "@civiclayer/contracts";
import type { ApplicabilityAssessment } from "./applicability";
import type { ComplianceRule, Fact, FactValue, RuleEvaluation } from "./types";

/**
 * Regulatory reasoning trace.
 *
 * A reviewer must be able to see how a finding was reached without being shown
 * hidden model reasoning. This module turns the facts, rule, and applicability
 * result that were actually used into an inspectable, exportable record. It is
 * a description of deterministic inputs and outputs, not a reconstruction of a
 * model's internal monologue.
 *
 * The trace never asserts a legal conclusion. Its final disposition is
 * "awaiting_human_review" unless a caller supplies a reviewer's own decision.
 */

export const TRACE_VERSION = "2026-12-08.trace-v1";

export type TraceEvidenceStatus = "located" | "cited_only" | "declared" | "system_derived";

export interface TraceFact {
  key: string;
  label: string;
  value: string;
  unit: string | null;
  source: Fact["source"];
  evidenceStatus: TraceEvidenceStatus;
  documentId: string | null;
  pageNo: number | null;
  excerpt: string | null;
}

export interface TraceThreshold {
  fact: string;
  label: string;
  operator: string;
  expected: string;
  actual: string;
  met: boolean | null;
}

export interface TraceCitation {
  codeRef: string;
  sectionNo: string;
  heading?: string | null;
  sourceUrl?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  status?: string | null;
}

export interface FindingTrace {
  traceVersion: string;
  traceId: string;
  generatedAt: string;
  project: {
    classification: string;
    description: string | null;
    jurisdiction: string;
    zone: string | null;
    applicationDate: string;
  };
  facts: TraceFact[];
  requirement: {
    ruleKey: string;
    name: string;
    category: string;
    severity: string;
    citation: TraceCitation | null;
    citationHint: string | null;
  };
  applicability: ApplicabilityAssessment | null;
  thresholds: TraceThreshold[];
  exceptions: {
    considered: string[];
    applied: string[];
  };
  assessment: {
    outcome: AssessmentOutcome;
    checked: boolean;
    message: string;
    skippedReason: string | null;
    limitations: string[];
  };
  missingInformation: string[];
  humanReviewRequired: boolean;
  disposition: "awaiting_human_review" | "recorded_by_reviewer";
}

export interface TraceInput {
  rule: ComplianceRule;
  evaluation: RuleEvaluation;
  facts: Record<string, Fact | undefined>;
  jurisdiction: string;
  projectClassification: string;
  description?: string | null;
  applicationDate: string;
  citation?: TraceCitation | null;
  exceptionsConsidered?: string[];
  exceptionsApplied?: string[];
  limitations?: string[];
  disposition?: "awaiting_human_review" | "recorded_by_reviewer";
  generatedAt?: string;
}

function displayValue(value: FactValue): string {
  if (value === null || value === undefined || value === "") return "not provided";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return String(value);
}

function evidenceStatus(fact: Fact | undefined): TraceEvidenceStatus {
  if (!fact) return "declared";
  if (fact.documentVersionId && fact.pageNo !== null && fact.pageNo !== undefined) return "located";
  if (fact.documentId || fact.documentVersionId) return "cited_only";
  if (fact.source === "system") return "system_derived";
  return "declared";
}

function factKeysFor(input: TraceInput): string[] {
  const keys = new Set<string>();
  for (const condition of input.evaluation.conditions) keys.add(condition.fact);
  for (const condition of input.rule.logic.appliesWhen ?? []) keys.add(condition.fact);
  for (const key of input.rule.logic.requires ?? []) keys.add(key);
  for (const condition of input.rule.logic.all ?? []) keys.add(condition.fact);
  for (const condition of input.rule.logic.any ?? []) keys.add(condition.fact);
  for (const condition of input.evaluation.applicability?.conditions ?? []) keys.add(condition.fact);
  return [...keys];
}

function numericThresholds(evaluation: RuleEvaluation): TraceThreshold[] {
  return evaluation.conditions
    .filter((condition) => /^(at least|at most|greater than|less than|equals)/.test(condition.expected))
    .map((condition) => ({
      fact: condition.fact,
      label: condition.label,
      operator: condition.expected.split(" ").slice(0, -1).join(" ") || condition.expected,
      expected: condition.expected,
      actual: condition.actual,
      met: condition.met,
    }));
}

export function buildFindingTrace(input: TraceInput): FindingTrace {
  const facts = factKeysFor(input)
    .map((key) => {
      const fact = input.facts[key];
      return {
        key,
        label: fact?.label ?? key.replace(/[._]/g, " "),
        value: displayValue(fact?.value),
        unit: fact?.unit ?? null,
        source: fact?.source ?? "system",
        evidenceStatus: evidenceStatus(fact),
        documentId: fact?.documentId ?? null,
        pageNo: fact?.pageNo ?? null,
        excerpt: fact?.evidenceExcerpt ?? null,
      } satisfies TraceFact;
    })
    .sort((a, b) => a.key.localeCompare(b.key));

  const missingInformation = new Set<string>();
  if (input.evaluation.skippedReason) missingInformation.add(input.evaluation.skippedReason);
  for (const key of input.evaluation.applicability?.missingFacts ?? []) missingInformation.add(`Missing fact: ${key}`);
  for (const condition of input.evaluation.conditions) {
    if (!condition.met) missingInformation.add(`${condition.label} did not meet ${condition.expected}`);
  }

  const zoneFact = input.facts["project.zoning"] ?? input.facts["project.zone"];

  return {
    traceVersion: TRACE_VERSION,
    traceId: `${input.rule.key}:${input.applicationDate}`,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
    project: {
      classification: input.projectClassification,
      description: input.description ?? null,
      jurisdiction: input.jurisdiction,
      zone: zoneFact ? displayValue(zoneFact.value) : null,
      applicationDate: input.applicationDate,
    },
    facts,
    requirement: {
      ruleKey: input.rule.key,
      name: input.rule.name,
      category: input.rule.category,
      severity: input.rule.severity,
      citation: input.citation ?? null,
      citationHint: input.rule.citationHint ?? null,
    },
    applicability: input.evaluation.applicability ?? null,
    thresholds: numericThresholds(input.evaluation),
    exceptions: {
      considered: input.exceptionsConsidered ?? [],
      applied: input.exceptionsApplied ?? [],
    },
    assessment: {
      outcome: input.evaluation.outcome,
      checked: input.evaluation.checked,
      message: input.evaluation.message,
      skippedReason: input.evaluation.skippedReason ?? null,
      limitations: [...new Set(input.limitations ?? [])],
    },
    missingInformation: [...missingInformation],
    humanReviewRequired:
      input.evaluation.requiresHumanReview ||
      input.evaluation.outcome === "potential_noncompliance" ||
      input.evaluation.outcome === "missing_information" ||
      input.evaluation.outcome === "unable_to_determine",
    disposition: input.disposition ?? "awaiting_human_review",
  };
}

/** Serialize a trace for an authorised audit export. Stable key order, no secrets. */
export function serializeTrace(trace: FindingTrace): string {
  return JSON.stringify(trace, null, 2);
}

/**
 * One-line summary for a list view. Deliberately includes the abstention state
 * so a reader can tell "no issue found" from "could not check".
 */
export function summariseTrace(trace: FindingTrace): string {
  if (!trace.assessment.checked) {
    return `${trace.requirement.name}: not concluded (${trace.assessment.skippedReason ?? "insufficient information"})`;
  }
  return `${trace.requirement.name}: ${trace.assessment.outcome.replace(/_/g, " ")} (${trace.project.zone ?? "zone unknown"})`;
}
