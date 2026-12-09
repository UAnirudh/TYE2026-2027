import { describe, expect, it } from "vitest";
import {
  evaluateCompleteness,
  type ApplicationDocumentSnapshot,
  type ApplicationSnapshot,
  type CompletenessConfiguration,
  type ExtractedFactSnapshot,
  type RequirementSource,
} from "./completeness";

/**
 * Synthetic labelled benchmark for the deterministic completeness engine.
 *
 * This measures whether the engine reports the gaps that a person labelled in
 * advance. It does NOT measure real-world accuracy: every case is written by
 * hand, the configuration is fixed, and the labels come from the same
 * specification as the implementation. It is a regression and precision check,
 * not a held-out evaluation on municipal records.
 */

const SOURCE: RequirementSource = {
  kind: "permit_type_configuration",
  label: "SFR required fields and documents",
  version: "fnv1a64:benchmark",
};

const CONFIGURATION: CompletenessConfiguration = {
  jurisdictionId: "mun_benchmark",
  permitTypeCode: "SFR",
  configurationVersion: "fnv1a64:benchmark",
  source: SOURCE,
  fields: [
    {
      key: "relationship",
      label: "Relationship to the property",
      required: true,
      acceptedValues: ["owner", "contractor", "agent"],
      source: SOURCE,
    },
    { key: "stories", label: "Number of stories", required: true, source: SOURCE },
    { key: "area", label: "Proposed area", required: true, unit: "sq ft", source: SOURCE },
    {
      key: "license",
      label: "Contractor licence number",
      required: false,
      requiredWhen: { op: "equals", field: "relationship", value: "contractor" },
      source: SOURCE,
    },
    { key: "notes", label: "Notes", required: false, source: SOURCE },
  ],
  documents: [
    { key: "document:site_plan", label: "site plan", categories: ["site_plan"], requiresProcessed: true, source: SOURCE },
    {
      key: "document:energy",
      label: "energy documentation",
      categories: ["energy_documentation"],
      requiresProcessed: true,
      source: SOURCE,
    },
  ],
  consistencyChecks: [
    {
      key: "consistency:area",
      label: "Area on the application and plan",
      answerField: "area",
      documentFactKey: "area",
      mode: "number",
      unit: "sq ft",
      tolerance: 0,
      source: SOURCE,
    },
  ],
  unsupportedChecks: [],
};

interface Case {
  name: string;
  answers: ApplicationSnapshot["answers"];
  documents: ApplicationDocumentSnapshot[];
  facts?: ExtractedFactSnapshot[];
  expected: string[];
}

const READY_DOCS: ApplicationDocumentSnapshot[] = [
  { category: "site_plan", processingStatus: "ready", version: 1, superseded: false },
  { category: "energy_documentation", processingStatus: "ready", version: 1, superseded: false },
];

function facts(value: number, unit = "sqft"): ExtractedFactSnapshot[] {
  return [{ key: "area", value, unit, documentId: "doc-site", page: 1 }];
}

