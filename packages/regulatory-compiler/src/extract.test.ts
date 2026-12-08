import { describe, expect, it } from "vitest";
import { extractProvision, segmentRegulation, splitSentences } from "./extract";

const SETBACK_TEXT = [
  "(A) A structure shall be set back at least 10 ft from the front property line.",
  "(B) No structure may exceed 30 ft in height.",
  "(C) This section does not apply to accessory structures except where the structure exceeds 120 sq ft.",
  '(D) "Setback" means the horizontal distance from the property line to the nearest building wall.',
].join("\n");

describe("deterministic provision extraction", () => {
  it("extracts thresholds, definitions, exceptions, and modalities", () => {
    const extraction = extractProvision({
      codeRef: "CLC 18.14.030",
      sectionNo: "18.14.030",
      heading: "Setbacks",
      text: SETBACK_TEXT,
    });

    expect(extraction.sentenceCount).toBe(4);
    expect(extraction.requirements).toHaveLength(4);
    expect(extraction.definitions).toHaveLength(1);
    expect(extraction.definitions[0]?.term).toBe("Setback");

    const front = extraction.requirements[0];
    expect(front?.threshold).toMatchObject({ value: 10, unit: "ft", operator: ">=" });
    expect(front?.kind).toBe("numerical_threshold");
    expect(front?.modality).toBe("required");
    expect(front?.confidence).toBe("explicit");

    const height = extraction.requirements[1];
    expect(height?.threshold).toMatchObject({ value: 30, unit: "ft", operator: "<=" });

    const accessory = extraction.requirements[2];
    expect(accessory?.exceptions[0]).toMatch(/structure exceeds 120/);
    expect(accessory?.ambiguities.map((entry) => entry.code)).toContain("unresolved_exception");
  });

  it("does not label a prohibitive maximum as discretionary", () => {
    const extraction = extractProvision({
      codeRef: "CLC 18.14.040",
      sectionNo: "18.14.040",
      heading: "Height",
      text: "No structure may exceed 30 ft in height.",
    });
    expect(extraction.requirements[0]?.ambiguities.map((entry) => entry.code)).not.toContain(
      "discretionary_language",
    );
  });

  it("records a missing unit instead of assuming one", () => {
    const extraction = extractProvision({
      codeRef: "CLC 1.1",
      sectionNo: "1.1",
      heading: "Test",
      text: "A fence shall be at least 6 units tall.",
    });
    // "units" is not a recognised unit: the number is captured but stays
    // unitless, and the ambiguity is reported rather than guessed.
    expect(extraction.requirements).toHaveLength(1);
    expect(extraction.requirements[0]?.threshold).toMatchObject({ value: 6, unit: null });
    expect(extraction.requirements[0]?.ambiguities.map((entry) => entry.code)).toContain("missing_unit");
  });

  it("splits a sentence after ft. but not inside a wrapped line", () => {
    const units = splitSentences("A wall shall be at least 10 ft. The next sentence starts here.");
    expect(units).toHaveLength(2);
    const wrapped = splitSentences("The wall shall be 10 ft. from the line.");
    expect(wrapped).toHaveLength(1);
  });

  it("segments numbered headings and attributes requirements correctly", () => {
    const regulation = segmentRegulation({
      codeRef: "CLC 18.14",
      text: [
        "18.14.030 Setbacks.",
        "(A) A structure shall be set back at least 10 ft from the front property line.",
        "(B) No structure may exceed 30 ft in height.",
        "",
        "18.14.040 Stories.",
        "(A) Structures shall not exceed 2 stories.",
      ].join("\n"),
    });
    expect(regulation.provisions).toHaveLength(2);
    expect(regulation.provisions[0]?.sectionNo).toBe("18.14.030");
    expect(regulation.provisions[1]?.sectionNo).toBe("18.14.040");
    expect(regulation.requirementCount).toBe(3);
    expect(regulation.provisions[1]?.requirements[0]?.threshold).toMatchObject({
      value: 2,
      unit: "stories",
      operator: "<=",
    });
  });

  it("labels an unsegmented extract instead of inventing section numbers", () => {
    const regulation = segmentRegulation({
      codeRef: "CLC 99",
      text: "A structure shall be set back at least 5 ft.",
    });
    expect(regulation.provisions[0]?.sectionNo).toBe("unsectioned");
    expect(regulation.ambiguities.map((entry) => entry.code)).toContain("unsegmented_source");
  });

  it("flags vague standards and cross-references for review", () => {
    const extraction = extractProvision({
      codeRef: "CLC 1.2",
      sectionNo: "1.2",
      heading: "Standards",
      text: "Adequate drainage shall be provided to the satisfaction of the director, as required by section 12.4.",
    });
    const codes = extraction.requirements.flatMap((requirement) =>
      requirement.ambiguities.map((entry) => entry.code),
    );
    expect(codes).toContain("vague_standard");
    expect(codes).toContain("cross_reference");
  });

  it("flags two thresholds in one sentence as blocking", () => {
    const extraction = extractProvision({
      codeRef: "CLC 1.3",
      sectionNo: "1.3",
      heading: "Range",
      text: "A structure shall be at least 10 ft and no more than 30 ft from the line.",
    });
    expect(extraction.requirements[0]?.ambiguities.map((entry) => entry.code)).toContain(
      "multiple_thresholds",
    );
    expect(extraction.requirements[0]?.ambiguities.find((entry) => entry.code === "multiple_thresholds")?.severity).toBe(
      "blocking",
    );
  });
});
