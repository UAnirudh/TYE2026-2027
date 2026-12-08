import { describe, expect, it } from "vitest";
import { verifyEvidence, type VerificationInput } from "./evidence-verification";
import { assessDetermination, summariseDetermination, type DeterminationInput } from "./uncertainty";

const regulation = {
  sectionId: "sec_setback",
  codeRef: "CDC",
  sectionNo: "16.20.020(A)",
  status: "approved",
  effectiveFrom: "2024-01-01",
  effectiveTo: null,
  sectionText: "The minimum side setback is 5 feet.",
};

const document = {
  documentId: "doc_site_plan",
  versionId: "dver_3",
  pageNo: 2,
  text: "SITE PLAN\nNorth side setback: 4.0 ft\nLot area 7,200 sq ft",
};

function verification(overrides: Partial<VerificationInput> = {}) {
  return verifyEvidence({
    claimText: "The north side setback is 4.0 ft, below the required 5 feet.",
    subject: {
      documentId: "doc_site_plan",
      versionId: "dver_3",
      pageNo: 2,
      excerpt: "North side setback: 4.0 ft",
      bbox: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 },
    },
    document,
    regulation,
    applicationDate: "2026-11-14T10:00:00.000Z",
    isActionable: true,
    ...overrides,
  });
}

function input(overrides: Partial<DeterminationInput> = {}): DeterminationInput {
  return {
    verification: verification(),
    applicability: null,
    missingFacts: [],
    isActionable: true,
    ...overrides,
  };
}

describe("determination uncertainty", () => {
  it("supports a determination when the trail is complete", () => {
    const result = assessDetermination(input());
    expect(result.posture).toBe("supported");
    expect(result.label).toBe("evidence_verified");
    expect(result.abstained).toBe(false);
    expect(result.resolvingInformation).toHaveLength(0);
  });

  it("asks for confirmation when the excerpt could not be matched", () => {
    const result = assessDetermination(
      input({ verification: verification({ subject: {
        documentId: "doc_site_plan",
        versionId: "dver_3",
        pageNo: 2,
        excerpt: "Rear setback 12 ft",
        bbox: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 },
      } }) }),
    );
    expect(result.posture).toBe("needs_human_confirmation");
    expect(result.label).toBe("needs_confirmation");
    expect(result.reviewerAction).toMatch(/confirm/i);
  });

  it("abstains when the citation is not an approved regulation", () => {
    const result = assessDetermination(
      input({ verification: verification({ regulation: { ...regulation, status: "draft" } }) }),
    );
    expect(result.posture).toBe("abstained");
    expect(result.label).toBe("insufficient_evidence");
    expect(result.abstentionReason).toMatch(/citation/i);
    expect(result.resolvingInformation.join(" ")).toMatch(/approved regulation section/i);
  });

  it("abstains when applicability needs a human interpretation", () => {
    const result = assessDetermination(
      input({
        applicability: {
          decision: "requires_human_interpretation",
          conditions: [],
          missingFacts: [],
          reasoning: "The condition is a historic district depends on language a person must interpret.",
          requiresHumanReview: true,
        },
      }),
    );
    expect(result.posture).toBe("abstained");
    expect(result.abstained).toBe(true);
    expect(result.resolvingInformation.join(" ")).toMatch(/whether this requirement applies/i);
  });

  it("asks for the missing fact when the check could not run", () => {
    const result = assessDetermination(input({ missingFacts: ["project.lot_area_sqft"] }));
    expect(result.posture).toBe("needs_human_confirmation");
    expect(result.resolvingInformation.join(" ")).toMatch(/project.lot_area_sqft/);
    expect(result.conditions.find((condition) => condition.id === "facts_complete")?.state).toBe("unsatisfied");
  });

  it("abstains when declared values contradict the drawings", () => {
    const result = assessDetermination(
      input({ contradictions: ["Declared lot area 7,200 sq ft disagrees with the drawing's 8,100 sq ft"] }),
    );
    expect(result.posture).toBe("abstained");
    expect(result.conditions.find((condition) => condition.id === "cross_document_agreement")?.state).toBe(
      "unsatisfied",
    );
  });

  it("abstains when the evidence trail has no document at all", () => {
    const result = assessDetermination(
      input({
        verification: verification({
          subject: { documentId: null, versionId: null, pageNo: null, excerpt: null, bbox: null },
        }),
      }),
    );
    expect(result.posture).toBe("abstained");
    expect(result.abstained).toBe(true);
    // Checks that never ran are not conditions: listing them would report a gap
    // the record does not have and invite a reviewer to chase a phantom.
    expect(result.conditions.map((condition) => condition.id)).not.toContain("citation_approved");
    expect(result.conditions.map((condition) => condition.id)).not.toContain("numbers_supported");
    // Nothing should be requested that no displayed condition is missing.
    expect(result.resolvingInformation.join(" ")).not.toMatch(/approved regulation section|code edition/i);
  });

  it("never expresses uncertainty as a percentage or probability", () => {
    const result = assessDetermination(
      input({ missingFacts: ["project.lot_area_sqft"], applicability: null }),
    );
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/\d+\s?%/);
    expect(text).not.toMatch(/probabilit/i);
    expect(text).not.toMatch(/confidence score/i);
  });

  it("summarises abstention differently from a clean result", () => {
    const clean = summariseDetermination(assessDetermination(input()));
    const abstained = summariseDetermination(
      assessDetermination(input({ verification: verification({ regulation: { ...regulation, status: "draft" } }) })),
    );
    expect(clean).toMatch(/awaiting reviewer disposition/i);
    expect(abstained).toMatch(/^Not concluded/);
    expect(clean).not.toBe(abstained);
  });
});
