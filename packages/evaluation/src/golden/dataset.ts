import type { DocumentCategory } from "@civiclayer/contracts";
import type { IntervalDecision, RuleEvaluation } from "@civiclayer/rules-engine";

/**
 * CivicLayer Golden Dataset.
 *
 * Every case is synthetic and written for this repository. The expected values
 * are assertions about the deterministic components the product ships, not
 * samples from a municipal corpus. A perfect score is a regression signal, not
 * evidence of real-world accuracy.
 *
 * Splits:
 *  - `development`: cases used while writing a component.
 *  - `validation`: cases used to compare two implementations.
 *  - `regression`: cases that must keep passing; a change that breaks one is a
 *    regression even when the aggregate score rises.
 *  - `held_out`: cases kept out of day-to-day tuning. They were still authored
 *    in this repository, so they are not an independent sample.
 *
 * Components: document classification, explicit dimension parsing, evidence
 * location, rule outcomes, sealed-assessment verification, and interval
 * reasoning. Every component runs through the shipped implementation.
 */

export const GOLDEN_SPLITS = ["development", "validation", "regression", "held_out"] as const;
export type GoldenSplit = (typeof GOLDEN_SPLITS)[number];

export type GoldenComponent =
  | "document_classification"
  | "dimension_parse"
  | "dimension_evidence"
  | "rule_outcome"
  | "assessment_verification"
  | "interval_reasoning";

export const GOLDEN_COMPONENTS: GoldenComponent[] = [
  "document_classification",
  "dimension_parse",
  "dimension_evidence",
  "rule_outcome",
  "assessment_verification",
  "interval_reasoning",
];

export interface GoldenCaseBase {
  id: string;
  split: GoldenSplit;
  component: GoldenComponent;
  /** Why this case exists, in one sentence. */
  note: string;
}

export interface ClassificationGoldenCase extends GoldenCaseBase {
  component: "document_classification";
  input: { filename: string; pageTexts: string[]; pageCount: number };
  expected: { category: DocumentCategory };
}

export type ExpectedDimension =
  | { status: "parsed"; millimetres: number; toleranceMm?: number; contradiction?: boolean }
  | { status: "rejected" };

export interface DimensionGoldenCase extends GoldenCaseBase {
  component: "dimension_parse";
  input: { raw: string };
  expected: ExpectedDimension;
}

export interface EvidenceGoldenCase extends GoldenCaseBase {
  component: "dimension_evidence";
  input: {
    text: string;
    /** Normalised boxes on the same baseline, in reading order. Empty means no geometry. */
    box: { x: number; y: number; width: number; height: number };
    /** Text runs on the same baseline; text is required for token location. */
    boxes: { text: string; x: number; y: number; width: number; height: number }[];
  };
  expected: {
    /** Number of annotations the line must yield. */
    annotationCount: number;
    /** Label of the first annotation; null when the line has no label text. */
    label: string | null;
    millimetres: number;
    contradiction: boolean;
    boxPresent: boolean;
  };
}

export interface RuleGoldenCase extends GoldenCaseBase {
  component: "rule_outcome";
  input: {
    values: Record<string, string | number | boolean | null>;
    /** Uses the interpretive historic-review rule instead of the setback rule. */
    interpretive?: boolean;
  };
  expected: {
    outcome: RuleEvaluation["outcome"];
    checked?: boolean;
    requiresHumanReview?: boolean;
  };
}

/** One labelled defect applied to a valid sealed record before verification. */
export type AssessmentDefect =
  | "none"
  | "fact_value_edited"
  | "citation_not_approved"
  | "citation_not_in_force"
  | "reviewer_disposition"
  | "hash_tampered"
  | "required_fact_removed"
  | "evidence_region_removed"
  | "applicability_unresolved";

export interface AssessmentGoldenCase extends GoldenCaseBase {
  component: "assessment_verification";
  input: {
    defect: AssessmentDefect;
    /** Front setback stated in the synthetic drawing, in feet. */
    setbackFt: number;
  };
  expected: {
    valid: boolean;
    /** The failure code the verifier must report; null when the record must verify. */
    failureCode: string | null;
  };
}

