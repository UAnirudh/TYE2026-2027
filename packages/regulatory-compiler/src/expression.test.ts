import { describe, expect, it } from "vitest";
import {
  collectFacts,
  evaluateGuard,
  ExpressionError,
  parseExpression,
  type FactLookup,
} from "./expression";

const facts: Record<string, FactLookup> = {
  "project.zoning": { value: "R-1" },
  "doc.front_setback_ft": { value: 3, unit: "ft" },
  "doc.height_ft": { value: 31, unit: "ft" },
  "property.lot_area_sqft": { value: 4800, unit: "sqft" },
};

describe("safe regulatory expressions", () => {
  it("evaluates a numeric threshold to met or unmet", () => {
    expect(evaluateGuard(parseExpression("doc.front_setback_ft >= 10 ft"), facts).state).toBe("unmet");
    expect(evaluateGuard(parseExpression("doc.height_ft <= 30 ft"), facts).state).toBe("unmet");
    expect(evaluateGuard(parseExpression("property.lot_area_sqft >= 4000 sqft"), facts).state).toBe("met");
  });

  it("compares strings case-insensitively and supports membership", () => {
    expect(evaluateGuard(parseExpression('project.zoning == "r-1"'), facts).state).toBe("met");
    expect(evaluateGuard(parseExpression('project.zoning in ["R-1", "R-2"]'), facts).state).toBe("met");
    expect(evaluateGuard(parseExpression('project.zoning not in ["R-1", "R-2"]'), facts).state).toBe("unmet");
  });

  it("returns unknown, not false, when a fact is missing", () => {
    const result = evaluateGuard(parseExpression("doc.side_setback_ft >= 5 ft"), facts);
    expect(result.state).toBe("unknown");
    expect(result.value).toBeNull();
    expect(result.missingFacts).toContain("doc.side_setback_ft");
  });

  it("uses three-valued logic for and/or/not", () => {
    const unknownAndFalse = evaluateGuard(
      parseExpression("doc.side_setback_ft >= 5 ft and project.zoning == \"IND\""),
      facts,
    );
    expect(unknownAndFalse.state).toBe("unmet");

    const unknownOrTrue = evaluateGuard(
      parseExpression("doc.side_setback_ft >= 5 ft or project.zoning == \"R-1\""),
      facts,
    );
    expect(unknownOrTrue.state).toBe("met");

    const negatedUnknown = evaluateGuard(parseExpression("not (doc.side_setback_ft >= 5 ft)"), facts);
    expect(negatedUnknown.state).toBe("unknown");
  });

  it("refuses to compare incompatible units", () => {
    const result = evaluateGuard(parseExpression("property.lot_area_sqft >= 10 ft"), facts);
    expect(result.state).toBe("unknown");
    expect(result.reason).toMatch(/Cannot compare sqft with ft/);
  });

  it("treats a bare identifier as invalid rather than resolving a host global", () => {
    for (const source of ["globalThis", "__proto__", "process", "window"]) {
      expect(() => parseExpression(source)).toThrowError(ExpressionError);
    }
  });

  it("rejects function-call and member-access syntax", () => {
    expect(() => parseExpression("process.exit()")).toThrowError(/Unexpected trailing input|Unexpected token/);
    expect(() => parseExpression("doc.front_setback_ft.toString()")).toThrowError(ExpressionError);
    expect(() => parseExpression("doc.front_setback_ft >= 10 ft; drop table")).toThrowError(ExpressionError);
  });

  it("treats a dotted host-like name as a fact lookup, never as code", () => {
    const result = evaluateGuard(parseExpression("constructor.constructor"), facts);
    expect(result.state).toBe("unknown");
    expect(result.missingFacts).toContain("constructor.constructor");
  });

  it("enforces source-size and nesting limits", () => {
    expect(() => parseExpression("a.b == " + "1".repeat(4200))).toThrowError(/limit|Unexpected|Malformed/);
    const nested = "(".repeat(40) + 'project.zoning == "R-1"' + ")".repeat(40);
    expect(() => parseExpression(nested)).toThrowError(/nesting/);
  });

  it("rejects chained comparisons and non-literal lists", () => {
    expect(() => parseExpression("doc.height_ft > 10 ft > 5 ft")).toThrowError(/Chained comparisons/);
    expect(() => parseExpression("project.zoning in [doc.height_ft]")).toThrowError(/literal values/);
  });

  it("reports every fact an expression depends on", () => {
    const factsUsed = collectFacts(parseExpression("doc.front_setback_ft >= 10 ft and project.zoning == \"R-1\""));
    expect(factsUsed).toEqual(["doc.front_setback_ft", "project.zoning"]);
  });

  it("rejects an empty expression and an unterminated string", () => {
    expect(() => parseExpression("  ")).toThrowError(/empty/);
    expect(() => parseExpression('project.zoning == "R-1')).toThrowError(/Unterminated/);
  });
});
