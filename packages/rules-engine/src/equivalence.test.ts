import { describe, expect, it } from "vitest";
import { compareRuleLogic, compareRules } from "./equivalence";
import type { ComplianceRule, Condition, RuleLogic } from "./types";

function logic(overrides: Partial<RuleLogic> = {}): RuleLogic {
  return {
    requires: ["doc.front_setback_ft"],
    all: [{ fact: "doc.front_setback_ft", op: "gte", value: 5 }],
    outcomeWhenPass: "satisfied",
    outcomeWhenFail: "potential_noncompliance",
    passMessage: "Pass.",
    failMessage: "Fail.",
    ...overrides,
  };
}

function rule(overrides: Partial<ComplianceRule> = {}): ComplianceRule {
  return {
    key: "ZONE-FRONT-SETBACK",
    name: "Front setback",
    description: "",
    category: "zoning",
    severity: "high",
    requirementKey: "front_setback",
    logic: logic(),
    version: 1,
    ...overrides,
  };
}

describe("compareRuleLogic", () => {
  it("proves identical rules equivalent", () => {
    const result = compareRuleLogic(logic(), logic());

    expect(result.decision).toBe("equivalent");
    expect(result.casesChecked).toBeGreaterThan(1);
    expect(result.witness).toBeNull();
  });

  it("distinguishes gte from gt at the boundary", () => {
    const result = compareRuleLogic(
      logic(),
      logic({ all: [{ fact: "doc.front_setback_ft", op: "gt", value: 5 }] }),
    );

    expect(result.decision).toBe("different");
    expect(result.witness?.values["doc.front_setback_ft"]).toBe(5);
    expect(result.witness?.left.outcome).toBe("satisfied");
    expect(result.witness?.right.outcome).toBe("potential_noncompliance");
  });

  it("does not treat lte 30 and lt 31 as equivalent", () => {
    const result = compareRuleLogic(
      logic({ all: [{ fact: "doc.front_setback_ft", op: "lte", value: 30 }] }),
      logic({ all: [{ fact: "doc.front_setback_ft", op: "lt", value: 31 }] }),
    );

    expect(result.decision).toBe("different");
    expect(result.witness?.values["doc.front_setback_ft"]).toBe(30.5);
  });

  it("treats a single all condition and a single any condition alike", () => {
    const single: Condition[] = [{ fact: "doc.front_setback_ft", op: "gte", value: 5 }];
    const result = compareRuleLogic(logic({ all: single }), logic({ all: undefined, any: single }));

    expect(result.decision).toBe("equivalent");
  });

  it("treats in and one_of with the same list alike", () => {
    const list = ["R-1", "R-2"];
    const result = compareRuleLogic(
      logic({ appliesWhen: [{ fact: "project.zoning", op: "in", value: list }] }),
      logic({ appliesWhen: [{ fact: "project.zoning", op: "one_of", value: list }] }),
    );

    expect(result.decision).toBe("equivalent");
  });

  it("finds a difference in the required facts", () => {
    const result = compareRuleLogic(
      logic({ requires: ["doc.front_setback_ft"] }),
      logic({ requires: ["doc.front_setback_ft", "doc.side_setback_ft"] }),
    );

    expect(result.decision).toBe("different");
    expect(result.facts).toContain("doc.side_setback_ft");
  });

  it("distinguishes eq true from exists", () => {
    const result = compareRuleLogic(
      logic({ requires: ["docs.has_site_plan"], all: [{ fact: "docs.has_site_plan", op: "eq", value: true }] }),
      logic({ requires: ["docs.has_site_plan"], all: [{ fact: "docs.has_site_plan", op: "exists" }] }),
    );

    expect(result.decision).toBe("different");
  });

  it("returns undecided when substring matching is involved", () => {
    const result = compareRuleLogic(
      logic({ all: [{ fact: "doc.energy_code_edition", op: "contains", value: "2021" }] }),
      logic({ all: [{ fact: "doc.energy_code_edition", op: "contains", value: "2021" }] }),
    );

    expect(result.decision).toBe("undecided");
    expect(result.reason).toMatch(/substring/i);
  });

  it("returns undecided when the case budget is too small", () => {
    const result = compareRuleLogic(logic(), logic(), { maxCases: 2 });

    expect(result.decision).toBe("undecided");
    expect(result.reason).toMatch(/budget/i);
  });

  it("reports a requirement identity change as different", () => {
    const result = compareRules(rule(), rule({ requirementKey: "rear_setback" }));

    expect(result.decision).toBe("different");
    expect(result.reason).toMatch(/different requirements/i);
  });
});