export interface IntervalCompareGoldenCase extends GoldenCaseBase {
  component: "interval_reasoning";
  input: {
    kind: "compare";
    low: number;
    high: number;
    op: "gt" | "gte" | "lt" | "lte";
    threshold: number;
    verification?: "verified" | "inferred" | "unverified";
    /** Defaults to one pointer; an empty list means the range is unsourced. */
    evidence?: string[];
  };
  expected: { decision: IntervalDecision; conclusive: boolean };
}

export interface IntervalRuleGoldenCase extends GoldenCaseBase {
  component: "interval_reasoning";
  input: {
    kind: "rule";
    /** Point value the extraction recorded, in feet. */
    value: number;
    /** The recorded range; null means only one reading was located. */
    bounds: { low: number; high: number } | null;
    confidence?: "verified" | "extracted";
  };
  expected: { outcome: RuleEvaluation["outcome"]; checked: boolean };
}

export type IntervalGoldenCase = IntervalCompareGoldenCase | IntervalRuleGoldenCase;

export type GoldenCase =
  | ClassificationGoldenCase
  | DimensionGoldenCase
  | EvidenceGoldenCase
  | RuleGoldenCase
  | AssessmentGoldenCase
  | IntervalGoldenCase;

const CLASSIFICATION_CASES: ClassificationGoldenCase[] = [
  {
    id: "class-filename-site-plan",
    split: "development",
    component: "document_classification",
    note: "A site plan is normally named as one and states property-line and setback text.",
    input: {
      filename: "site-plan.pdf",
      pageTexts: ["PROPERTY LINE", "FRONT SETBACK 20 FT", "NORTH ARROW"],
      pageCount: 1,
    },
    expected: { category: "site_plan" },
  },
  {
    id: "class-filename-floor-plan",
    split: "development",
    component: "document_classification",
    note: "A floor plan filename and room labels must not be read as a site plan.",
    input: {
      filename: "floor-plan.pdf",
      pageTexts: ["KITCHEN 12'-0\" x 10'-6\"", "BEDROOM", "BATH"],
      pageCount: 1,
    },
    expected: { category: "floor_plan" },
  },
  {
    id: "class-filename-elevation",
    split: "development",
    component: "document_classification",
    note: "Elevation sheets carry roof-pitch and finish-floor annotations.",
    input: {
      filename: "A-201-elevations.pdf",
      pageTexts: ["ROOF PITCH 6:12", "FINISH FLOOR", "EAVE"],
      pageCount: 1,
    },
    expected: { category: "elevation" },
  },
  {
    id: "class-structural",
    split: "development",
    component: "document_classification",
    note: "A structural sheet is identified by footing and joist content.",
    input: {
      filename: "structural-notes.pdf",
      pageTexts: ["FOOTING 12 INCH x 24 INCH", "JOIST SPACING", "BEAM SCHEDULE"],
      pageCount: 1,
    },
    expected: { category: "structural_drawing" },
  },
  {
    id: "class-energy",
    split: "development",
    component: "document_classification",
    note: "Energy documentation uses u-factor and r-value language.",
    input: {
      filename: "energy-compliance.pdf",
      pageTexts: ["U-FACTOR", "R-VALUE", "INSULATION"],
      pageCount: 2,
    },
    expected: { category: "energy_documentation" },
  },
  {
    id: "class-scan-unknown",
    split: "development",
    component: "document_classification",
    note: "An unlabelled scan with no text must stay unclassified instead of guessing.",
    input: { filename: "scan_0042.pdf", pageTexts: [], pageCount: 1 },
    expected: { category: "unknown" },
  },
  {
    id: "class-content-only",
    split: "development",
    component: "document_classification",
    note: "A neutral filename must fall back to content signals.",
    input: {
      filename: "grading.pdf",
      pageTexts: ["SITE PLAN", "PROPERTY LINE", "SETBACK"],
      pageCount: 1,
    },
    expected: { category: "site_plan" },
  },
  {
    id: "class-plan-set-alias",
    split: "development",
    component: "document_classification",
    note: "\"Plan set\" is a floor-plan alias and must not be read as a site plan.",
    input: {
      filename: "plan-set.pdf",
      pageTexts: ["BEDROOM", "KITCHEN", "GARAGE"],
      pageCount: 3,
    },
    expected: { category: "floor_plan" },
  },
  {
    id: "class-application-form",
    split: "validation",
    component: "document_classification",
    note: "A form is identified by applicant and signature text.",
    input: {
      filename: "application-form.pdf",
      pageTexts: ["APPLICATION FOR BUILDING PERMIT", "APPLICANT NAME", "SIGNATURE"],
      pageCount: 2,
    },
    expected: { category: "application_form" },
  },
  {
    id: "class-engineering-report",
    split: "validation",
    component: "document_classification",
    note: "A report is identified by calculations and stormwater language.",
    input: {
      filename: "drainage-report.pdf",
      pageTexts: ["STORMWATER CALCULATIONS", "ENGINEERING REPORT", "GEOTECHNICAL"],
      pageCount: 4,
    },
    expected: { category: "engineering_report" },
  },
  {
    id: "class-survey-alias",
    split: "validation",
    component: "document_classification",
    note: "\"Survey\" is a site-plan filename alias.",
    input: { filename: "property-survey-A1.0.pdf", pageTexts: ["PARCEL", "PLAT"], pageCount: 1 },
    expected: { category: "site_plan" },
  },
  {
    id: "class-section-alias",
    split: "regression",
    component: "document_classification",
    note: "A wall-section filename must classify as a building section.",
    input: {
      filename: "A-501-wall-section.pdf",
      pageTexts: ["WALL SECTION", "STUD SPACING", "DETAIL 3/A-501"],
      pageCount: 1,
    },
    expected: { category: "building_section" },
  },
  {
    id: "class-empty-filename",
    split: "regression",
    component: "document_classification",
    note: "An empty filename with no text must stay unknown.",
    input: { filename: "", pageTexts: [], pageCount: 0 },
    expected: { category: "unknown" },
  },
  {
    id: "class-foundation",
    split: "regression",
    component: "document_classification",
    note: "A foundation plan is structural drawing content.",
    input: {
      filename: "S-201-foundation.pdf",
      pageTexts: ["FOOTING", "STEM WALL", "SHEAR WALL"],
      pageCount: 1,
    },
    expected: { category: "structural_drawing" },
  },
  {
    id: "class-heldout-survey",
    split: "held_out",
    component: "document_classification",
    note: "Held-out alias: \"plot plan\" is a site plan.",
    input: { filename: "plot-plan-2026.pdf", pageTexts: ["LOT 12", "NORTH ARROW"], pageCount: 1 },
    expected: { category: "site_plan" },
  },
  {
    id: "class-heldout-scan",
    split: "held_out",
    component: "document_classification",
    note: "Held-out negative: an unreadable scan must remain unknown.",
    input: { filename: "IMG_20261201.pdf", pageTexts: [""], pageCount: 8 },
    expected: { category: "unknown" },
  },
];

