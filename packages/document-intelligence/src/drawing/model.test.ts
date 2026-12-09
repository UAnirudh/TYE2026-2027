import { describe, expect, it } from "vitest";
import { SYNTHETIC_DRAWING_LABELS, SYNTHETIC_DRAWING_PAGES } from "./benchmark-fixtures";
import { evaluateDrawingExtraction } from "./benchmark";
import { buildDrawingModel, drawingSheetKey } from "./model";
import type { DrawingPageInput, DrawingTextBox } from "./types";

function textBox(text: string, y: number, x = 0.05, width = 0.9): DrawingTextBox {
  return { text, x, y, width, height: 0.018 };
}

function page(pageNo: number, lines: string[], hasTextLayer = true): DrawingPageInput {
  const boxes = lines.map((text, index) => textBox(text, 0.05 + index * 0.05));
  return {
    pageNo,
    width: 612,
    height: 792,
    hasTextLayer,
    text: lines.join("\n"),
    boxes: hasTextLayer ? boxes : [],
  };
}

describe("buildDrawingModel", () => {
  it("builds a hierarchical sheet model with titles, measurements, and references", () => {
    const model = buildDrawingModel(SYNTHETIC_DRAWING_PAGES);

    expect(model.schemaVersion).toBe("1.0");
    expect(model.documentId).toBeNull();
    expect(model.versionId).toBeNull();
    expect(model.verificationStatus).toBe("unverified");
    expect(model.pageCount).toBe(8);
    expect(model.sheets).toHaveLength(8);
    expect(model.stats).toMatchObject({
      pages: 8,
      textLayerPages: 7,
      sheetsIdentified: 7,
      measurements: 21,
      rejectedMeasurements: 0,
      contradictions: 0,
      references: 6,
      unresolvedReferences: 0,
      indexEntries: 6,
      unresolvedIndexEntries: 0,
      ignoredRatioLines: 9,
      ignoredBearingLines: 0,
    });

    const cover = model.sheets[0];
    expect(cover.sheetNumber).toBe("G-001");
    expect(cover.title).toBe("COVER SHEET");
    expect(cover.titleSource).toBe("title_block");
    expect(cover.regions.some((region) => region.kind === "title_block")).toBe(true);

    const floorPlan = model.sheets[1];
    expect(floorPlan.sheetNumber).toBe("A-101");
    expect(floorPlan.title).toBe("FLOOR PLAN");
    expect(floorPlan.measurements).toHaveLength(11);
    expect(floorPlan.references).toHaveLength(2);
    expect(floorPlan.references.map((reference) => reference.kind).sort()).toEqual(["detail", "sheet"]);
    expect(floorPlan.references.every((reference) => reference.resolved)).toBe(true);
    expect(floorPlan.references.every((reference) => reference.targetPageNo === 6)).toBe(true);

    const livingRoom = floorPlan.measurements.find((measurement) => measurement.raw.includes(`14'-6"`));
    expect(livingRoom?.millimetres).toBeCloseTo(4419.6, 3);
    expect(livingRoom?.method).toBe("ocr_text");
    expect(livingRoom?.regionId).toMatch(/^region:2:/);
    expect(livingRoom?.box).not.toBeNull();

    const roof = model.sheets[6];
    expect(roof.sheetNumber).toBe("A-401");
    expect(roof.title).toBe("ROOF PLAN");
    expect(roof.titleSource).toBe("index_inferred");
    expect(roof.title).toBe(SYNTHETIC_DRAWING_LABELS.titlesFromIndexByPage[7]);

    const scanned = model.sheets[7];
    expect(scanned.sheetNumber).toBeNull();
    expect(scanned.measurements).toHaveLength(0);
    expect(scanned.regions).toHaveLength(0);
    expect(scanned.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining(["no_text_layer", "sheet_number_missing", "title_missing"]),
    );
  });

  it("records index entries and both relationship bases without inventing a target", () => {
    const model = buildDrawingModel(SYNTHETIC_DRAWING_PAGES);
    expect(model.indexEntries).toHaveLength(6);
    expect(model.indexEntries.map((entry) => entry.sheetNumber)).toEqual([
      "A-101",
      "A-201",
      "A-301",
      "S-201",
      "A-501",
      "A-401",
    ]);
    expect(model.relationships.filter((relationship) => relationship.basis === "index_entry")).toHaveLength(6);
    expect(model.relationships.filter((relationship) => relationship.basis === "explicit_reference")).toHaveLength(6);
    expect(model.relationships.every((relationship) => relationship.resolved)).toBe(true);
    expect(model.warnings.some((warning) => warning.code === "unresolved_references")).toBe(false);
  });

  it("marks a reference to a missing sheet as unresolved and keeps the stated value", () => {
    const model = buildDrawingModel([
      page(1, ["SHEET: G-001 COVER SHEET", "DRAWING INDEX", "A-101 FLOOR PLAN", "A-901 ROOF DETAIL"]),
      page(2, ["SHEET: A-101 FLOOR PLAN", "SEE A-901 FOR ROOF DETAIL"]),
    ]);
    const reference = model.sheets[1].references[0];
    expect(reference.targetSheetNumber).toBe("A-901");
    expect(reference.targetPageNo).toBeNull();
    expect(reference.resolved).toBe(false);
    expect(model.stats.unresolvedReferences).toBe(1);
    expect(model.stats.unresolvedIndexEntries).toBe(1);
    expect(model.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining(["unresolved_index_entry", "unresolved_references"]),
    );
    expect(model.sheets[1].warnings.map((warning) => warning.code)).toContain("unresolved_reference");
  });

  it("keeps a dual-unit contradiction on one measurement and preserves both values", () => {
    const model = buildDrawingModel([page(1, ["SHEET: A-101 SITE PLAN", `SIDE SETBACK 12'-6" (3500 mm)`])]);
    const measurement = model.sheets[0].measurements[0];
    expect(measurement.contradiction).toBe(true);
    expect(measurement.millimetres).toBeCloseTo(3810, 3);
    expect(measurement.alternates).toHaveLength(1);
    expect(measurement.alternates[0].millimetres).toBe(3500);
    expect(model.stats.contradictions).toBe(1);
  });

  it("does not scan a page without text or boxes", () => {
    const model = buildDrawingModel([
      {
        pageNo: 1,
        width: 612,
        height: 792,
        hasTextLayer: false,
        text: "",
        boxes: [],
      },
    ]);
    expect(model.stats.measurements).toBe(0);
    expect(model.stats.sheetsIdentified).toBe(0);
    expect(model.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining(["no_text_layer_document", "no_sheet_numbers"]),
    );
    expect(model.disclaimer).toContain("does not scale drawings");
  });

  it("is deterministic for the same input", () => {
    const first = JSON.stringify(buildDrawingModel(SYNTHETIC_DRAWING_PAGES));
    const second = JSON.stringify(buildDrawingModel(SYNTHETIC_DRAWING_PAGES));
    expect(second).toBe(first);
  });

  it("normalises sheet comparison keys without merging the wrong sheets", () => {
    expect(drawingSheetKey("A-101")).toBe("A101");
    expect(drawingSheetKey("a101")).toBe("A101");
    expect(drawingSheetKey("A 101")).toBe("A101");
    expect(drawingSheetKey("A-1.0")).toBe("A1.0");
    expect(drawingSheetKey("A1.0")).toBe("A1.0");
  });
});

