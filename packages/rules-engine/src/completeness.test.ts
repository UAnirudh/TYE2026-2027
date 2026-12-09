import { describe, expect, it } from "vitest";
import {
  canonicalJson,
  evaluateCompleteness,
  evaluateCondition,
  fingerprint,
  type ApplicationFieldRequirement,
  type ApplicationSnapshot,
  type CompletenessCondition,
  type CompletenessConfiguration,
  type RequirementSource,
} from "./completeness";

const SOURCE: RequirementSource = {
  kind: "permit_type_configuration",
  label: "Test permit type configuration",
  version: "config-v1",
};

function configuration(overrides: Partial<CompletenessConfiguration> = {}): CompletenessConfiguration {
  return {
    jurisdictionId: "juri_test",
    permitTypeCode: "SFR",
    configurationVersion: "config-v1",
    source: SOURCE,
    fields: [],
    documents: [],
    unsupportedChecks: [],
    ...overrides,
  };
}

function snapshot(overrides: Partial<ApplicationSnapshot> = {}): ApplicationSnapshot {
  return {
    permitTypeCode: "SFR",
    asOf: "2026-12-09T12:00:00.000Z",
    answers: {},
    documents: [],
    facts: [],
    ...overrides,
  };
}

function field(key: string, overrides: Partial<ApplicationFieldRequirement> = {}): ApplicationFieldRequirement {
  return {
    key,
    label: key.replace(/_/g, " "),
    required: true,
    source: SOURCE,
    ...overrides,
  };
}

describe("evaluateCondition", () => {
  const answers = {
    relationship: "contractor",
    stories: 2,
    project_type: "addition",
    owner_occupied: true,
    notes: "",
  };

  it("returns unknown, not false, when the controlling answer is absent", () => {
    expect(evaluateCondition({ op: "equals", field: "missing", value: "x" }, answers)).toBe("unknown");
    expect(evaluateCondition({ op: "not_equals", field: "missing", value: "x" }, answers)).toBe("unknown");
    expect(evaluateCondition({ op: "less_than", field: "missing", value: 3 }, answers)).toBe("unknown");
  });

  it("compares text case-insensitively and numbers numerically", () => {
    expect(evaluateCondition({ op: "equals", field: "relationship", value: "Contractor" }, answers)).toBe("true");
    expect(evaluateCondition({ op: "greater_or_equal", field: "stories", value: 2 }, answers)).toBe("true");
    expect(evaluateCondition({ op: "less_than", field: "stories", value: 2 }, answers)).toBe("false");
  });

  it("evaluates lists and boolean states", () => {
    expect(evaluateCondition({ op: "in", field: "project_type", values: ["addition", "new"] }, answers)).toBe("true");
    expect(evaluateCondition({ op: "not_in", field: "project_type", values: ["addition"] }, answers)).toBe("false");
    expect(evaluateCondition({ op: "is_true", field: "owner_occupied" }, answers)).toBe("true");
    expect(evaluateCondition({ op: "is_false", field: "owner_occupied" }, answers)).toBe("false");
  });

  it("treats blank strings as absent", () => {
    expect(evaluateCondition({ op: "present", field: "notes" }, answers)).toBe("false");
    expect(evaluateCondition({ op: "absent", field: "notes" }, answers)).toBe("true");
  });

  it("composes all, any, and not with three-valued logic", () => {
    const all: CompletenessCondition = {
      op: "all",
      conditions: [
        { op: "equals", field: "relationship", value: "contractor" },
        { op: "equals", field: "missing", value: "x" },
      ],
    };
    const any: CompletenessCondition = {
      op: "any",
      conditions: [
        { op: "equals", field: "relationship", value: "contractor" },
        { op: "equals", field: "missing", value: "x" },
      ],
    };
    expect(evaluateCondition(all, answers)).toBe("unknown");
    expect(evaluateCondition(any, answers)).toBe("true");
    expect(evaluateCondition({ op: "not", condition: all }, answers)).toBe("unknown");
  });
});

