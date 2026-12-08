// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { FindingUncertaintyPanel } from "./finding-uncertainty-panel";
import type { FindingUncertainty } from "@/lib/finding-uncertainty";

afterEach(() => {
  cleanup();
});

function build(overrides: Partial<FindingUncertainty> = {}): FindingUncertainty {
  return {
    posture: "abstained",
    label: "insufficient_evidence",
    conditions: [
      {
        id: "document_located",
        label: "Cited document region is located",
        state: "unknown",
        detail: "The finding cites no document region.",
        blocking: true,
      },
      {
        id: "citation_approved",
        label: "Citation is an approved regulation",
        state: "satisfied",
        detail: "Cited CDC 16.20.020.",
        blocking: true,
      },
    ],
    abstained: true,
    abstentionReason: "No conclusion is asserted because the evidence trail does not support one.",
    resolvingInformation: ["A readable upload of the cited document."],
    reviewerAction: "Treat this as an information request until the document is supplied.",
    ...overrides,
  };
}

describe("FindingUncertaintyPanel", () => {
  it("states the abstention and lists the unresolved blocking condition", () => {
    render(<FindingUncertaintyPanel uncertainty={build()} />);
    expect(screen.getByText("Not concluded")).toBeDefined();
    expect(screen.getByText(/No conclusion is asserted/)).toBeDefined();
    expect(screen.getByText("Unknown")).toBeDefined();
    expect(screen.getByText(/blocks a conclusion/)).toBeDefined();
    expect(screen.getByText("A readable upload of the cited document.")).toBeDefined();
    expect(screen.getByText(/information request/)).toBeDefined();
  });

  it("does not list satisfied conditions as outstanding", () => {
    render(<FindingUncertaintyPanel uncertainty={build()} />);
    expect(screen.queryByText(/Citation is an approved regulation/)).toBeNull();
  });

  it("says every condition is met when the finding is supported", () => {
    render(
      <FindingUncertaintyPanel
        uncertainty={build({
          posture: "supported",
          abstained: false,
          abstentionReason: null,
          resolvingInformation: [],
          conditions: [
            {
              id: "document_located",
              label: "Cited document region is located",
              state: "satisfied",
              detail: "Located on page 2.",
              blocking: true,
            },
          ],
        })}
      />,
    );
    expect(screen.getByText("Evidence supports this finding")).toBeDefined();
    expect(screen.getByText(/Every recorded evidence condition is met/)).toBeDefined();
    expect(screen.queryByText("Would resolve it")).toBeNull();
    expect(screen.queryByText(/No conclusion is asserted/)).toBeNull();
  });
});
