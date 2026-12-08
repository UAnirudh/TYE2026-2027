import { describe, expect, it } from "vitest";
import { assessApplicability } from "./applicability";
import { evaluateRule, factsFromValues } from "./evaluate";
import { buildFindingTrace, serializeTrace, summariseTrace } from "./trace";
import type { ComplianceRule, FactMap } from "./types";

function setbackRule(overrides: Partial<ComplianceRule> = {}): ComplianceRule {
  return {
    key: "ZONE-FRONT-SETBACK",
    name: "Front setback",
    description: "Structures must be set back at least 10 ft.",
    category: "zoning",
    severity: "high",
    requirementKey: "front_setback",
    citationHint: "CLC 18.14.030(A)",
    version: 3,
    logic: {
      appliesWhen: [{ fact: "project.zoning", op: "in", value: ["R-1", "R-2"] }],
      requires: ["doc.front_setback_ft"],
      all: [{ fact: "doc.front_setback_ft", op: "gte", value: 10, label: "Front setback" }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "The front setback of {doc.front_setback_ft} meets the 10 ft minimum.",
      failMessage: "The front setback of {doc.front_setback_ft} is below the 10 ft minimum.",
    },
    ...overrides,
  };
}

describe("assertive applicability (regression: missing fact was silently not-applicable)", () => {
  it("abstains instead of declaring a rule not applicable when the zone is unknown", () => {
    const result = evaluateRule(setbackRule(), factsFromValues({ "doc.front_setback_ft": 6 }));
    expect(result.outcome).toBe("unable_to_determine");
    expect(result.checked).toBe(false);
    expect(result.applicability?.decision).toBe("potentially_applicable");
    expect(result.requiresHumanReview).toBe(true);
    expect(result.skippedReason).toMatch(/project\.zoning/);
  });

  it("still marks a definitively out-of-scope project not applicable", () => {
    const result = evaluateRule(
      setbackRule(),
      factsFromValues({ "project.zoning": "IND", "doc.front_setback_ft": 6 }),
    );
    expect(result.outcome).toBe("not_applicable");
    expect(result.applicability?.decision).toBe("not_applicable");
  });

  it("evaluates normally when applicability is established", () => {
    const result = evaluateRule(
      setbackRule(),
      factsFromValues({ "project.zoning": "R-1", "doc.front_setback_ft": 6 }),
    );
    expect(result.outcome).toBe("potential_noncompliance");
    expect(result.applicability?.decision).toBe("applicable");
    expect(result.checked).toBe(true);
  });

  it("routes an interpretive applicability condition to a human", () => {
    const historic = setbackRule({
      logic: {
        appliesWhen: [
          { fact: "project.zoning", op: "eq", value: "R-1" },
          { fact: "property.historic", op: "eq", value: true, interpretive: true, label: "Historic district" },
        ],
        requires: ["doc.front_setback_ft"],
        all: [{ fact: "doc.front_setback_ft", op: "gte", value: 10 }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "Meets the standard.",
        failMessage: "Below the standard.",
      },
    });
    const result = evaluateRule(
      historic,
      factsFromValues({ "project.zoning": "R-1", "property.historic": true, "doc.front_setback_ft": 12 }),
    );
    expect(result.outcome).toBe("unable_to_determine");
    expect(result.requiresHumanReview).toBe(true);
    expect(result.applicability?.decision).toBe("requires_human_interpretation");
  });

  it("keeps applicability separate from compliance for a passed check", () => {
    const assessment = assessApplicability(
      { key: "R", appliesWhen: [{ fact: "project.zoning", op: "in", value: ["R-1"] }] },
      factsFromValues({ "project.zoning": "R-1" }),
    );
    expect(assessment.decision).toBe("applicable");
    expect(assessment.requiresHumanReview).toBe(false);
  });
});

describe("regulatory reasoning trace", () => {
  const facts: FactMap = {
    "project.zoning": {
      key: "project.zoning",
      label: "Zoning district",
      value: "R-1",
      source: "property",
    },
    "doc.front_setback_ft": {
      key: "doc.front_setback_ft",
      label: "Front setback",
      value: 3,
      unit: "ft",
      source: "document",
      documentId: "doc_1",
      documentVersionId: "ver_1",
      pageNo: 2,
      evidenceExcerpt: "FRONT SETBACK 3'-0\"",
      confidence: "extracted",
    },
  };

  it("records the fact, the threshold, and an abstention-free disposition", () => {
    const rule = setbackRule();
    const evaluation = evaluateRule(rule, facts);
    const trace = buildFindingTrace({
      rule,
      evaluation,
      facts,
      jurisdiction: "Cedarbrook (fictional demonstration)",
      projectClassification: "Residential addition",
      applicationDate: "2026-11-02T10:00:00.000Z",
      citation: { codeRef: "CLC 18.14.030", sectionNo: "(A)", status: "approved", sourceUrl: null },
      limitations: ["Extraction is not independently confirmed."],
    });

    expect(trace.facts.find((fact) => fact.key === "doc.front_setback_ft")?.evidenceStatus).toBe("located");
    expect(trace.facts.find((fact) => fact.key === "project.zoning")?.evidenceStatus).toBe("declared");
    expect(trace.thresholds).toHaveLength(1);
    expect(trace.thresholds[0]).toMatchObject({ fact: "doc.front_setback_ft", actual: "3 ft", met: false });
    expect(trace.assessment.outcome).toBe("potential_noncompliance");
    expect(trace.disposition).toBe("awaiting_human_review");
    expect(trace.humanReviewRequired).toBe(true);
    expect(trace.missingInformation.join(" ")).toContain("Front setback");
  });

  it("never invents a citation that the caller did not supply", () => {
    const rule = setbackRule();
    const trace = buildFindingTrace({
      rule,
      evaluation: evaluateRule(rule, facts),
      facts,
      jurisdiction: "Cedarbrook (fictional demonstration)",
      projectClassification: "Residential addition",
      applicationDate: "2026-11-02T10:00:00.000Z",
    });
    expect(trace.requirement.citation).toBeNull();
    expect(trace.requirement.citationHint).toBe("CLC 18.14.030(A)");
  });

  it("serializes to stable JSON and summarises an abstention distinctly", () => {
    const rule = setbackRule();
    const evaluation = evaluateRule(rule, factsFromValues({ "doc.front_setback_ft": 6 }));
    const trace = buildFindingTrace({
      rule,
      evaluation,
      facts: {},
      jurisdiction: "Cedarbrook (fictional demonstration)",
      projectClassification: "Residential addition",
      applicationDate: "2026-11-02T10:00:00.000Z",
    });
    const parsed = JSON.parse(serializeTrace(trace)) as typeof trace;
    expect(parsed.traceVersion).toBe(trace.traceVersion);
    expect(parsed.assessment.checked).toBe(false);
    expect(summariseTrace(trace)).toMatch(/not concluded/);
  });
});
