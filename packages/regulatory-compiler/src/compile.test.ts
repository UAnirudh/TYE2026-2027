import { describe, expect, it } from "vitest";
import { evaluateRule, factsFromValues } from "@civiclayer/rules-engine";
import { compileProvision } from "./compile";
import { extractProvision } from "./extract";
import type { RuleDraftMapping } from "./types";

function provision(text: string, sectionNo = "18.14.030") {
  return extractProvision({ codeRef: "CLC 18.14", sectionNo, heading: "Setbacks", text });
}

const MIN_SETBACK = provision("A structure shall be set back at least 10 ft from the front property line.");
const MAX_HEIGHT = provision("No structure may exceed 30 ft in height.", "18.14.040");

function mapping(overrides: Partial<RuleDraftMapping> = {}): RuleDraftMapping {
  return {
    ruleKey: "ZONE-FRONT-SETBACK",
    name: "Front setback",
    category: "zoning",
    severity: "high",
    factKey: "doc.front_setback_ft",
    factLabel: "Front setback",
    factUnit: "ft",
    citationHint: "CLC 18.14.030(A)",
    ...overrides,
  };
}

describe("regulatory compilation", () => {
  it("compiles a minimum into a draft rule with passing boundary tests", () => {
    const result = compileProvision({ provision: MIN_SETBACK, mapping: mapping() });
    expect(result.issues.filter((entry) => entry.severity === "error")).toEqual([]);
    expect(result.draft).not.toBeNull();
    expect(result.draft?.status).toBe("draft");
    expect(result.draft?.approvalRequired).toBe(true);
    expect(result.draft?.rule.logic.all?.[0]).toMatchObject({
      fact: "doc.front_setback_ft",
      op: "gte",
      value: 10,
    });
    expect(result.draft?.generatedTests).toHaveLength(3);
    expect(result.draft?.generatedTests.map((test) => test.expectedOutcome)).toEqual([
      "potential_noncompliance",
      "satisfied",
      "satisfied",
    ]);
    expect(result.draft?.validation.ok).toBe(true);

    // The generated tests are executable, not decorative.
    const draft = result.draft;
    if (!draft) throw new Error("Expected a compiled draft.");
    for (const test of draft.generatedTests) {
      const evaluation = evaluateRule(draft.rule, factsFromValues(test.facts));
      expect(evaluation.outcome).toBe(test.expectedOutcome);
    }
  });

  it("compiles a prohibition as an upper bound", () => {
    const result = compileProvision({ provision: MAX_HEIGHT, mapping: mapping({ factKey: "doc.building_height_ft" }) });
    expect(result.draft?.rule.logic.all?.[0]).toMatchObject({ op: "lte", value: 30 });
    expect(result.draft?.generatedTests.map((test) => test.expectedOutcome)).toEqual([
      "satisfied",
      "satisfied",
      "potential_noncompliance",
    ]);
  });

  it("refuses to compare a length with an area", () => {
    const result = compileProvision({
      provision: MIN_SETBACK,
      mapping: mapping({ factKey: "property.lot_area_sqft", factUnit: "sqft" }),
    });
    expect(result.issues.map((entry) => entry.code)).toContain("unit_mismatch");
    expect(result.draft?.validation.ok).toBe(false);
  });

  it("refuses to compile a provision with no threshold", () => {
    const result = compileProvision({
      provision: provision("The applicant shall submit a site plan."),
      mapping: mapping(),
    });
    expect(result.draft).toBeNull();
    expect(result.issues[0]?.code).toBe("no_threshold");
  });

  it("carries a blocking ambiguity into a failing draft", () => {
    const result = compileProvision({
      provision: provision("A structure shall be at least 10 ft and no more than 30 ft from the line."),
      mapping: mapping(),
    });
    expect(result.issues.map((entry) => entry.code)).toContain("blocking_ambiguity");
    expect(result.draft?.validation.ok).toBe(false);
  });

  it("rejects an unsafe applicability guard", () => {
    const result = compileProvision({
      provision: MIN_SETBACK,
      mapping: mapping({ guardSource: "doc.front_setback_ft >" }),
    });
    expect(result.issues.map((entry) => entry.code)).toContain("invalid_guard");
    expect(result.draft?.guard).toBeNull();
  });

  it("generates an out-of-scope test when applicability is supplied", () => {
    const result = compileProvision({
      provision: MIN_SETBACK,
      mapping: mapping({
        appliesWhen: [{ fact: "project.zoning", op: "in", value: ["R-1", "R-2"] }],
        baseFacts: { "project.zoning": "R-1" },
        outOfScopeFacts: { "project.zoning": "IND" },
      }),
    });
    expect(result.draft?.generatedTests).toHaveLength(4);
    expect(result.draft?.generatedTests[3]?.expectedOutcome).toBe("not_applicable");
    expect(result.draft?.validation.ok).toBe(true);
  });

  it("keeps the source span and statement with the draft", () => {
    const result = compileProvision({ provision: MIN_SETBACK, mapping: mapping() });
    expect(result.draft?.source.text).toContain("10 ft");
    expect(result.draft?.rule.description).toContain("shall be set back");
    expect(result.draft?.threshold.raw).toBe("at least 10 ft");
  });
});