describe("drawing extraction benchmark", () => {
  it("matches the hand-labelled synthetic set without extra or missing dimensions", () => {
    const result = evaluateDrawingExtraction(SYNTHETIC_DRAWING_PAGES, SYNTHETIC_DRAWING_LABELS);
    console.log(`[drawing-benchmark] ${JSON.stringify(result)}`);

    expect(result.measurements).toMatchObject({
      expected: 21,
      extracted: 21,
      matched: 21,
      precision: 1,
      recall: 1,
    });
    expect(result.references).toMatchObject({
      expected: 6,
      extracted: 6,
      matched: 6,
      precision: 1,
      recall: 1,
      unresolved: 0,
    });
    expect(result.sheets).toMatchObject({ expected: 8, matched: 8, accuracy: 1 });
    expect(result.titlesFromIndex).toMatchObject({ expected: 1, matched: 1 });
    expect(result.ocrTextMeasurements).toMatchObject({ expected: 2, matched: 2 });
    expect(result.ignoredRatioLines).toEqual({ expected: 9, actual: 9, matched: true });
    expect(result.rejectedMeasurements).toBe(0);
    expect(result.contradictions).toBe(0);
    expect(result.indexEntries).toBe(6);
    expect(result.dataset).toBe("synthetic-hand-labelled-v1");
    expect(result.limitations).toContain("not evidence of real-world");
  });
});
