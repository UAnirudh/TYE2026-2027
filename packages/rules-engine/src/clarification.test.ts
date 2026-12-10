import { describe, expect, it } from "vitest";
import { planClarification, type ClarificationNeed } from "./clarification";

const area = { key: "doc.building_footprint_sqft", label: "Building footprint" };
const height = { key: "doc.building_height_ft", label: "Building height" };
const side = { key: "doc.side_setback_north_ft", label: "North side setback" };

function need(
  requirementKey: string,
  requirementLabel: string,
  facts: { key: string; label: string }[],
  source: "applicant" | "staff" = "applicant",
): ClarificationNeed {
  return { requirementKey, requirementLabel, source, paths: [{ facts }] };
}

describe("planClarification", () => {
  it("asks once for a fact shared by several requirements", () => {
    const plan = planClarification([
      need("lot_coverage", "Lot coverage", [area]),
      need("floor_area", "Floor area", [area]),
      need("max_height", "Maximum height", [height]),
    ]);

    expect(plan.exact).toBe(true);
    expect(plan.requestCount).toBe(2);
    expect(plan.factCount).toBe(2);
    expect(plan.naiveRequestCount).toBe(3);
    expect(plan.sharedFactKeys).toEqual(["doc.building_footprint_sqft"]);
    expect(plan.selectedFactKeys).toEqual(["doc.building_footprint_sqft", "doc.building_height_ft"]);
    const shared = plan.groups.find((group) => group.facts.some((fact) => fact.key === area.key));
    expect(shared?.requirements.map((entry) => entry.key)).toEqual(["floor_area", "lot_coverage"]);
    expect(shared?.message).toMatch(/resolves 2 checks/i);
  });

  it("chooses the shorter alternative path", () => {
    const plan = planClarification([
      {
        requirementKey: "front_setback",
        requirementLabel: "Front setback",
        source: "applicant",
        paths: [
          { facts: [side, height] },
          { facts: [area] },
        ],
      },
    ]);

    expect(plan.selectedFactKeys).toEqual([area.key]);
    expect(plan.requestCount).toBe(1);
    expect(plan.factCount).toBe(1);
    expect(plan.naiveRequestCount).toBe(1);
  });

  it("merges requirements whose chosen paths share a fact", () => {
    const plan = planClarification([
      { requirementKey: "a", requirementLabel: "A", source: "applicant", paths: [{ facts: [area, height] }] },
      { requirementKey: "b", requirementLabel: "B", source: "applicant", paths: [{ facts: [area] }] },
    ]);

    expect(plan.groups).toHaveLength(1);
    expect(plan.requestCount).toBe(1);
    expect(plan.factCount).toBe(2);
    expect(plan.selectedFactKeys).toEqual([area.key, height.key]);
  });

  it("does not invent a request when no fact can resolve the need", () => {
    const plan = planClarification([
      { requirementKey: "interpretation", requirementLabel: "Historic status", source: "staff", paths: [] },
    ]);

    expect(plan.groups).toEqual([]);
    expect(plan.unresolved).toHaveLength(1);
    expect(plan.unresolved[0]?.reason).toMatch(/person must interpret/i);
    expect(plan.requestCount).toBe(0);
    expect(plan.factCount).toBe(0);
  });

  it("deduplicates a fact repeated inside one path", () => {
    const plan = planClarification([need("a", "A", [area, area, height])]);

    expect(plan.selectedFactKeys).toEqual([area.key, height.key]);
    expect(plan.factCount).toBe(2);
  });

  it("falls back to a valid cover when the budget is exhausted", () => {
    const plan = planClarification(
      [need("a", "A", [area]), need("b", "B", [area, height]), need("c", "C", [height])],
      { budget: 1 },
    );

    expect(plan.exact).toBe(false);
    expect(plan.factCount).toBeGreaterThan(0);
    expect(plan.requestCount).toBeGreaterThan(0);
    expect(plan.groups.length).toBeGreaterThan(0);
    expect(plan.notes.some((note) => /minimality was not proven/i.test(note))).toBe(true);
  });

  it("marks a group that needs both applicant and staff input", () => {
    const plan = planClarification([
      need("a", "A", [area], "applicant"),
      need("b", "B", [area], "staff"),
    ]);

    expect(plan.groups[0]?.audience).toBe("mixed");
    const message = plan.groups[0]?.message ?? "";
    expect(message).toMatch(/^Provide or confirm/i);
  });

  it("states that staff approve any official request", () => {
    const plan = planClarification([need("a", "A", [area])]);
    expect(plan.notes.join(" ")).toMatch(/staff must approve/i);
  });
});