const DIMENSION_CASES: DimensionGoldenCase[] = [
  {
    id: "dim-feet-inches",
    split: "development",
    component: "dimension_parse",
    note: "The most common imperial annotation.",
    input: { raw: `12'-6"` },
    expected: { status: "parsed", millimetres: 3810 },
  },
  {
    id: "dim-fraction",
    split: "development",
    component: "dimension_parse",
    note: "A fractional inch keeps its exact value.",
    input: { raw: `12'-6 1/2"` },
    expected: { status: "parsed", millimetres: 3822.7, toleranceMm: 0.1 },
  },
  {
    id: "dim-inches",
    split: "development",
    component: "dimension_parse",
    note: "A whole-inch annotation is a length.",
    input: { raw: `150"` },
    expected: { status: "parsed", millimetres: 3810 },
  },
  {
    id: "dim-metric-metres",
    split: "development",
    component: "dimension_parse",
    note: "Metric lengths convert to millimetres.",
    input: { raw: "3.81 m" },
    expected: { status: "parsed", millimetres: 3810 },
  },
  {
    id: "dim-thousands",
    split: "validation",
    component: "dimension_parse",
    note: "A thousands separator must not change the value.",
    input: { raw: "1,234 mm" },
    expected: { status: "parsed", millimetres: 1234 },
  },
  {
    id: "dim-zero",
    split: "validation",
    component: "dimension_parse",
    note: "Zero is a valid stated value and must not be rejected.",
    input: { raw: `0'-0"` },
    expected: { status: "parsed", millimetres: 0 },
  },
  {
    id: "dim-dual-agree",
    split: "validation",
    component: "dimension_parse",
    note: "Two units that agree are one measurement, not a contradiction.",
    input: { raw: `12'-6" (3810 mm)` },
    expected: { status: "parsed", millimetres: 3810, contradiction: false },
  },
  {
    id: "dim-dual-disagree",
    split: "regression",
    component: "dimension_parse",
    note: "A disagreement must be preserved and reported, never silently resolved.",
    input: { raw: `12'-6" (3500 mm)` },
    expected: { status: "parsed", millimetres: 3810, contradiction: true },
  },
  {
    id: "dim-reject-bare",
    split: "regression",
    component: "dimension_parse",
    note: "A bare number has no unit and is not a dimension.",
    input: { raw: "12" },
    expected: { status: "rejected" },
  },
  {
    id: "dim-reject-scale",
    split: "regression",
    component: "dimension_parse",
    note: "A drawing scale is not a length.",
    input: { raw: `1/8" = 1'-0"` },
    expected: { status: "rejected" },
  },
  {
    id: "dim-reject-area",
    split: "held_out",
    component: "dimension_parse",
    note: "Area must not be converted into a length.",
    input: { raw: "5.7 SQ FT" },
    expected: { status: "rejected" },
  },
  {
    id: "dim-reject-zero-denominator",
    split: "held_out",
    component: "dimension_parse",
    note: "A zero denominator is invalid input, not a length.",
    input: { raw: `6/0"` },
    expected: { status: "rejected" },
  },
];