describe("evaluateCompleteness", () => {
  it("reports a complete submission when every configured requirement is present", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("stories")],
        documents: [{ key: "site_plan", label: "Site plan", categories: ["site_plan"], source: SOURCE }],
      }),
      snapshot: snapshot({
        answers: { stories: 2 },
        documents: [{ id: "doc_1", category: "site_plan", processingStatus: "ready", version: 1, superseded: false }],
      }),
    });

    expect(report.outcome).toBe("complete");
    expect(report.requirementsTotal).toBe(2);
    expect(report.requirementsSatisfied).toBe(2);
    expect(report.requirementsUndetermined).toBe(0);
    expect(report.disclaimer).toContain("Completeness is not compliance");
    // Even a clean check keeps the human-verification statement.
    expect(report.requiredHumanVerification).toHaveLength(1);
  });

  it("lists a missing required field and does not call the application complete", () => {
    const report = evaluateCompleteness({
      configuration: configuration({ fields: [field("stories")] }),
      snapshot: snapshot({ answers: {} }),
    });

    expect(report.outcome).toBe("incomplete");
    expect(report.missingFields).toHaveLength(1);
    expect(report.missingFields[0]?.requirementKey).toBe("stories");
    expect(report.requirementsSatisfied).toBe(0);
  });

  it("does not require an optional field that is absent", () => {
    const report = evaluateCompleteness({
      configuration: configuration({ fields: [field("contractor_license", { required: false })] }),
      snapshot: snapshot({ answers: {} }),
    });

    expect(report.outcome).toBe("complete");
    expect(report.missingFields).toHaveLength(0);
  });

  it("reports a missing required document", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        documents: [{ key: "site_plan", label: "Site plan", categories: ["site_plan"], source: SOURCE }],
      }),
      snapshot: snapshot({ documents: [] }),
    });

    expect(report.outcome).toBe("incomplete");
    expect(report.missingDocuments[0]?.status).toBe("missing");
    expect(report.requiredHumanVerification.some((line) => line.includes("Site plan"))).toBe(true);
  });

  it("accepts any one category from a configured alternative", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        documents: [
          { key: "drawing", label: "Plan drawing", categories: ["floor_plan", "site_plan"], source: SOURCE },
        ],
      }),
      snapshot: snapshot({
        documents: [{ id: "doc_1", category: "floor_plan", processingStatus: "ready", version: 2, superseded: false }],
      }),
    });

    expect(report.outcome).toBe("complete");
    expect(report.missingDocuments).toHaveLength(0);
  });

  it("does not treat an unprocessed document as available", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        documents: [{ key: "site_plan", label: "Site plan", categories: ["site_plan"], source: SOURCE }],
      }),
      snapshot: snapshot({
        documents: [{ id: "doc_1", category: "site_plan", processingStatus: "queued", version: 1, superseded: false }],
      }),
    });

    expect(report.outcome).toBe("needs_human_review");
    expect(report.missingDocuments).toHaveLength(0);
    expect(report.undeterminedRequirements[0]?.status).toBe("not_processed");
  });

  it("does not accept a superseded version", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        documents: [{ key: "site_plan", label: "Site plan", categories: ["site_plan"], source: SOURCE }],
      }),
      snapshot: snapshot({
        documents: [{ id: "doc_old", category: "site_plan", processingStatus: "ready", version: 1, superseded: true }],
      }),
    });

    expect(report.missingDocuments[0]?.status).toBe("superseded_only");
    expect(report.outcome).toBe("incomplete");
  });

  it("drops a conditional requirement only when its condition is explicitly false", () => {
    const condition: CompletenessCondition = { op: "equals", field: "relationship", value: "contractor" };
    const config = configuration({
      fields: [field("contractor_license", { requiredWhen: condition })],
    });

    const owner = evaluateCompleteness({ configuration: config, snapshot: snapshot({ answers: { relationship: "owner" } }) });
    const contractor = evaluateCompleteness({
      configuration: config,
      snapshot: snapshot({ answers: { relationship: "contractor" } }),
    });

    expect(owner.requirementsNotApplicable).toBe(1);
    expect(owner.missingFields).toHaveLength(0);
    expect(contractor.missingFields).toHaveLength(1);
  });

  it("matches a numeric condition against a numeric answer stored as text", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [
          field("permit_count", {
            requiredWhen: { op: "equals", field: "kind", value: 2 },
          }),
        ],
      }),
      snapshot: snapshot({ answers: { kind: "2.0" } }),
    });

    // If the condition were compared as text, "2.0" would not equal 2 and the
    // requirement would be silently dropped as not applicable.
    expect(report.requirementsApplicable).toBe(1);
    expect(report.requirementsNotApplicable).toBe(0);
    expect(report.missingFields).toHaveLength(1);
  });

  it("marks a conditional requirement undetermined when its controlling answer is absent", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [
          field("contractor_license", {
            requiredWhen: { op: "equals", field: "relationship", value: "contractor" },
          }),
        ],
      }),
      snapshot: snapshot({ answers: {} }),
    });

    expect(report.outcome).toBe("needs_human_review");
    expect(report.requirementsUndetermined).toBe(1);
    expect(report.undeterminedRequirements[0]?.detail).toContain("depends on an answer that is not present");
    expect(report.missingFields).toHaveLength(0);
  });

  it("records a configured value outside the accepted list", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("relationship", { acceptedValues: ["owner", "contractor", "agent"] })],
      }),
      snapshot: snapshot({ answers: { relationship: "architect" } }),
    });

    expect(report.outcome).toBe("incomplete");
    expect(report.invalidValues[0]?.status).toBe("invalid_value");
    expect(report.invalidValues[0]?.detail).toContain("architect");
  });

  it("excludes a requirement outside its effective window and records why", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("energy_insulation", { effectiveFrom: "2027-01-01" })],
      }),
      snapshot: snapshot({ answers: {} }),
    });

    expect(report.notInForce).toHaveLength(1);
    expect(report.requirementsNotApplicable).toBe(1);
    expect(report.missingFields).toHaveLength(0);
    expect(report.outcome).toBe("complete");
  });

  it("includes a requirement on its effective start date", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("energy_insulation", { effectiveFrom: "2026-12-09" })],
      }),
      snapshot: snapshot({ answers: {} }),
    });

    expect(report.missingFields).toHaveLength(1);
  });

  it("reports disagreement between an answer and a document fact without choosing a value", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "area_matches",
            label: "Building area",
            answerField: "proposed_building_area_sqft",
            documentFactKey: "proposed_building_area_sqft",
            unit: "sqft",
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({
        answers: { proposed_building_area_sqft: 2200 },
        facts: [
          {
            key: "proposed_building_area_sqft",
            value: 2000,
            unit: "sqft",
            documentId: "doc_1",
            page: 2,
          },
        ],
      }),
    });

    expect(report.outcome).toBe("needs_human_review");
    expect(report.potentialInconsistencies).toHaveLength(1);
    expect(report.potentialInconsistencies[0]?.detail).toContain("2200");
    expect(report.potentialInconsistencies[0]?.detail).toContain("2000");
    expect(report.potentialInconsistencies[0]?.detail).toContain("Both values were preserved");
  });

  it("accepts a numeric difference inside the configured tolerance", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "height_matches",
            label: "Building height",
            answerField: "building_height_ft",
            documentFactKey: "building_height_ft",
            tolerance: 0.5,
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({
        answers: { building_height_ft: 28 },
        facts: [{ key: "building_height_ft", value: 28.25, unit: "ft", documentId: "doc_1" }],
      }),
    });

    expect(report.potentialInconsistencies).toHaveLength(0);
    expect(report.outcome).toBe("complete");
  });

  it("records duplicate document facts with different values instead of choosing one by order", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "area_matches",
            label: "Building area",
            answerField: "proposed_building_area_sqft",
            documentFactKey: "proposed_building_area_sqft",
            unit: "sqft",
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({
        answers: { proposed_building_area_sqft: 2000 },
        facts: [
          { key: "proposed_building_area_sqft", value: 2000, unit: "sqft", documentId: "doc_a" },
          { key: "proposed_building_area_sqft", value: 2200, unit: "sqft", documentId: "doc_b" },
        ],
      }),
    });

    expect(report.outcome).toBe("needs_human_review");
    expect(report.potentialInconsistencies).toHaveLength(1);
    expect(report.potentialInconsistencies[0]?.detail).toContain("different values");
    expect(report.potentialInconsistencies[0]?.detail).toContain("2000");
    expect(report.potentialInconsistencies[0]?.detail).toContain("2200");
    expect(report.potentialInconsistencies[0]?.detail).toContain("not resolved by order");
  });

  it("accepts duplicate facts that state the same value", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "area_matches",
            label: "Building area",
            answerField: "proposed_building_area_sqft",
            documentFactKey: "proposed_building_area_sqft",
            unit: "sqft",
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({
        answers: { proposed_building_area_sqft: 2000 },
        facts: [
          { key: "proposed_building_area_sqft", value: 2000, unit: "sqft", documentId: "doc_a" },
          { key: "proposed_building_area_sqft", value: 2000, unit: "sqft", documentId: "doc_b" },
        ],
      }),
    });

    expect(report.outcome).toBe("complete");
    expect(report.potentialInconsistencies).toHaveLength(0);
  });

  it("records a comparison it could not perform instead of claiming consistency", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "area_matches",
            label: "Building area",
            answerField: "proposed_building_area_sqft",
            documentFactKey: "proposed_building_area_sqft",
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({ answers: { proposed_building_area_sqft: 2000 }, facts: [] }),
    });

    expect(report.consistencyNotEvaluated).toHaveLength(1);
    expect(report.outcome).toBe("needs_human_review");
    expect(report.potentialInconsistencies).toHaveLength(0);
  });

  it("does not compare values stated in different units", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "height_matches",
            label: "Building height",
            answerField: "building_height_ft",
            documentFactKey: "building_height_ft",
            unit: "ft",
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({
        answers: { building_height_ft: 28 },
        facts: [{ key: "building_height_ft", value: 8.5, unit: "m", documentId: "doc_1" }],
      }),
    });

    expect(report.consistencyNotEvaluated[0]).toContain("uses ft");
    expect(report.potentialInconsistencies).toHaveLength(0);
  });

  it("treats the same unit written differently as comparable", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        consistencyChecks: [
          {
            key: "area_matches",
            label: "Building area",
            answerField: "proposed_building_area_sqft",
            documentFactKey: "proposed_building_area_sqft",
            unit: "sq ft",
            source: SOURCE,
          },
        ],
      }),
      snapshot: snapshot({
        answers: { proposed_building_area_sqft: 2000 },
        facts: [{ key: "proposed_building_area_sqft", value: 2000, unit: "sqft", documentId: "doc_1" }],
      }),
    });

    expect(report.consistencyNotEvaluated).toHaveLength(0);
    expect(report.potentialInconsistencies).toHaveLength(0);
  });

  it("refuses an empty configuration instead of reporting a meaningless complete", () => {
    const report = evaluateCompleteness({
      configuration: configuration({ fields: [], documents: [] }),
      snapshot: snapshot(),
    });

    expect(report.outcome).toBe("configuration_invalid");
    expect(report.configurationIssues[0]?.code).toBe("empty_configuration");
    expect(report.requirementsTotal).toBe(0);
  });

  it("does not treat a failed document as available", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        documents: [{ key: "site_plan", label: "Site plan", categories: ["site_plan"], source: SOURCE }],
      }),
      snapshot: snapshot({
        documents: [{ id: "doc_1", category: "site_plan", processingStatus: "failed", version: 1, superseded: false }],
      }),
    });

    expect(report.outcome).toBe("needs_human_review");
    expect(report.undeterminedRequirements[0]?.status).toBe("not_processed");
  });

  it("refuses a configuration with duplicate requirement keys", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("stories"), field("stories")],
      }),
      snapshot: snapshot({ answers: { stories: 2 } }),
    });

    expect(report.outcome).toBe("configuration_invalid");
    expect(report.configurationIssues[0]?.code).toBe("duplicate_field_requirement");
  });

  it("refuses a document requirement with no accepted category", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        documents: [{ key: "site_plan", label: "Site plan", categories: [], source: SOURCE }],
      }),
      snapshot: snapshot(),
    });

    expect(report.outcome).toBe("configuration_invalid");
    expect(report.configurationIssues[0]?.code).toBe("invalid_document_requirement");
  });

  it("refuses an empty compound condition", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("stories", { requiredWhen: { op: "all", conditions: [] } })],
      }),
      snapshot: snapshot({ answers: { stories: 2 } }),
    });

    expect(report.outcome).toBe("configuration_invalid");
    expect(report.configurationIssues[0]?.code).toBe("invalid_condition");
  });

  it("keeps unsupported checks explicit", () => {
    const report = evaluateCompleteness({
      configuration: configuration({
        unsupportedChecks: [
          { label: "Structural load calculations", reason: "Requires a licensed engineer." },
        ],
      }),
      snapshot: snapshot(),
    });

    expect(report.unsupportedChecks).toEqual([
      { label: "Structural load calculations", reason: "Requires a licensed engineer." },
    ]);
  });

  it("produces the same fingerprint for reordered input and a different one for changed values", () => {
    const left = evaluateCompleteness({
      configuration: configuration({
        fields: [field("stories"), field("bedrooms")],
      }),
      snapshot: snapshot({ answers: { stories: 2, bedrooms: 3 } }),
    });
    const right = evaluateCompleteness({
      configuration: configuration({
        fields: [field("bedrooms"), field("stories")],
      }),
      snapshot: snapshot({ answers: { bedrooms: 3, stories: 2 } }),
    });
    const changed = evaluateCompleteness({
      configuration: configuration({
        fields: [field("stories"), field("bedrooms")],
      }),
      snapshot: snapshot({ answers: { stories: 2, bedrooms: 4 } }),
    });

    expect(left.inputsFingerprint).toBe(right.inputsFingerprint);
    expect(changed.inputsFingerprint).not.toBe(left.inputsFingerprint);
    expect(left.inputsFingerprint).toMatch(/^fnv1a64:[0-9a-f]{16}$/);
  });

  it("fingerprints reordered documents and facts identically", () => {
    const config = configuration({
      documents: [{ key: "site_plan", label: "Site plan", categories: ["site_plan"], source: SOURCE }],
      consistencyChecks: [
        {
          key: "area_matches",
          label: "Building area",
          answerField: "proposed_building_area_sqft",
          documentFactKey: "proposed_building_area_sqft",
          unit: "sqft",
          source: SOURCE,
        },
      ],
    });
    const documents = [
      { id: "doc_a", category: "site_plan", processingStatus: "ready" as const, version: 1, superseded: false },
      { id: "doc_b", category: "floor_plan", processingStatus: "ready" as const, version: 1, superseded: false },
    ];
    const facts = [
      { key: "proposed_building_area_sqft", value: 2000, unit: "sqft", documentId: "doc_a" },
      { key: "proposed_building_area_sqft", value: 2200, unit: "sqft", documentId: "doc_b" },
    ];
    const left = evaluateCompleteness({
      configuration: config,
      snapshot: snapshot({ answers: { proposed_building_area_sqft: 2000 }, documents, facts }),
    });
    const right = evaluateCompleteness({
      configuration: config,
      snapshot: snapshot({
        answers: { proposed_building_area_sqft: 2000 },
        documents: [...documents].reverse(),
        facts: [...facts].reverse(),
      }),
    });

    expect(left.inputsFingerprint).toBe(right.inputsFingerprint);
    expect(left.outcome).toBe("needs_human_review");
    expect(right.outcome).toBe("needs_human_review");
  });

  it("lists every distinct source used by the report", () => {
    const regulatory: RequirementSource = {
      kind: "regulatory_requirement",
      label: "Illustrative zoning code",
      version: "2024 edition",
      citation: { sectionNo: "14.20.030", text: "A site plan is required.", sourceUrl: null },
    };
    const report = evaluateCompleteness({
      configuration: configuration({
        fields: [field("stories")],
        documents: [
          { key: "site_plan", label: "Site plan", categories: ["site_plan"], source: regulatory },
        ],
      }),
      snapshot: snapshot({ answers: { stories: 2 } }),
    });

    expect(report.sourceReferences).toHaveLength(2);
    expect(report.sourceReferences.some((source) => source.citation?.sectionNo === "14.20.030")).toBe(true);
  });
});

describe("canonical helpers", () => {
  it("sorts object keys but preserves array order", () => {
    expect(canonicalJson({ b: 1, a: [2, 1] })).toBe('{"a":[2,1],"b":1}');
  });

  it("fingerprints equal values equally regardless of key order", () => {
    expect(fingerprint({ a: 1, b: 2 })).toBe(fingerprint({ b: 2, a: 1 }));
  });
});
