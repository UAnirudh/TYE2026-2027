import { describe, expect, it } from "vitest";
import { buildDrawingModel, extractPdf, normalizeBoxes } from "@civiclayer/document-intelligence";
import { buildDocuments, type DrawingSpec } from "@/lib/seed/drawings";

/**
 * The synthetic seed writer produces real PDF content streams. This test runs
 * the actual extractor and the drawing model over those pages, so a change to
 * PDF coordinates, line grouping, or title-block extraction is caught without a
 * browser.
 */
const SPEC: DrawingSpec = {
  municipality: "Cedarbrook",
  address: "118 Cedar Avenue",
  parcelId: "042-118-001",
  zoning: "R-1",
  lotAreaSqft: 7200,
  footprintSqft: 1450,
  proposedAreaSqft: 2450,
  heightFt: 27,
  stories: 2,
  frontSetbackFt: 20,
  northSetbackFt: 6,
  southSetbackFt: 5,
  rearSetbackFt: 25,
  revisionDate: "2026-11-02",
  energyEdition: "2021 CEDARBROOK ENERGY CODE",
  aduAreaSqft: 650,
  sheetNumbers: true,
};

function modelFor(buffer: Buffer) {
  const extraction = extractPdf(buffer);
  return buildDrawingModel(
    extraction.pages.map((page) => ({
      pageNo: page.pageNo,
      width: page.width,
      height: page.height,
      text: page.text,
      hasTextLayer: page.hasTextLayer,
      boxes: normalizeBoxes(page).map((box) => ({
        text: box.text,
        x: box.x,
        y: box.y,
        width: box.width,
        height: box.height,
      })),
      method: "native_text" as const,
    })),
  );
}

describe("drawing model over generated PDFs", () => {
  it("reads sheet identity and explicit dimensions from a real text-layer site plan", () => {
    const documents = buildDocuments(SPEC);
    const sitePlan = documents.find((document) => document.category === "site_plan");
    expect(sitePlan).toBeDefined();

    const model = modelFor(sitePlan!.buffer);
    expect(model.pageCount).toBe(2);
    expect(model.stats.textLayerPages).toBe(2);

    const first = model.sheets[0];
    expect(first.sheetNumber).toBe("A1.0");
    expect(first.title).toBe("SITE PLAN");
    expect(first.titleSource).toBe("title_block");
    expect(first.measurements.length).toBeGreaterThan(0);
    expect(model.stats.ignoredRatioLines).toBeGreaterThan(0);

    const front = first.measurements.find((measurement) => measurement.label?.includes("FRONT SETBACK"));
    expect(front).toBeDefined();
    expect(front!.millimetres).toBeCloseTo(20 * 304.8, 1);
    expect(front!.box).not.toBeNull();
    expect(front!.box!.x).toBeGreaterThanOrEqual(0);
    expect(front!.box!.x).toBeLessThanOrEqual(1);
    expect(front!.box!.width).toBeGreaterThan(0);

    // A scale ratio is not a dimension.
    expect(first.measurements.some((measurement) => measurement.raw.includes("1/8"))).toBe(false);

    const second = model.sheets[1];
    expect(second.sheetNumber).toBe("A1.1");
    expect(second.title).toBe("SITE NOTES");
  });

  it("reads the building height from the generated elevation without inventing a value", () => {
    const documents = buildDocuments(SPEC);
    const elevation = documents.find((document) => document.category === "elevation");
    expect(elevation).toBeDefined();

    const model = modelFor(elevation!.buffer);
    expect(model.sheets[0].sheetNumber).toBe("A3.0");
    expect(model.sheets[0].title).toBe("ELEVATIONS");
    const height = model.sheets[0].measurements.find((measurement) => measurement.label?.includes("BUILDING HEIGHT"));
    expect(height).toBeDefined();
    expect(height!.millimetres).toBeCloseTo(27 * 304.8, 1);
  });

  it("keeps the original authoring values when a sheet has no sheet-number title block", () => {
    const documents = buildDocuments({ ...SPEC, sheetNumbers: false });
    const floor = documents.find((document) => document.category === "floor_plan");
    expect(floor).toBeDefined();
    const model = modelFor(floor!.buffer);
    expect(model.sheets[0].sheetNumber).toBeNull();
    expect(model.sheets[0].measurements.length).toBeGreaterThan(0);
    expect(model.warnings.some((warning) => warning.code === "no_sheet_numbers")).toBe(true);
  });
});
