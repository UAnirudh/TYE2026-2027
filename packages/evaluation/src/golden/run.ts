import { classifyDocument } from "@civiclayer/document-intelligence/classify";
import { parseDimension, scanDimensionAnnotations } from "@civiclayer/document-intelligence/drawing/dimensions";
import { evaluateRule, factsFromValues, type ComplianceRule } from "@civiclayer/rules-engine";
import type { CaseResult } from "../types";
import { ratio, roundTo } from "../metrics";
import {
  GOLDEN_CASES,
  GOLDEN_DATASET,
  GOLDEN_SPLITS,
  type GoldenCase,
  type GoldenComponent,
  type GoldenSplit,
} from "./dataset";

/**
 * Golden Dataset runner.
 *
 * Each case runs through the real deterministic component and is compared with
 * its stated ground truth. A case that fails is a defect or an out-of-date
 * expectation, never a case to drop. The result records latency per case and
 * aggregate accuracy per split and per component, because an overall score can
 * hide a broken category.
 */

export interface GoldenCaseResult extends CaseResult {
  component: GoldenComponent;
  split: GoldenSplit;
  latencyMs: number;
}

export interface GoldenAggregate {
  cases: number;
  passed: number;
  failed: number;
  accuracy: number;
  meanLatencyMs: number;
}

export interface GoldenBenchmarkResult {
  datasetVersion: string;
  generatedAt: string;
  runtime: string;
  cases: GoldenCaseResult[];
  splits: (GoldenAggregate & { split: GoldenSplit })[];
  components: (GoldenAggregate & { component: GoldenComponent })[];
  componentSplits: (GoldenAggregate & { component: GoldenComponent; split: GoldenSplit })[];
  totals: GoldenAggregate;
  datasetIssues: string[];
  scope: string[];
  limitations: string[];
}

