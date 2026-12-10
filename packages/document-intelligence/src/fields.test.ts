import { describe, expect, it } from "vitest";
import type { ExtractedPage } from "./pdf/extract";
import { extractFields } from "./fields";

function page(text: string): ExtractedPage {
  return { pageNo: 1, width: 612, height: 792, rotation: 0, text, hasTextLayer: true, boxes: [], warnings: [] };
}

describe("energy code edition extraction", () => {
  it("captures the full adopted edition, not only the year", () => {
    // Regression: the extractor used to store "2021", so the ENERGY-CODE-EDITION
    // rule compared a year with "2021 Cedarbrook Energy Code" and always failed.
    const fields = extractFields([page("ENERGY CODE: 2021 Cedarbrook Energy Code\nCEILING INSULATION R-49")]);
    const edition = fields.find((field) => field.fieldKey === "energy_code_edition");
    expect(edition).toBeDefined();
    expect(edition?.rawValue.toLowerCase()).toBe("2021 cedarbrook energy code");
    expect(edition?.normalizedValue.toLowerCase()).toContain("2021 cedarbrook energy code");
  });

  it("captures a state edition with the same shape", () => {
    const fields = extractFields([page("ENERGY CODE: 2021 Washington State Energy Code")]);
    const edition = fields.find((field) => field.fieldKey === "energy_code_edition");
    expect(edition?.normalizedValue.toLowerCase()).toBe("2021 washington state energy code");
  });
});