const EVIDENCE_CASES: EvidenceGoldenCase[] = [
  {
    id: "evidence-setback",
    split: "development",
    component: "dimension_evidence",
    note: "A labelled setback line must yield its label and source box.",
    input: {
      text: `FRONT SETBACK 12'-6"`,
      box: { x: 0.1, y: 0.2, width: 0.5, height: 0.02 },
      boxes: [{ text: `FRONT SETBACK 12'-6"`, x: 0.1, y: 0.2, width: 0.5, height: 0.02 }],
    },
    expected: {
      annotationCount: 1,
      label: "FRONT SETBACK",
      millimetres: 3810,
      contradiction: false,
      boxPresent: true,
    },
  },
  {
    id: "evidence-colon-label",
    split: "development",
    component: "dimension_evidence",
    note: "A colon must not become part of the label.",
    input: {
      text: `BUILDING HEIGHT: 24'-8"`,
      box: { x: 0.1, y: 0.3, width: 0.4, height: 0.02 },
      boxes: [{ text: `BUILDING HEIGHT: 24'-8"`, x: 0.1, y: 0.3, width: 0.4, height: 0.02 }],
    },
    expected: {
      annotationCount: 1,
      label: "BUILDING HEIGHT",
      millimetres: 7518.4,
      contradiction: false,
      boxPresent: true,
    },
  },
  {
    id: "evidence-two-dimensions",
    split: "validation",
    component: "dimension_evidence",
    note: "A room line with two dimensions yields two annotations.",
    input: {
      text: `LIVING ROOM 14'-6" x 18'-0"`,
      box: { x: 0.1, y: 0.25, width: 0.6, height: 0.02 },
      boxes: [{ text: `LIVING ROOM 14'-6" x 18'-0"`, x: 0.1, y: 0.25, width: 0.6, height: 0.02 }],
    },
    expected: {
      annotationCount: 2,
      label: "LIVING ROOM",
      millimetres: 4419.6,
      contradiction: false,
      boxPresent: true,
    },
  },
  {
    id: "evidence-split-runs",
    split: "regression",
    component: "dimension_evidence",
    note: "Two text runs on one baseline form one box and one measurement.",
    input: {
      text: `12'- 6"`,
      box: { x: 0.1, y: 0.2, width: 0.16, height: 0.02 },
      boxes: [
        { text: "12'-", x: 0.1, y: 0.2, width: 0.1, height: 0.02 },
        { text: `6"`, x: 0.21, y: 0.2, width: 0.05, height: 0.02 },
      ],
    },
    expected: {
      annotationCount: 1,
      label: null,
      millimetres: 3810,
      contradiction: false,
      boxPresent: true,
    },
  },
  {
    id: "evidence-no-box",
    split: "held_out",
    component: "dimension_evidence",
    note: "A page with text but no geometry must report that no box was found.",
    input: {
      text: `SIDE YARD 5'-0"`,
      box: { x: 0.2, y: 0.4, width: 0.3, height: 0.02 },
      boxes: [],
    },
    expected: {
      annotationCount: 1,
      label: "SIDE YARD",
      millimetres: 1524,
      contradiction: false,
      boxPresent: false,
    },
  },
  {
    id: "evidence-dual-unit",
    split: "regression",
    component: "dimension_evidence",
    note: "A dual-unit annotation stays one measurement with a contradiction flag.",
    input: {
      text: `SIDE SETBACK 12'-6" (3500 mm)`,
      box: { x: 0.1, y: 0.2, width: 0.6, height: 0.02 },
      boxes: [{ text: `SIDE SETBACK 12'-6" (3500 mm)`, x: 0.1, y: 0.2, width: 0.6, height: 0.02 }],
    },
    expected: {
      annotationCount: 1,
      label: "SIDE SETBACK",
      millimetres: 3810,
      contradiction: true,
      boxPresent: true,
    },
  },
];