function setbackRule(): ComplianceRule {
  return {
    key: "GOLDEN-FRONT-SETBACK",
    name: "Front setback",
    description: "The front setback must be at least 20 feet in the R-1 district.",
    category: "zoning",
    severity: "high",
    requirementKey: "GOLDEN-FRONT-SETBACK",
    citationHint: "Synthetic code 16.20.020",
    logic: {
      appliesWhen: [{ fact: "project.zoning", op: "eq", value: "R-1" }],
      requires: ["project.zoning", "doc.front_setback_ft"],
      all: [{ fact: "doc.front_setback_ft", op: "gte", value: 20, label: "Front setback" }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "The front setback meets the 20 ft minimum.",
      failMessage: "The front setback is below the 20 ft minimum.",
      missingMessage: "The front setback could not be determined.",
    },
    version: 1,
  };
}

function humanRule(): ComplianceRule {
  return {
    key: "GOLDEN-HISTORIC",
    name: "Historic review",
    description: "Projects in a historic district need design review.",
    category: "zoning",
    severity: "medium",
    requirementKey: "GOLDEN-HISTORIC",
    logic: {
      appliesWhen: [
        { fact: "project.historic_district", op: "eq", value: true, interpretive: true, label: "Historic district" },
      ],
      all: [{ fact: "project.design_review_approved", op: "eq", value: true }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "Design review is recorded.",
      failMessage: "Design review is not recorded.",
    },
    version: 1,
  };
}

function caseResult(
  testCase: GoldenCase,
  passed: boolean,
  expected: string,
  observed: string,
  detail: string | null,
  latencyMs: number,
): GoldenCaseResult {
  return {
    caseId: testCase.id,
    suite: "golden",
    component: testCase.component,
    split: testCase.split,
    passed,
    expected,
    observed,
    detail,
    latencyMs,
  };
}

function observeClassification(testCase: Extract<GoldenCase, { component: "document_classification" }>): GoldenCaseResult {
  const started = performance.now();
  const classification = classifyDocument(testCase.input);
  const latencyMs = roundTo(performance.now() - started, 3);
  return caseResult(
    testCase,
    classification.category === testCase.expected.category,
    `category=${testCase.expected.category}`,
    `category=${classification.category}`,
    `method=${classification.method}; confidence=${classification.confidence}`,
    latencyMs,
  );
}

function observeDimension(testCase: Extract<GoldenCase, { component: "dimension_parse" }>): GoldenCaseResult {
  const started = performance.now();
  const parsed = parseDimension(testCase.input.raw);
  const latencyMs = roundTo(performance.now() - started, 3);
  const expected = testCase.expected;

  if (expected.status === "rejected") {
    return caseResult(
      testCase,
      parsed.status === "rejected",
      "rejected",
      parsed.status === "rejected" ? "rejected" : `parsed at ${parsed.dimension.millimetres} mm`,
      parsed.status === "rejected" ? parsed.reason : "A value the dataset expects to be rejected was parsed.",
      latencyMs,
    );
  }

  if (parsed.status === "rejected") {
    return caseResult(
      testCase,
      false,
      `parsed at ${expected.millimetres} mm`,
      "rejected",
      parsed.reason,
      latencyMs,
    );
  }

  const tolerance = expected.toleranceMm ?? 0.5;
  const valueOk = Math.abs(parsed.dimension.millimetres - expected.millimetres) <= tolerance;
  const contradictionOk = expected.contradiction === undefined || parsed.contradiction === expected.contradiction;
  return caseResult(
    testCase,
    valueOk && contradictionOk,
    `mm=${expected.millimetres}${expected.contradiction === undefined ? "" : ` contradiction=${expected.contradiction}`}`,
    `mm=${parsed.dimension.millimetres} contradiction=${parsed.contradiction}`,
    `raw=${parsed.dimension.raw}; display=${parsed.dimension.display}`,
    latencyMs,
  );
}

function observeEvidence(testCase: Extract<GoldenCase, { component: "dimension_evidence" }>): GoldenCaseResult {
  const started = performance.now();
  const scan = scanDimensionAnnotations([
    {
      lineIndex: 0,
      pageNo: 1,
      text: testCase.input.text,
      box: testCase.input.box,
      boxes: testCase.input.boxes,
      method: "native_text",
    },
  ]);
  const latencyMs = roundTo(performance.now() - started, 3);
  const first = scan.annotations[0];
  const expected = testCase.expected;

  const countOk = scan.annotations.length === expected.annotationCount;
  const labelOk = first?.label === expected.label;
  const valueOk =
    first?.parse.status === "parsed" && Math.abs(first.parse.dimension.millimetres - expected.millimetres) <= 0.5;
  const contradictionOk = first?.parse.status === "parsed" && first.parse.contradiction === expected.contradiction;
  const boxOk = Boolean(first?.box) === expected.boxPresent;

  return caseResult(
    testCase,
    countOk && labelOk && valueOk && contradictionOk && boxOk,
    `count=${expected.annotationCount} label=${expected.label ?? "none"} mm=${expected.millimetres} contradiction=${expected.contradiction} box=${expected.boxPresent}`,
    first
      ? `count=${scan.annotations.length} label=${first.label ?? "none"} mm=${
          first.parse.status === "parsed" ? first.parse.dimension.millimetres : "unparsed"
        } contradiction=${first.parse.status === "parsed" ? first.parse.contradiction : "n/a"} box=${Boolean(first.box)}`
      : "no annotation",
    `raw=${first?.raw ?? "none"}`,
    latencyMs,
  );
}

function observeRule(testCase: Extract<GoldenCase, { component: "rule_outcome" }>): GoldenCaseResult {
  const started = performance.now();
  const rule = testCase.input.interpretive ? humanRule() : setbackRule();
  const evaluation = evaluateRule(rule, factsFromValues(testCase.input.values));
  const latencyMs = roundTo(performance.now() - started, 3);
  const expected = testCase.expected;

  const outcomeOk = evaluation.outcome === expected.outcome;
  const checkedOk = expected.checked === undefined || evaluation.checked === expected.checked;
  const humanOk =
    expected.requiresHumanReview === undefined || (evaluation.requiresHumanReview ?? false) === expected.requiresHumanReview;

  return caseResult(
    testCase,
    outcomeOk && checkedOk && humanOk,
    [
      `outcome=${expected.outcome}`,
      expected.checked === undefined ? null : `checked=${expected.checked}`,
      expected.requiresHumanReview === undefined ? null : `human=${expected.requiresHumanReview}`,
    ]
      .filter(Boolean)
      .join(" "),
    [
      `outcome=${evaluation.outcome}`,
      `checked=${evaluation.checked}`,
      `human=${evaluation.requiresHumanReview ?? false}`,
    ].join(" "),
    evaluation.applicability ? `applicability=${evaluation.applicability.decision}` : null,
    latencyMs,
  );
}

export function runGoldenCase(testCase: GoldenCase): GoldenCaseResult {
  switch (testCase.component) {
    case "document_classification":
      return observeClassification(testCase);
    case "dimension_parse":
      return observeDimension(testCase);
    case "dimension_evidence":
      return observeEvidence(testCase);
    case "rule_outcome":
      return observeRule(testCase);
  }
}

function aggregate(rows: GoldenCaseResult[]): GoldenAggregate {
  const passed = rows.filter((row) => row.passed).length;
  const latency = rows.reduce((total, row) => total + row.latencyMs, 0);
  return {
    cases: rows.length,
    passed,
    failed: rows.length - passed,
    accuracy: roundTo(ratio(passed, rows.length)),
    meanLatencyMs: rows.length === 0 ? 0 : roundTo(latency / rows.length, 3),
  };
}

export function validateGoldenDataset(cases: GoldenCase[]): string[] {
  const issues: string[] = [];
  const ids = new Set<string>();
  for (const entry of cases) {
    if (ids.has(entry.id)) issues.push(`Duplicate case id: ${entry.id}`);
    ids.add(entry.id);
    if (entry.note.trim().length < 10) issues.push(`Case ${entry.id} has no useful note.`);
  }
  for (const split of GOLDEN_SPLITS) {
    if (!cases.some((entry) => entry.split === split)) issues.push(`Split ${split} has no cases.`);
  }
  for (const component of [
    "document_classification",
    "dimension_parse",
    "dimension_evidence",
    "rule_outcome",
  ] as const) {
    if (!cases.some((entry) => entry.component === component)) issues.push(`Component ${component} has no cases.`);
  }
  return issues;
}

export function runGoldenBenchmark(
  generatedAt: string = new Date().toISOString(),
  cases: GoldenCase[] = GOLDEN_CASES,
): GoldenBenchmarkResult {
  const results = cases.map(runGoldenCase);
  const splits = GOLDEN_SPLITS.map((split) => ({
    split,
    ...aggregate(results.filter((row) => row.split === split)),
  }));
  const components = (
    [
      "document_classification",
      "dimension_parse",
      "dimension_evidence",
      "rule_outcome",
    ] as const
  ).map((component) => ({
    component,
    ...aggregate(results.filter((row) => row.component === component)),
  }));
  const componentSplits = components.flatMap((component) =>
    GOLDEN_SPLITS.map((split) => ({
      component: component.component,
      split,
      ...aggregate(
        results.filter((row) => row.component === component.component && row.split === split),
      ),
    })),
  );

  return {
    datasetVersion: GOLDEN_DATASET.version,
    generatedAt,
    runtime: `${process.release.name} ${process.version}`,
    cases: results,
    splits,
    components,
    componentSplits,
    totals: aggregate(results),
    datasetIssues: validateGoldenDataset(cases),
    scope: [
      "Document classification from filename and page text on synthetic inputs.",
      "Explicit dimension parsing with a stated unit; bare numbers, scales, areas, and ratios must be rejected.",
      "Evidence-box location for a dimension line, including split text runs and missing geometry.",
      "Deterministic rule outcomes for a synthetic front-setback rule, including missing and interpretive facts.",
      "No model inference, OCR, PDF layout analysis, retrieval, or real municipal documents are measured.",
    ],
    limitations: [
      "Every case was written in this repository, so a perfect score is a regression signal, not accuracy on real drawings.",
      "The held-out split was not used for tuning, but it is not an independent sample drawn from municipal work.",
      "Rule cases use two synthetic rules; they do not cover the stored rule library or regulatory compilation.",
      "Latency is a single local run on this machine and is not a throughput measurement.",
    ],
  };
}

export interface GoldenGateThresholds {
  minCasesBySplit: Record<GoldenSplit, number>;
  /** Hand-authored deterministic cases must all pass; a lower value hides a regression. */
  minAccuracyBySplit: Record<GoldenSplit, number>;
  minAccuracyByComponent: Record<GoldenComponent, number>;
}

export const GOLDEN_THRESHOLDS: GoldenGateThresholds = {
  minCasesBySplit: { development: 10, validation: 8, regression: 8, held_out: 6 },
  minAccuracyBySplit: { development: 1, validation: 1, regression: 1, held_out: 1 },
  minAccuracyByComponent: {
    document_classification: 1,
    dimension_parse: 1,
    dimension_evidence: 1,
    rule_outcome: 1,
  },
};

export interface GoldenGateDecision {
  passed: boolean;
  reasons: string[];
}

export function evaluateGoldenGate(
  result: GoldenBenchmarkResult,
  thresholds: GoldenGateThresholds = GOLDEN_THRESHOLDS,
): GoldenGateDecision {
  const reasons: string[] = [...result.datasetIssues];

  for (const split of result.splits) {
    const minimum = thresholds.minCasesBySplit[split.split];
    if (split.cases < minimum) {
      reasons.push(`Split ${split.split} has ${split.cases} case(s), below the minimum of ${minimum}.`);
    }
    if (split.accuracy < thresholds.minAccuracyBySplit[split.split]) {
      reasons.push(
        `Split ${split.split} accuracy ${split.accuracy} is below the required ${thresholds.minAccuracyBySplit[split.split]}.`,
      );
    }
  }

  for (const component of result.components) {
    if (component.accuracy < thresholds.minAccuracyByComponent[component.component]) {
      reasons.push(
        `Component ${component.component} accuracy ${component.accuracy} is below the required ${thresholds.minAccuracyByComponent[component.component]}.`,
      );
    }
  }

  return {
    passed: reasons.length === 0,
    reasons: reasons.length === 0 ? ["Every split and component met its threshold."] : reasons,
  };
}
