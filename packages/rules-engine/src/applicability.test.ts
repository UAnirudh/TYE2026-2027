import { describe, expect, it } from "vitest";
import { allowsDeterministicFinding, assessApplicability, type ApplicabilityRuleInput } from "./applicability";
import { factsFromValues } from "./evaluate";

const rule: ApplicabilityRuleInput = {
  key: "SIDE-SETBACK",
  requires: ["project.zone"],
  appliesWhen: [{ fact: "project.zone", op: "in", value: ["NR", "MR"] }],
};

describe("applicability reasoning", () => {
  it("is applicable when every condition is met", () => {
    const result = assessApplicability(rule, factsFromValues({ "project.zone": "NR" }));
    expect(result.decision).toBe("applicable");
    expect(result.requiresHumanReview).toBe(false);
    expect(allowsDeterministicFinding(result.decision)).toBe(true);
  });

  it("is not applicable when a condition is definitively unmet", () => {
    const result = assessApplicability(rule, factsFromValues({ "project.zone": "industrial" }));
    expect(result.decision).toBe("not_applicable");
    expect(result.reasoning).toMatch(/Not applicable/);
  });

  it("reports insufficient information when a required fact is absent", () => {
    const result = assessApplicability(rule, factsFromValues({}));
    expect(result.decision).toBe("insufficient_information");
    expect(result.missingFacts).toEqual(["project.zone"]);
    expect(allowsDeterministicFinding(result.decision)).toBe(false);
  });

  it("distinguishes an unknown condition from a missing required fact", () => {
    const conditional: ApplicabilityRuleInput = {
      key: "FLOOD",
      appliesWhen: [{ fact: "property.flood_zone", op: "eq", value: "AE" }],
    };
    const result = assessApplicability(conditional, factsFromValues({}));
    expect(result.decision).toBe("potentially_applicable");
    expect(result.requiresHumanReview).toBe(true);
    expect(result.conditions[0]?.state).toBe("unknown");
  });

  it("routes interpretive conditions to a human even when the fact is present", () => {
    const interpretive: ApplicabilityRuleInput = {
      key: "HISTORIC",
      appliesWhen: [
        { fact: "property.historic_district", op: "eq", value: true, interpretive: true, label: "Historic district" },
      ],
    };
    const result = assessApplicability(interpretive, factsFromValues({ "property.historic_district": true }));
    expect(result.decision).toBe("requires_human_interpretation");
    expect(result.requiresHumanReview).toBe(true);
  });

  it("lets a definitive non-match beat an interpretive match", () => {
    const mixed: ApplicabilityRuleInput = {
      key: "MIXED",
      appliesWhen: [
        { fact: "project.type", op: "eq", value: "addition" },
        { fact: "project.historic", op: "eq", value: true, interpretive: true },
      ],
    };
    const result = assessApplicability(
      mixed,
      factsFromValues({ "project.type": "new_construction", "project.historic": true }),
    );
    expect(result.decision).toBe("not_applicable");
  });

  it("never treats an unknown as a pass for numeric conditions", () => {
    const numeric: ApplicabilityRuleInput = {
      key: "HEIGHT",
      appliesWhen: [{ fact: "project.height_ft", op: "gt", value: 35 }],
    };
    const unknown = assessApplicability(numeric, factsFromValues({ "project.height_ft": "tall" }));
    expect(unknown.decision).toBe("potentially_applicable");
    const met = assessApplicability(numeric, factsFromValues({ "project.height_ft": 41 }));
    expect(met.decision).toBe("applicable");
  });

  it("supports negative membership and string containment", () => {
    const negative = assessApplicability(
      { key: "EXEMPT", appliesWhen: [{ fact: "project.zone", op: "not_in", value: ["NR", "MR"] }] },
      factsFromValues({ "project.zone": "IND" }),
    );
    expect(negative.decision).toBe("applicable");

    const contains = assessApplicability(
      { key: "SCOPE", appliesWhen: [{ fact: "project.scope", op: "contains", value: "deck" }] },
      factsFromValues({ "project.scope": "Rear deck replacement" }),
    );
    expect(contains.decision).toBe("applicable");
  });

  it("explains the actual value beside the expectation", () => {
    const result = assessApplicability(rule, factsFromValues({ "project.zone": "industrial" }));
    expect(result.conditions[0]?.expected).toMatch(/one of/i);
    expect(result.conditions[0]?.actual).toBe("industrial");
  });
});
