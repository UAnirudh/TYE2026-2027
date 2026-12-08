import { describe, expect, it } from "vitest";
import {
  conditionStateLabel,
  outstandingConditions,
  parseFindingUncertainty,
  postureLabel,
  postureTone,
} from "./finding-uncertainty";

const stored = JSON.stringify({
  posture: "abstained",
  label: "insufficient_evidence",
  conditions: [
    { id: "document_located", label: "Cited document region is located", state: "unknown", detail: "No document.", blocking: true },
    { id: "excerpt_quoted", label: "Quoted excerpt is on the cited page", state: "unknown", detail: "No excerpt.", blocking: false },
    { id: "citation_approved", label: "Citation is an approved regulation", state: "satisfied", detail: "Cited CDC 1.1.", blocking: true },
  ],
  abstained: true,
  abstentionReason: "No conclusion is asserted: cited document region is located.",
  resolvingInformation: ["A readable upload of the cited document."],
  reviewerAction: "Treat this as an information request.",
});

describe("finding uncertainty view model", () => {
  it("parses a stored determination", () => {
    const parsed = parseFindingUncertainty(stored);
    expect(parsed).not.toBeNull();
    expect(parsed?.posture).toBe("abstained");
    expect(parsed?.conditions).toHaveLength(3);
    expect(parsed?.abstained).toBe(true);
    expect(parsed?.resolvingInformation).toEqual(["A readable upload of the cited document."]);
  });

  it("returns null for missing, malformed, or unrecognised records", () => {
    expect(parseFindingUncertainty(null)).toBeNull();
    expect(parseFindingUncertainty("")).toBeNull();
    expect(parseFindingUncertainty("{not json")).toBeNull();
    expect(parseFindingUncertainty("[]")).toBeNull();
    expect(parseFindingUncertainty(JSON.stringify({ posture: "certain", conditions: [] }))).toBeNull();
    expect(
      parseFindingUncertainty(JSON.stringify({ posture: "supported", conditions: [{ label: "x", state: "maybe" }] })),
    ).toBeNull();
  });

  it("drops malformed conditions instead of failing the whole record", () => {
    const parsed = parseFindingUncertainty(
      JSON.stringify({
        posture: "supported",
        conditions: [
          { id: "a", label: "Valid", state: "satisfied", detail: "", blocking: true },
          { id: "b", label: "Bad state", state: "sort-of" },
          null,
        ],
      }),
    );
    expect(parsed?.conditions).toHaveLength(1);
    expect(parsed?.conditions[0]?.label).toBe("Valid");
  });

  it("orders outstanding conditions with blocking ones first", () => {
    const parsed = parseFindingUncertainty(stored);
    if (!parsed) throw new Error("expected a parsed record");
    const outstanding = outstandingConditions(parsed);
    expect(outstanding).toHaveLength(2);
    expect(outstanding[0]?.blocking).toBe(true);
    expect(outstanding[1]?.blocking).toBe(false);
  });

  it("labels postures and tones in plain language", () => {
    expect(postureLabel("supported")).toMatch(/supports this finding/i);
    expect(postureLabel("abstained")).toMatch(/not concluded/i);
    expect(postureTone("supported")).toBe("success");
    expect(postureTone("needs_human_confirmation")).toBe("warning");
    expect(postureTone("abstained")).toBe("neutral");
    expect(postureTone("abstained")).not.toBe("danger");
    expect(conditionStateLabel("unknown")).toBe("Unknown");
  });

  it("treats an explicit abstained flag as authoritative for older records", () => {
    const parsed = parseFindingUncertainty(
      JSON.stringify({
        posture: "needs_human_confirmation",
        abstained: true,
        conditions: [{ id: "a", label: "A", state: "unknown", detail: "", blocking: false }],
      }),
    );
    expect(parsed?.abstained).toBe(true);
  });
});
