import { describe, expect, it } from "vitest";
import { compileProvision } from "./compile";
import { extractProvision } from "./extract";
import type { CitationAttestation, ReviewerDecision } from "./workbench";
import { buildApprovalWorkbench, evaluatePublishGate } from "./workbench";

const extraction = extractProvision({
  codeRef: "CLC 18.14",
  sectionNo: "18.14.030",
  heading: "Setbacks",
  text: "A structure shall be set back at least 10 ft from the front property line.",
});

const requirement = extraction.requirements[0];
if (!requirement) throw new Error("Fixture produced no requirement.");

const candidate = {
  requirementId: requirement.id,
  result: compileProvision({
    provision: extraction,
    mapping: {
      ruleKey: "ZONE-FRONT-SETBACK",
      name: "Front setback",
      category: "zoning",
      severity: "high",
      factKey: "doc.front_setback_ft",
      factLabel: "Front setback",
      factUnit: "ft",
    },
  }),
};

const approved: CitationAttestation = {
  codeRef: "CLC 18.14",
  sectionNo: "18.14.030",
  status: "approved",
  approvedBy: "reviewer_1",
  effectiveFrom: "2025-01-01",
  effectiveTo: null,
};

function decisions(decision: ReviewerDecision, reviewerId: string | null = "reviewer_1") {
  return { [candidate.requirementId]: { decision, reviewerId, note: null } };
}

describe("approval workbench", () => {
  it("is not ready while any requirement is undecided", () => {
    const workbench = buildApprovalWorkbench({ extraction, candidates: [candidate] });
    expect(workbench.workbenchReady).toBe(false);
    expect(workbench.blockers.join(" ")).toMatch(/awaiting a reviewer decision/);
    expect(evaluatePublishGate(workbench, approved).ok).toBe(false);
  });

  it("becomes publishable only with an accepted, attributable decision and an approved citation", () => {
    const workbench = buildApprovalWorkbench({
      extraction,
      candidates: [candidate],
      decisions: decisions("accepted"),
    });
    expect(workbench.workbenchReady).toBe(true);
    expect(evaluatePublishGate(workbench, approved)).toEqual({ ok: true, blockers: [] });
  });

  it("refuses an acceptance with no named reviewer", () => {
    const workbench = buildApprovalWorkbench({
      extraction,
      candidates: [candidate],
      decisions: decisions("accepted", null),
    });
    expect(workbench.workbenchReady).toBe(false);
    expect(workbench.blockers.join(" ")).toMatch(/must record the reviewer/);
  });

  it("refuses an unapproved or unattested source regulation", () => {
    const workbench = buildApprovalWorkbench({
      extraction,
      candidates: [candidate],
      decisions: decisions("accepted"),
    });
    const draftCitation = { ...approved, status: "draft" };
    expect(evaluatePublishGate(workbench, draftCitation).ok).toBe(false);
    const unattested = { ...approved, approvedBy: null };
    expect(evaluatePublishGate(workbench, unattested).ok).toBe(false);
    const mismatched = { ...approved, sectionNo: "18.14.999" };
    expect(evaluatePublishGate(workbench, mismatched).ok).toBe(false);
  });

  it("refuses a rejected decision and a draft with compile errors", () => {
    const rejected = buildApprovalWorkbench({
      extraction,
      candidates: [candidate],
      decisions: decisions("rejected"),
    });
    expect(rejected.workbenchReady).toBe(false);

    const ambiguous = extractProvision({
      codeRef: "CLC 18.14",
      sectionNo: "18.14.030",
      heading: "Setbacks",
      text: "A structure shall be at least 10 ft and no more than 30 ft from the line.",
    });
    const ambiguousRequirement = ambiguous.requirements[0];
    if (!ambiguousRequirement) throw new Error("Fixture produced no requirement.");
    const ambiguousCandidate = {
      requirementId: ambiguousRequirement.id,
      result: compileProvision({
        provision: ambiguous,
        mapping: {
          ruleKey: "ZONE-RANGE",
          name: "Front setback range",
          category: "zoning",
          severity: "high",
          factKey: "doc.front_setback_ft",
          factLabel: "Front setback",
          factUnit: "ft",
        },
      }),
    };
    const workbench = buildApprovalWorkbench({
      extraction: ambiguous,
      candidates: [ambiguousCandidate],
      decisions: decisions("accepted"),
    });
    expect(workbench.workbenchReady).toBe(false);
    expect(workbench.blockers.join(" ")).toMatch(/blocking ambiguity|compile errors/i);
  });

  it("reports a threshold that has no compiled draft", () => {
    const workbench = buildApprovalWorkbench({ extraction, candidates: [] });
    expect(workbench.blockers.join(" ")).toMatch(/no compiled draft/);
    expect(workbench.items[0]?.draft).toBeNull();
  });
});