const RULE_CASES: RuleGoldenCase[] = [
  {
    id: "rule-below-minimum",
    split: "development",
    component: "rule_outcome",
    note: "A stated value below the minimum produces a candidate finding.",
    input: { values: { "project.zoning": "R-1", "doc.front_setback_ft": 18 } },
    expected: { outcome: "potential_noncompliance", checked: true },
  },
  {
    id: "rule-at-minimum",
    split: "development",
    component: "rule_outcome",
    note: "The boundary value satisfies a minimum.",
    input: { values: { "project.zoning": "R-1", "doc.front_setback_ft": 20 } },
    expected: { outcome: "satisfied", checked: true },
  },
  {
    id: "rule-above-minimum",
    split: "development",
    component: "rule_outcome",
    note: "A value above the minimum is satisfied.",
    input: { values: { "project.zoning": "R-1", "doc.front_setback_ft": 28 } },
    expected: { outcome: "satisfied", checked: true },
  },
  {
    id: "rule-out-of-scope",
    split: "development",
    component: "rule_outcome",
    note: "A district outside the scope is not applicable, even with a low value.",
    input: { values: { "project.zoning": "R-2", "doc.front_setback_ft": 4 } },
    expected: { outcome: "not_applicable", checked: false },
  },
  {
    id: "rule-missing-value",
    split: "validation",
    component: "rule_outcome",
    note: "A missing measurement is an inability to check, not a failure.",
    input: { values: { "project.zoning": "R-1" } },
    expected: { outcome: "unable_to_determine", checked: false },
  },
  {
    id: "rule-missing-zone",
    split: "validation",
    component: "rule_outcome",
    note: "A missing district must not be treated as out of scope.",
    input: { values: { "doc.front_setback_ft": 18 } },
    expected: { outcome: "unable_to_determine", checked: false },
  },
  {
    id: "rule-interpretive",
    split: "validation",
    component: "rule_outcome",
    note: "An interpretive condition routes to a person instead of concluding.",
    input: { values: { "project.historic_district": true, "project.design_review_approved": false }, interpretive: true },
    expected: { outcome: "unable_to_determine", requiresHumanReview: true },
  },
  {
    id: "rule-below-minimum-regression",
    split: "regression",
    component: "rule_outcome",
    note: "Regression: a low value must keep producing the same finding.",
    input: { values: { "project.zoning": "R-1", "doc.front_setback_ft": 19.9 } },
    expected: { outcome: "potential_noncompliance", checked: true },
  },
  {
    id: "rule-exact-boundary-regression",
    split: "regression",
    component: "rule_outcome",
    note: "Regression: the inclusive boundary must not flip to a finding.",
    input: { values: { "project.zoning": "R-1", "doc.front_setback_ft": 20 } },
    expected: { outcome: "satisfied", checked: true },
  },
  {
    id: "rule-heldout-low",
    split: "held_out",
    component: "rule_outcome",
    note: "Held-out boundary: just below the minimum.",
    input: { values: { "project.zoning": "R-1", "doc.front_setback_ft": 19.999 } },
    expected: { outcome: "potential_noncompliance", checked: true },
  },
  {
    id: "rule-heldout-scope",
    split: "held_out",
    component: "rule_outcome",
    note: "Held-out scope: an unrelated district stays out of scope.",
    input: { values: { "project.zoning": "C-1", "doc.front_setback_ft": 0 } },
    expected: { outcome: "not_applicable", checked: false },
  },
];

