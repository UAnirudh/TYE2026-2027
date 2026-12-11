// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { planReview } from "../../../../packages/document-intelligence/src/review-plan";
import { ReviewPlanPanel } from "./review-plan-panel";

afterEach(() => {
  cleanup();
});

function plan() {
  return planReview({
    documents: [
      {
        id: "doc_site",
        name: "Site plan",
        category: "site_plan",
        processingStatus: "ready",
        pageCount: 1,
        hasTextLayer: true,
      },
    ],
    rules: [
      {
        key: "DOC-SITE-PLAN",
        name: "Site plan submitted",
        category: "documentation",
        severity: "high",
        requires: ["docs.has_site_plan"],
        citation: { codeRef: "CMC", sectionNo: "16.20.020", status: "approved", effectiveFrom: "2020-01-01", effectiveTo: null },
        hasScopeConditions: false,
      },
      {
        key: "ZONE-FRONT-SETBACK",
        name: "Front setback",
        category: "zoning",
        severity: "high",
        requires: ["doc.front_setback_ft"],
        citation: { codeRef: "CMC", sectionNo: "18.14.030", status: "approved", effectiveFrom: "2020-01-01", effectiveTo: null },
        hasScopeConditions: true,
      },
    ],
    suppliedFacts: ["docs.has_site_plan"],
    requiredDocumentCategories: ["site_plan", "floor_plan"],
    applicationDate: "2026-12-01",
  });
}

describe("ReviewPlanPanel", () => {
  it("shows ready and blocked checks with their reasons", () => {
    const { container } = render(<ReviewPlanPanel plan={plan()} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Review plan");
    expect(text).toContain("1 ready");
    expect(text).toContain("1 blocked");
    expect(text).toContain("Site plan submitted");
    expect(text).toContain("Front setback");
    expect(text).toContain("Blocked: missing fact");
    expect(text).toContain("doc.front_setback_ft");
  });

  it("lists a required document that is missing", () => {
    const { container } = render(<ReviewPlanPanel plan={plan()} />);
    const text = container.textContent ?? "";
    expect(text).toContain("Required documents missing or unreadable");
    expect(text).toContain("floor plan");
  });

  it("says that a plan is not a result", () => {
    const { container } = render(<ReviewPlanPanel plan={plan()} />);
    const text = container.textContent ?? "";
    expect(text).toContain("A plan is not a result");
    expect(text).not.toContain("Check passed");
  });
});