const CASES: Case[] = [
  {
    name: "all configured requirements present",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: [],
  },
  {
    name: "required field absent",
    answers: { relationship: "owner", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: ["field:stories"],
  },
  {
    name: "conditional field absent for a contractor",
    answers: { relationship: "contractor", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: ["field:license"],
  },
  {
    name: "conditional field present for a contractor",
    answers: { relationship: "contractor", license: "CCB-1", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: [],
  },
  {
    name: "absent controlling answer leaves the condition unresolved",
    answers: { stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: ["field:relationship", "field:license"],
  },
  {
    name: "required document absent",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: [READY_DOCS[1]],
    facts: facts(2000),
    expected: ["document:site_plan"],
  },
  {
    name: "only a superseded version is on file",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: [
      { category: "site_plan", processingStatus: "ready", version: 1, superseded: true },
      READY_DOCS[1],
    ],
    facts: facts(2000),
    expected: ["document:site_plan"],
  },
  {
    name: "document still queued",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: [{ category: "site_plan", processingStatus: "queued", version: 1, superseded: false }, READY_DOCS[1]],
    facts: facts(2000),
    expected: ["document:site_plan"],
  },
  {
    name: "document processing failed",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: [READY_DOCS[0], { category: "energy_documentation", processingStatus: "failed", version: 1, superseded: false }],
    facts: facts(2000),
    expected: ["document:energy"],
  },
  {
    name: "declared area disagrees with the plan",
    answers: { relationship: "owner", stories: "2", area: "2200" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: ["consistency:area"],
  },
  {
    name: "equivalent unit spelling agrees",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000, "square feet"),
    expected: [],
  },
  {
    name: "incompatible units are not compared",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000, "m"),
    expected: [],
  },
  {
    name: "no extracted counterpart is not an inconsistency",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    expected: [],
  },
  {
    name: "answer outside the accepted set",
    answers: { relationship: "tenant", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: ["field:relationship"],
  },
  {
    name: "optional field absent is not a gap",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: facts(2000),
    expected: [],
  },
  {
    name: "field, document, and consistency gaps together",
    answers: { relationship: "owner", area: "2200" },
    documents: [READY_DOCS[1]],
    facts: facts(2000),
    expected: ["field:stories", "document:site_plan", "consistency:area"],
  },
  {
    name: "duplicate facts disagree and are not resolved by order",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: [facts(2000)[0], { key: "area", value: 2200, unit: "sqft", documentId: "doc-other", page: 2 }],
    expected: ["consistency:area"],
  },
  {
    name: "duplicate facts agree",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: READY_DOCS,
    facts: [facts(2000)[0], { key: "area", value: 2000, unit: "sq ft", documentId: "doc-other", page: 2 }],
    expected: [],
  },
  {
    name: "contractor with licence, missing field, and queued plan",
    answers: { relationship: "contractor", license: "CCB-1", area: "2000" },
    documents: [{ category: "site_plan", processingStatus: "queued", version: 1, superseded: false }, READY_DOCS[1]],
    facts: facts(2000),
    expected: ["field:stories", "document:site_plan"],
  },
  {
    name: "an unrelated extra document does not create a gap",
    answers: { relationship: "owner", stories: "2", area: "2000" },
    documents: [...READY_DOCS, { category: "structural_drawing", processingStatus: "ready", version: 1, superseded: false }],
    facts: facts(2000),
    expected: [],
  },
];

function detectedGaps(snapshot: ApplicationSnapshot): string[] {
  const report = evaluateCompleteness({ configuration: CONFIGURATION, snapshot });
  return [
    ...report.missingFields.map((item) => `field:${item.requirementKey}`),
    ...report.missingDocuments.map((item) => item.requirementKey),
    ...report.invalidValues.map((item) => `field:${item.requirementKey}`),
    ...report.undeterminedRequirements.map((item) =>
      item.kind === "field" ? `field:${item.requirementKey}` : item.requirementKey,
    ),
    ...report.potentialInconsistencies.map((item) => item.requirementKey),
  ].sort();
}

describe("completeness synthetic benchmark", () => {
  it("reports every labelled gap and no unlabelled gap", () => {
    let truePositive = 0;
    let falsePositive = 0;
    let falseNegative = 0;
    let labelled = 0;

    for (const benchmarkCase of CASES) {
      const actual = detectedGaps({
        permitTypeCode: "SFR",
        asOf: "2026-12-09",
        answers: benchmarkCase.answers,
        documents: benchmarkCase.documents,
        facts: benchmarkCase.facts ?? [],
      });
      const expected = [...benchmarkCase.expected].sort();
      labelled += expected.length;

      const hits = actual.filter((key) => expected.includes(key)).length;
      truePositive += hits;
      falsePositive += actual.length - hits;
      falseNegative += expected.length - hits;

      expect(actual, benchmarkCase.name).toEqual(expected);
    }

    const precision = truePositive / Math.max(1, truePositive + falsePositive);
    const recall = truePositive / Math.max(1, truePositive + falseNegative);

    // These are synthetic labels, not municipal ground truth. A perfect score
    // says the implementation matches its specification on these 20 cases.
    expect({ precision, recall, labelled, cases: CASES.length }).toEqual({
      precision: 1,
      recall: 1,
      labelled,
      cases: 20,
    });
    expect(labelled).toBeGreaterThanOrEqual(16);
  });
});