const ASSESSMENT_CASES: AssessmentGoldenCase[] = [
  {
    id: "pca-valid-located",
    split: "development",
    component: "assessment_verification",
    note: "A sealed record with a located document fact must verify without failures.",
    input: { defect: "none", setbackFt: 18 },
    expected: { valid: true, failureCode: null },
  },
  {
    id: "pca-valid-satisfied",
    split: "development",
    component: "assessment_verification",
    note: "A satisfied sealed record must also verify; the check is not only for findings.",
    input: { defect: "none", setbackFt: 24 },
    expected: { valid: true, failureCode: null },
  },
  {
    id: "pca-edited-fact",
    split: "development",
    component: "assessment_verification",
    note: "A resealed record whose fact value no longer produces the recorded outcome must fail.",
    input: { defect: "fact_value_edited", setbackFt: 18 },
    expected: { valid: false, failureCode: "rule_reexecution_mismatch" },
  },
  {
    id: "pca-unapproved-citation",
    split: "validation",
    component: "assessment_verification",
    note: "A draft regulation must not back a sealed assessment.",
    input: { defect: "citation_not_approved", setbackFt: 18 },
    expected: { valid: false, failureCode: "citation_not_approved" },
  },
  {
    id: "pca-citation-not-in-force",
    split: "validation",
    component: "assessment_verification",
    note: "A regulation that took effect after submission must be refused.",
    input: { defect: "citation_not_in_force", setbackFt: 18 },
    expected: { valid: false, failureCode: "citation_not_in_force" },
  },
  {
    id: "pca-required-fact-removed",
    split: "validation",
    component: "assessment_verification",
    note: "A check recorded as performed must fail when its required fact is absent.",
    input: { defect: "required_fact_removed", setbackFt: 18 },
    expected: { valid: false, failureCode: "missing_required_fact" },
  },
  {
    id: "pca-reviewer-disposition",
    split: "regression",
    component: "assessment_verification",
    note: "A sealed record may not claim a human disposition.",
    input: { defect: "reviewer_disposition", setbackFt: 18 },
    expected: { valid: false, failureCode: "disposition_invalid" },
  },
  {
    id: "pca-hash-tampered",
    split: "regression",
    component: "assessment_verification",
    note: "Content changed after sealing must fail on its integrity hash.",
    input: { defect: "hash_tampered", setbackFt: 18 },
    expected: { valid: false, failureCode: "hash_mismatch" },
  },
  {
    id: "pca-evidence-removed",
    split: "regression",
    component: "assessment_verification",
    note: "A finding must fail when its document fact loses version and page.",
    input: { defect: "evidence_region_removed", setbackFt: 18 },
    expected: { valid: false, failureCode: "evidence_not_located" },
  },
  {
    id: "pca-applicability-unresolved",
    split: "held_out",
    component: "assessment_verification",
    note: "Held-out contradiction: an unresolved scope cannot carry a definitive outcome.",
    input: { defect: "applicability_unresolved", setbackFt: 18 },
    expected: { valid: false, failureCode: "applicability_contradiction" },
  },
];

