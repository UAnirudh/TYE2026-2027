import type { AssessmentOutcome, Severity } from "@civiclayer/contracts";
import type { ApplicabilityAssessment } from "./applicability";

export type FactValue = string | number | boolean | null | undefined;

/** Facts are derived from application answers, extracted document fields, and property data. */
export interface Fact {
  key: string;
  label: string;
  value: FactValue;
  unit?: string;
  /** Where the fact came from: applicant declaration, document extraction, etc. */
  source: "application" | "document" | "property" | "system";
  documentVersionId?: string;
  pageNo?: number;
  evidenceExcerpt?: string;
  confidence?: "declared" | "extracted" | "verified";
  /**
   * The range the documents record for this measurement, when more than one
   * sheet states a value. A rule reads the whole range rather than one reading.
   */
  bounds?: { low: number; high: number };
  /** Evidence pointers, for example `dver_plan:1`, one per contributing reading. */
  evidence?: string[];
  /** Normalized highlight region on the evidence page, when located. */
  bbox?: { x: number; y: number; width: number; height: number } | null;
  documentId?: string;
}

export type FactMap = Record<string, Fact>;

export type ConditionOp =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "exists"
  | "missing"
  | "in"
  | "not_in"
  | "contains"
  | "one_of";

export interface Condition {
  fact: string;
  op: ConditionOp;
  value?: FactValue | FactValue[];
  /** Human-readable label used in the explanation. */
  label?: string;
  /**
   * True when the condition depends on language a person must interpret (for
   * example "historic"). An interpretive condition never yields a deterministic
   * applicability decision on its own.
   */
  interpretive?: boolean;
}

export interface RuleLogic {
  /** All conditions must hold for the "pass" outcome. */
  all?: Condition[];
  /** At least one condition must hold for the "pass" outcome. */
  any?: Condition[];
  /** Facts that must be present for the rule to run at all. */
  requires?: string[];
  /** Applies only when this condition holds (e.g. zone = NR). */
  appliesWhen?: Condition[];
  outcomeWhenPass: AssessmentOutcome;
  outcomeWhenFail: AssessmentOutcome;
  passMessage: string;
  failMessage: string;
  /** Shown when required facts are missing. */
  missingMessage?: string;
  /** Extra explanation appended to every generated finding. */
  reviewerNote?: string;
}

export interface ComplianceRule {
  key: string;
  name: string;
  description: string;
  category: "zoning" | "building" | "fire" | "energy" | "administrative" | "documentation";
  severity: Severity;
  /** Requirement identifier used to group findings across review runs. */
  requirementKey: string;
  /** Human-readable citation hint (resolved to a real section at runtime). */
  citationHint?: string;
  /** Configurable limits; rules in the library read these. */
  params?: Record<string, number | string>;
  logic: RuleLogic;
  /** Version of the rule definition. Findings record it for auditability. */
  version: number;
}

export interface RuleEvaluation {
  ruleKey: string;
  ruleName: string;
  category: ComplianceRule["category"];
  severity: Severity;
  requirementKey: string;
  outcome: AssessmentOutcome;
  checked: boolean;
  message: string;
  skippedReason?: string;
  conditions: {
    fact: string;
    label: string;
    expected: string;
    actual: string;
    met: boolean;
  }[];
  citationHint?: string;
  reviewerNote?: string;
  unit?: string;
  /** True when applicability itself needs a human decision. */
  requiresHumanReview?: boolean;
  /** Structured applicability result, when the rule declares appliesWhen conditions. */
  applicability?: ApplicabilityAssessment;
}
