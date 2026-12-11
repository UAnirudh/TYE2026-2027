// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { RecordedRanges } from "./assessment-integrity-panel";
import type { BoundedFactView } from "@/lib/assessments";

afterEach(() => {
  cleanup();
});

const setback: BoundedFactView = {
  key: "doc.front_setback_ft",
  label: "Front setback",
  unit: "ft",
  low: 4,
  high: 6,
  evidence: ["dver_site:1", "dver_floor:1"],
};

describe("RecordedRanges", () => {
  it("shows both readings, the pointer count, and every pointer", () => {
    const { container } = render(<RecordedRanges facts={[setback]} abstained />);
    const text = container.textContent ?? "";
    expect(text).toContain("Recorded range from more than one sheet");
    expect(text).toContain("Front setback");
    expect(text).toContain("4–6 ft");
    expect(text).toContain("2 located readings");
    expect(text).toContain("dver_site:1");
    expect(text).toContain("dver_floor:1");
    expect(text).toContain("abstains because the range crosses its threshold");
  });

  it("says a one-sided range still supports the recorded outcome", () => {
    const { container } = render(
      <RecordedRanges facts={[{ ...setback, evidence: ["dver_site:1"] }]} abstained={false} />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("1 located reading.");
    expect(text).toContain("The range stays on one side of the threshold, so the recorded outcome still holds.");
    expect(text).not.toContain("abstains because");
  });

  it("renders nothing when the record carries no range", () => {
    const { container } = render(<RecordedRanges facts={[]} abstained={false} />);
    expect(container.textContent).toBe("");
  });
});