const INTERVAL_CASES: IntervalGoldenCase[] = [
  {
    id: "int-above-threshold",
    split: "development",
    component: "interval_reasoning",
    note: "A range wholly above the minimum decides the requirement.",
    input: { kind: "compare", low: 22, high: 26, op: "gte", threshold: 20 },
    expected: { decision: "entirely_true", conclusive: true },
  },
  {
    id: "int-below-threshold",
    split: "development",
    component: "interval_reasoning",
    note: "A range wholly below the minimum rejects the requirement.",
    input: { kind: "compare", low: 14, high: 18, op: "gte", threshold: 20 },
    expected: { decision: "entirely_false", conclusive: true },
  },
  {
    id: "int-crosses-threshold",
    split: "development",
    component: "interval_reasoning",
    note: "A range that crosses the minimum must abstain, not pick a value.",
    input: { kind: "compare", low: 18, high: 22, op: "gte", threshold: 20 },
    expected: { decision: "overlaps_threshold", conclusive: false },
  },
  {
    id: "int-rule-crossing",
    split: "development",
    component: "interval_reasoning",
    note: "A verified range on both sides of the rule threshold becomes unable to determine.",
    input: { kind: "rule", value: 18, bounds: { low: 18, high: 22 } },
    expected: { outcome: "unable_to_determine", checked: false },
  },
  {
    id: "int-exclusive-boundary",
    split: "validation",
    component: "interval_reasoning",
    note: "A range that starts at the threshold overlaps a strict comparison.",
    input: { kind: "compare", low: 20, high: 24, op: "gt", threshold: 20 },
    expected: { decision: "overlaps_threshold", conclusive: false },
  },
  {
    id: "int-less-than",
    split: "validation",
    component: "interval_reasoning",
    note: "A maximum uses the reversed bound logic.",
    input: { kind: "compare", low: 10, high: 18, op: "lte", threshold: 20 },
    expected: { decision: "entirely_true", conclusive: true },
  },
  {
    id: "int-unverified",
    split: "validation",
    component: "interval_reasoning",
    note: "An inferred range is not evidence and cannot decide.",
    input: { kind: "compare", low: 18, high: 22, op: "gte", threshold: 20, verification: "inferred" },
    expected: { decision: "insufficient_information", conclusive: false },
  },
  {
    id: "int-rule-above",
    split: "validation",
    component: "interval_reasoning",
    note: "A rule keeps its satisfied outcome when the whole range clears the minimum.",
    input: { kind: "rule", value: 24, bounds: { low: 22, high: 26 } },
    expected: { outcome: "satisfied", checked: true },
  },
  {
    id: "int-no-evidence",
    split: "regression",
    component: "interval_reasoning",
    note: "A verified range with no evidence pointer cannot decide.",
    input: { kind: "compare", low: 22, high: 26, op: "gte", threshold: 20, evidence: [] },
    expected: { decision: "insufficient_information", conclusive: false },
  },
  {
    id: "int-reversed",
    split: "regression",
    component: "interval_reasoning",
    note: "Reversed bounds are malformed and must be reported as such.",
    input: { kind: "compare", low: 22, high: 18, op: "gte", threshold: 20 },
    expected: { decision: "invalid_interval", conclusive: false },
  },
  {
    id: "int-point-at-threshold",
    split: "regression",
    component: "interval_reasoning",
    note: "A point on an inclusive minimum satisfies it.",
    input: { kind: "compare", low: 20, high: 20, op: "gte", threshold: 20 },
    expected: { decision: "entirely_true", conclusive: true },
  },
  {
    id: "int-rule-unverified",
    split: "regression",
    component: "interval_reasoning",
    note: "A rule ignores an unverified range instead of abstaining on it.",
    input: { kind: "rule", value: 18, bounds: { low: 18, high: 22 }, confidence: "extracted" },
    expected: { outcome: "potential_noncompliance", checked: true },
  },
  {
    id: "int-heldout-max",
    split: "held_out",
    component: "interval_reasoning",
    note: "Held-out maximum: a range above the ceiling is entirely false.",
    input: { kind: "compare", low: 21, high: 30, op: "lt", threshold: 20 },
    expected: { decision: "entirely_false", conclusive: true },
  },
  {
    id: "int-heldout-nan",
    split: "held_out",
    component: "interval_reasoning",
    note: "Held-out malformed bound: a non-finite value is invalid, not unknown.",
    input: { kind: "compare", low: Number.NaN, high: 30, op: "gte", threshold: 20 },
    expected: { decision: "invalid_interval", conclusive: false },
  },
  {
    id: "int-rule-below",
    split: "held_out",
    component: "interval_reasoning",
    note: "Held-out rule case: a range wholly below the minimum keeps the finding.",
    input: { kind: "rule", value: 16, bounds: { low: 14, high: 18 } },
    expected: { outcome: "potential_noncompliance", checked: true },
  },
  {
    id: "int-rule-single-reading",
    split: "held_out",
    component: "interval_reasoning",
    note: "Held-out control: one reading has no range and keeps point logic.",
    input: { kind: "rule", value: 24, bounds: null },
    expected: { outcome: "satisfied", checked: true },
  },
];

