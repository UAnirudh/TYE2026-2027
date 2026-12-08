import type { AssessmentOutcome } from "@civiclayer/contracts";
import type { ComplianceRule, Condition } from "@civiclayer/rules-engine";
import type { ComparisonOperator, ExpressionNode } from "./expression";

/**
 * Intermediate regulatory representation.
 *
 * The compiler converts an approved, human-selected provision into a structured
 * draft. It never produces a published rule on its own: a draft carries its
 * source span, extracted ambiguities, and generated tests so a reviewer can
 * compare the text with the proposed logic before approving it.
 */

export type RequirementKind =
  | "mandatory"
  | "prohibition"
  | "conditional"
  | "numerical_threshold"
  | "exception"
  | "definition";

export type RequirementModality = "required" | "prohibited" | "permitted" | "none";

export type AmbiguityCode =
  | "discretionary_language"
  | "cross_reference"
  | "vague_standard"
  | "multiple_thresholds"
  | "missing_unit"
  | "exact_equality_assumed"
  | "unresolved_exception"
  | "no_operative_clause"
  | "unsegmented_source";

export type AmbiguitySeverity = "blocking" | "review";

export interface CompilerAmbiguity {
  code: AmbiguityCode;
  message: string;
  severity: AmbiguitySeverity;
  span?: SourceSpan;
}

export interface SourceSpan {
  start: number;
  end: number;
}

export interface ExtractedDefinition {
  term: string;
  definition: string;
  span: SourceSpan;
}

export interface ExtractedThreshold {
  /** Magnitude as written. No unit conversion is performed at extraction time. */
  value: number;
  /** Normalised unit, or null when the provision states a bare number. */
  unit: string | null;
  /** The condition under which the provision is satisfied (e.g. "at least" -> gte). */
  operator: ComparisonOperator;
  raw: string;
}

export interface ExtractedApplicability {
  /** The clause as written, e.g. "in the R-1 district". */
  source: string;
  /** Optional safe-language guard supplied by a reviewer; never inferred silently. */
  guard: string | null;
}

export interface ExtractedRequirement {
  id: string;
  sectionNo: string;
  kind: RequirementKind;
  modality: RequirementModality;
  statement: string;
  subject: string | null;
  threshold: ExtractedThreshold | null;
  applicability: ExtractedApplicability[];
  exceptions: string[];
  definitions: ExtractedDefinition[];
  ambiguities: CompilerAmbiguity[];
  confidence: "explicit" | "inferred";
  span: SourceSpan;
}

export interface ProvisionExtraction {
  codeRef: string;
  sectionNo: string;
  heading: string;
  text: string;
  requirements: ExtractedRequirement[];
  definitions: ExtractedDefinition[];
  ambiguities: CompilerAmbiguity[];
  sentenceCount: number;
}

export interface RegulationExtraction {
  codeRef: string;
  status: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  sourceUrl: string | null;
  provisions: ProvisionExtraction[];
  ambiguities: CompilerAmbiguity[];
  requirementCount: number;
}

export interface CompileIssue {
  code:
    | "no_threshold"
    | "missing_unit"
    | "missing_fact"
    | "unit_mismatch"
    | "unsupported_operator"
    | "invalid_guard"
    | "test_mismatch"
    | "missing_citation"
    | "blocking_ambiguity";
  message: string;
  severity: "error" | "warning";
}

/** Reviewer-supplied binding between a provision and a product fact. */
export interface RuleDraftMapping {
  ruleKey: string;
  name: string;
  category: ComplianceRule["category"];
  severity: ComplianceRule["severity"];
  /** The fact the threshold applies to, e.g. "doc.front_setback_ft". */
  factKey: string;
  factLabel?: string;
  /** Unit of the fact, for a dimensional check against the provision. */
  factUnit?: string | null;
  /** Facts that establish scope, e.g. { "project.zoning": "R-1" }. */
  baseFacts?: Record<string, string | number | boolean>;
  /** Boundary values that are out of scope, used to generate a scope test. */
  outOfScopeFacts?: Record<string, string | number | boolean>;
  appliesWhen?: Condition[];
  citationHint?: string;
  passMessage?: string;
  failMessage?: string;
  missingMessage?: string;
  reviewerNote?: string;
  /** Safe-language guard for the provision's applicability, if one is known. */
  guardSource?: string;
}

export interface GeneratedTest {
  id: string;
  name: string;
  facts: Record<string, string | number | boolean | null>;
  expectedOutcome: AssessmentOutcome;
  rationale: string;
}

export interface DraftRuleCandidate {
  draftId: string;
  status: "draft";
  /** A candidate is never approved by the compiler. */
  approvalRequired: true;
  rule: ComplianceRule;
  source: ProvisionExtraction;
  threshold: ExtractedThreshold;
  guard: { source: string; ast: ExpressionNode | null; facts: string[] } | null;
  generatedTests: GeneratedTest[];
  validation: { ok: boolean; issues: CompileIssue[] };
}
