import { describe, expect, it } from "vitest";
import {
  evaluateCompleteness,
  type ApplicationSnapshot,
  type CompletenessConfiguration,
  type RequirementSource,
} from "./completeness";
import { buildApplicantReadiness, configurationProblemReadiness } from "./readiness";

const SOURCE: RequirementSource = {
  kind: "permit_type_configuration",
  label: "SFR required fields and documents",
  version: "fnv1a64:test",
};

function configuration(overrides: Partial<CompletenessConfiguration> = {}): CompletenessConfiguration {
  return {
    jurisdictionId: "mun_test",
    permitTypeCode: "SFR",
    configurationVersion: "fnv1a64:test",
    source: SOURCE,
    fields: [
      { key: "relationship", label: "Relationship to the property", required: true, source: SOURCE },
      { key: "stories", label: "Number of stories", required: true, source: SOURCE },
      {
        key: "contractor_license",
        label: "Contractor licence number",
        required: false,
        requiredWhen: { op: "equals", field: "relationship", value: "contractor" },
        source: SOURCE,
      },
    ],
    documents: [
      {
        key: "document:site_plan",
        label: "site plan",
        categories: ["site_plan"],
        requiresProcessed: true,
        source: SOURCE,
      },
    ],
    consistencyChecks: [],
    unsupportedChecks: [],
    ...overrides,
  };
}

function snapshot(overrides: Partial<ApplicationSnapshot> = {}): ApplicationSnapshot {
  return {
    permitTypeCode: "SFR",
    asOf: "2026-12-09",
    answers: { relationship: "owner", stories: "2" },
    documents: [{ category: "site_plan", processingStatus: "ready", version: 1, superseded: false }],
    facts: [],
    ...overrides,
  };
}

function evaluate(overrides: { configuration?: Partial<CompletenessConfiguration>; snapshot?: Partial<ApplicationSnapshot> } = {}) {
  return evaluateCompleteness({
    configuration: configuration(overrides.configuration),
    snapshot: snapshot(overrides.snapshot),
  });
}

describe("buildApplicantReadiness", () => {
  it("marks a complete configured checklist as ready without calling it compliant", () => {
    const readiness = buildApplicantReadiness(evaluate());

    expect(readiness.overall).toBe("ready_to_submit");
    expect(readiness.items.map((item) => item.status)).toContain("ready");
    expect(readiness.counts.missingInformation).toBe(0);
    expect(readiness.summary).toContain("Staff will check");
    expect(readiness.disclaimer).toContain("not an approval");
    expect(readiness.inputsFingerprint).toMatch(/^fnv1a64:/);
  });

  it("turns a missing field and a missing document into one action each", () => {
    const readiness = buildApplicantReadiness(
      evaluate({
        snapshot: {
          answers: { relationship: "owner" },
          documents: [],
        },
      }),
    );

    expect(readiness.overall).toBe("missing_information");
    expect(readiness.counts.missingInformation).toBe(2);
    const stories = readiness.items.find((item) => item.key === "field:stories");
    const sitePlan = readiness.items.find((item) => item.key === "document:site_plan");
    expect(stories?.status).toBe("missing_information");
    expect(stories?.action).toBe("Go back and answer this question.");
    expect(sitePlan?.status).toBe("missing_information");
    expect(sitePlan?.action).toContain("Upload");
    expect(sitePlan?.sourceLabel).toBe(SOURCE.label);
  });

  it("asks for clarification when a document has not finished processing", () => {
    const readiness = buildApplicantReadiness(
      evaluate({
        snapshot: {
          documents: [{ category: "site_plan", processingStatus: "queued", version: 1, superseded: false }],
        },
      }),
    );

    expect(readiness.overall).toBe("manual_verification");
    const item = readiness.items.find((entry) => entry.key === "document:site_plan");
    expect(item?.status).toBe("manual_verification");
    expect(item?.action).toContain("upload a clearer copy");
    expect(item?.action).toContain("processing failed");
  });

  it("asks for clarification when the application and a document disagree", () => {
    const readiness = buildApplicantReadiness(
      evaluate({
        configuration: {
          consistencyChecks: [
            {
              key: "consistency:stories",
              label: "Stories on the application and plan",
              answerField: "stories",
              documentFactKey: "stories",
              mode: "number",
              tolerance: 0,
              source: SOURCE,
            },
          ],
        },
        snapshot: {
          facts: [{ key: "stories", value: 3, unit: "count", documentId: "doc-1", page: 1 }],
        },
      }),
    );

    expect(readiness.overall).toBe("needs_clarification");
    const item = readiness.items.find((entry) => entry.key === "consistency:stories");
    expect(item?.status).toBe("needs_clarification");
    expect(item?.detail).toContain("2");
    expect(item?.detail).toContain("3");
    expect(item?.action).toContain("Correct the value that is wrong");
  });

  it("does not treat an absent controlling answer as not applicable", () => {
    const readiness = buildApplicantReadiness(
      evaluate({
        snapshot: { answers: { relationship: "contractor" } },
      }),
    );

    expect(readiness.overall).toBe("missing_information");
    const license = readiness.items.find((item) => item.key === "field:contractor_license");
    expect(license?.status).toBe("missing_information");
  });

  it("lists an unsupported check without blocking a ready submission", () => {
    const readiness = buildApplicantReadiness(
      evaluate({
        configuration: {
          unsupportedChecks: [{ label: "Structural engineering", reason: "No engineering review is performed." }],
        },
      }),
    );

    expect(readiness.overall).toBe("ready_to_submit");
    expect(readiness.counts.unsupported).toBe(1);
    const item = readiness.items.find((entry) => entry.status === "unsupported");
    expect(item?.label).toBe("Structural engineering");
    expect(item?.action).toBeNull();
  });

  it("reports a configuration defect as a municipality problem, not an applicant problem", () => {
    const readiness = buildApplicantReadiness(
      evaluate({
        configuration: {
          documents: [{ key: "document:broken", label: "Broken", categories: [], source: SOURCE }],
        },
      }),
    );

    expect(readiness.overall).toBe("configuration_problem");
    expect(readiness.counts.configurationProblems).toBe(1);
    expect(readiness.items[0]?.action).toContain("Contact the municipality");
  });

  it("produces a safe readiness result when the configuration cannot be read at all", () => {
    const readiness = configurationProblemReadiness("The form configuration is not valid.");

    expect(readiness.overall).toBe("configuration_problem");
    expect(readiness.inputsFingerprint).toBeNull();
    expect(readiness.items[0]?.action).toContain("still submit");
  });
});
