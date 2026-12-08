import { describe, expect, it } from "vitest";
import { planReview, type PlanInput, type PlanRuleInput } from "./review-plan";

const approvedCitation = {
  codeRef: "CDC",
  sectionNo: "16.20.020(A)",
  status: "approved",
  effectiveFrom: "2024-01-01",
  effectiveTo: null,
};

function rule(overrides: Partial<PlanRuleInput> = {}): PlanRuleInput {
  return {
    key: "SETBACK-SIDE",
    name: "Side setback",
    category: "zoning",
    severity: "high",
    requires: ["doc.side_setback_ft"],
    citation: approvedCitation,
    hasScopeConditions: true,
    ...overrides,
  };
}

function base(overrides: Partial<PlanInput> = {}): PlanInput {
  return {
    documents: [
      {
        id: "doc_site",
        name: "Site plan",
        category: "site_plan",
        processingStatus: "ready",
        pageCount: 3,
        hasTextLayer: true,
      },
    ],
    rules: [rule()],
    suppliedFacts: ["doc.side_setback_ft"],
    requiredDocumentCategories: ["site_plan"],
    applicationDate: "2026-11-14T10:00:00.000Z",
    ...overrides,
  };
}

describe("review planning", () => {
  it("reports a check as ready when citation, documents, and facts are present", () => {
    const plan = planReview(base());
    expect(plan.status).toBe("ready");
    expect(plan.checks[0]?.status).toBe("ready");
    expect(plan.readyChecks).toBe(1);
    expect(plan.blockedChecks).toBe(0);
    expect(plan.missingDocuments).toHaveLength(0);
  });

  it("never calls a check passed, because nothing has been evaluated", () => {
    const plan = planReview(base());
    const text = JSON.stringify(plan);
    expect(text).not.toMatch(/\bpassed\b/i);
    expect(plan.limitations.join(" ")).toMatch(/not a result/i);
  });

  it("blocks a check whose regulation is still a draft", () => {
    const plan = planReview(base({ rules: [rule({ citation: { ...approvedCitation, status: "draft" } })] }));
    expect(plan.checks[0]?.status).toBe("blocked_missing_citation");
    expect(plan.checks[0]?.reason).toMatch(/not approved/i);
    expect(plan.status).toBe("blocked");
  });

  it("blocks a check whose regulation took effect after submission", () => {
    const plan = planReview(
      base({ rules: [rule({ citation: { ...approvedCitation, effectiveFrom: "2027-01-01" } })] }),
    );
    expect(plan.checks[0]?.status).toBe("blocked_missing_citation");
    expect(plan.checks[0]?.reason).toMatch(/takes effect after/i);
  });

  it("asks for a fact instead of concluding when the submission omits it", () => {
    const plan = planReview(base({ suppliedFacts: [] }));
    expect(plan.checks[0]?.status).toBe("blocked_missing_fact");
    expect(plan.informationRequests).toEqual(["doc.side_setback_ft"]);
    expect(plan.checks[0]?.reason).toMatch(/ask for it rather than conclude/i);
  });

  it("treats a scan without a text layer as unreadable rather than readable", () => {
    const plan = planReview(
      base({
        documents: [
          {
            id: "doc_scan",
            name: "Scanned site plan",
            category: "site_plan",
            processingStatus: "ready",
            pageCount: 2,
            hasTextLayer: false,
          },
        ],
        rules: [rule({ requires: [] })],
      }),
    );
    expect(plan.documents[0]?.readable).toBe(false);
    expect(plan.documents[0]?.reason).toMatch(/no text layer/i);
    expect(plan.missingDocuments).toEqual(["site_plan"]);
    expect(plan.checks[0]?.status).toBe("blocked_document_unreadable");
  });

  it("lists a required document category that was never uploaded", () => {
    const plan = planReview(base({ requiredDocumentCategories: ["site_plan", "floor_plan"] }));
    expect(plan.missingDocuments).toEqual(["floor_plan"]);
    expect(plan.status).toBe("partial");
  });

  it("reports blocked when no rules are configured", () => {
    const plan = planReview(base({ rules: [] }));
    expect(plan.status).toBe("blocked");
    expect(plan.summary).toMatch(/No enabled rules/i);
  });

  it("routes energy checks to the building department alongside building checks", () => {
    const plan = planReview(
      base({
        rules: [
          rule({ key: "ENV-1", category: "energy", requires: [] }),
          rule({ key: "BLD-1", category: "building", requires: [] }),
          rule({ key: "ZON-1", category: "zoning", requires: [] }),
        ],
      }),
    );
    const building = plan.departments.find((department) => department.code === "building");
    expect(building?.checkCount).toBe(2);
    expect(plan.departments.map((department) => department.code)).toContain("planning");
  });

  it("states the capabilities it does not have in every plan", () => {
    const plan = planReview(base());
    expect(plan.unsupported.map((entry) => entry.area).join(" ")).toMatch(/structural/i);
    expect(plan.unsupported.map((entry) => entry.reason).join(" ")).toMatch(/OCR is not enabled/i);
  });

  it("is deterministic for the same input", () => {
    expect(JSON.stringify(planReview(base()))).toBe(JSON.stringify(planReview(base())));
  });
});
