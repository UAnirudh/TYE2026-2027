import { describe, expect, it } from "vitest";
import {
  verifyEvidence,
  type RegulationSnapshot,
  type VerificationInput,
} from "./evidence-verification";

const regulation: RegulationSnapshot = {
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

function base(overrides: Partial<VerificationInput> = {}): VerificationInput {
  return {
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
  };
}

describe("evidence verification", () => {
  it("verifies a finding whose document, page, excerpt, and citation all exist", () => {
    const result = verifyEvidence(base());
    expect(result.quality).toBe("verified");
    expect(result.verificationStatus).toBe("verified");
    expect(result.blocking).toHaveLength(0);
    expect(result.supportsConfirmedResult).toBe(true);
    expect(result.checks.find((check) => check.id === "citation_present")?.status).toBe("pass");
  });

  it("rejects a finding that cites the wrong page", () => {
    const result = verifyEvidence(base({ subject: { ...base().subject, pageNo: 9 } }));
    expect(result.quality).toBe("unverified");
    expect(result.supportsConfirmedResult).toBe(false);
    expect(result.blocking.map((check) => check.id)).toContain("page_present");
  });

  it("rejects a finding that cites a superseded document version", () => {
    const result = verifyEvidence(base({ subject: { ...base().subject, versionId: "dver_1" } }));
    expect(result.quality).toBe("unverified");
    expect(result.blocking.map((check) => check.id)).toContain("version_current");
  });

  it("downgrades a finding whose excerpt is not on the page instead of rejecting it", () => {
    const result = verifyEvidence(
      base({ subject: { ...base().subject, excerpt: "Rear setback 12 ft" } }),
    );
    expect(result.quality).toBe("partially_verified");
    expect(result.blocking).toHaveLength(0);
    expect(result.limitations.join(" ")).toMatch(/could not be matched/i);
  });

  it("rejects a finding whose regulation is not approved", () => {
    const result = verifyEvidence(base({ regulation: { ...regulation, status: "draft" } }));
    expect(result.quality).toBe("unverified");
    expect(result.blocking.map((check) => check.id)).toContain("citation_in_force");
  });

  it("rejects a finding whose regulation was superseded before submission", () => {
    const result = verifyEvidence(base({ regulation: { ...regulation, effectiveTo: "2026-01-01" } }));
    expect(result.quality).toBe("unverified");
    expect(result.blocking[0]?.detail).toMatch(/superseded/i);
  });

  it("rejects a finding whose regulation took effect after submission", () => {
    const result = verifyEvidence(base({ regulation: { ...regulation, effectiveFrom: "2027-01-01" } }));
    expect(result.quality).toBe("unverified");
    expect(result.blocking[0]?.detail).toMatch(/takes effect/i);
  });

  it("does not verify a citation that has no section text", () => {
    const result = verifyEvidence(base({ regulation: { ...regulation, sectionText: null } }));
    expect(result.quality).toBe("unverified");
    expect(result.blocking.map((check) => check.id)).toContain("citation_present");
  });

  it("downgrades a finding that invents a number", () => {
    const result = verifyEvidence(base({ claimText: "The setback is 4.0 ft on a 9,999 sq ft lot." }));
    expect(result.quality).toBe("partially_verified");
    expect(result.limitations.join(" ")).toMatch(/9,999/);
  });

  it("treats an actionable finding with no evidence as missing, never verified", () => {
    const result = verifyEvidence(
      base({
        subject: { documentId: null, versionId: null, pageNo: null, excerpt: null, bbox: null },
      }),
    );
    expect(result.quality).toBe("missing");
    expect(result.verificationStatus).toBe("unverified");
    expect(result.supportsConfirmedResult).toBe(false);
  });

  it("marks contradictory evidence as rejected", () => {
    const result = verifyEvidence(
      base({ contradictions: ["Declared lot area 7,200 sq ft disagrees with the drawing's 8,100 sq ft"] }),
    );
    expect(result.quality).toBe("contradictory");
    expect(result.verificationStatus).toBe("rejected");
    expect(result.supportsConfirmedResult).toBe(false);
  });

  it("fails when the cited document cannot be loaded", () => {
    const result = verifyEvidence(base({ document: null }));
    expect(result.quality).toBe("unverified");
    expect(result.blocking.map((check) => check.id)).toContain("document_present");
  });

  it("warns about unusable highlight coordinates without rejecting the finding", () => {
    const result = verifyEvidence(
      base({ subject: { ...base().subject, bbox: { x: 1.4, y: 0.2, width: 0.3, height: 0.05 } } }),
    );
    expect(result.checks.find((check) => check.id === "coordinates_valid")?.status).toBe("warn");
    expect(result.quality).toBe("partially_verified");
  });

  it("treats a missing excerpt as an unknown check, not a pass", () => {
    const result = verifyEvidence(base({ subject: { ...base().subject, excerpt: null } }));
    expect(result.checks.find((check) => check.id === "excerpt_present")?.status).toBe("unknown");
    expect(result.quality).toBe("partially_verified");
  });
});