export const GOLDEN_CASES: GoldenCase[] = [
  ...CLASSIFICATION_CASES,
  ...DIMENSION_CASES,
  ...EVIDENCE_CASES,
  ...RULE_CASES,
  ...ASSESSMENT_CASES,
  ...INTERVAL_CASES,
];

export const GOLDEN_DATASET = {
  version: "2026-12-11.golden-v2",
  createdAt: "2026-12-11",
  description:
    "Synthetic, hand-labelled cases for document classification, explicit dimension parsing, evidence location, rule outcomes, sealed-assessment verification, and interval reasoning.",
  license: "Written for this repository. No municipal or customer data.",
  splits: {
    development: "Used while writing a component.",
    validation: "Used to compare implementations.",
    regression: "Must keep passing; a regression fails the release gate.",
    held_out: "Kept out of day-to-day tuning, but authored in this repository.",
  },
  cases: GOLDEN_CASES,
} as const;

export interface GoldenDatasetSummary {
  version: string;
  cases: number;
  bySplit: Record<GoldenSplit, number>;
  byComponent: Record<GoldenComponent, number>;
}

export function summariseGoldenDataset(cases: GoldenCase[] = GOLDEN_CASES): GoldenDatasetSummary {
  const bySplit = { development: 0, validation: 0, regression: 0, held_out: 0 };
  const byComponent = {
    document_classification: 0,
    dimension_parse: 0,
    dimension_evidence: 0,
    rule_outcome: 0,
    assessment_verification: 0,
    interval_reasoning: 0,
  };
  for (const entry of cases) {
    bySplit[entry.split] += 1;
    byComponent[entry.component] += 1;
  }
  return {
    version: GOLDEN_DATASET.version,
    cases: cases.length,
    bySplit,
    byComponent,
  };
}
