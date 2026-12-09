import type { DrawingExtractionMethod, DrawingPageInput, DrawingTextBox } from "./types";

/**
 * A small, hand-labelled synthetic drawing set used by the regression test and
 * the drawing benchmark script. Every sheet number, dimension, title, and
 * reference is invented for this repository. It is not a real plan set and it
 * does not establish real-world accuracy.
 */

function line(
  text: string,
  y: number,
  options: { x?: number; width?: number; method?: DrawingExtractionMethod } = {},
): DrawingTextBox {
  return {
    text,
    x: options.x ?? 0.05,
    y,
    width: options.width ?? 0.9,
    height: 0.018,
    ...(options.method ? { method: options.method } : {}),
  };
}

function page(
  pageNo: number,
  hasTextLayer: boolean,
  lines: DrawingTextBox[],
  method?: DrawingExtractionMethod,
): DrawingPageInput {
  return {
    pageNo,
    width: 612,
    height: 792,
    hasTextLayer,
    method,
    text: lines.map((box) => box.text).join("\n"),
    boxes: lines,
  };
}

export const SYNTHETIC_DRAWING_PAGES: DrawingPageInput[] = [
  page(1, true, [
    line("SHEET: G-001 COVER SHEET", 0.04),
    line("DRAWING INDEX", 0.12),
    line('A-101  FLOOR PLAN  1/8" = 1\'-0"', 0.18),
    line('A-201  ELEVATIONS  1/8" = 1\'-0"', 0.22),
    line('A-301  BUILDING SECTION  1/4" = 1\'-0"', 0.26),
    line('S-201  FOUNDATION PLAN  1/4" = 1\'-0"', 0.30),
    line('A-501  WALL SECTION  1 1/2" = 1\'-0"', 0.34),
    line("A-401  ROOF PLAN", 0.38),
    line("GENERAL NOTES", 0.48),
    line("1. All dimensions are to be verified by the contractor.", 0.52),
    line('SCALE: 1/8" = 1\'-0"', 0.60),
  ]),
  page(2, true, [
    line("SHEET: A-101 FLOOR PLAN", 0.04),
    line('SCALE: 1/8" = 1\'-0"', 0.12),
    line('LIVING ROOM 14\'-6" x 18\'-0"', 0.25, { method: "ocr_text" }),
    line('KITCHEN 12\'-0" x 10\'-6"', 0.30),
    line('BEDROOM 1 12\'-0" x 11\'-6"', 0.35),
    line('BATH 6\'-0" x 8\'-0"', 0.40),
    line('CEILING HEIGHT 9\'-0"', 0.45),
    line('DOOR 2\'-8" x 6\'-8"', 0.50),
    line("SEE A-501 FOR WALL SECTION", 0.60),
    line("DETAIL 3/A-501", 0.65),
    line("MATCH LINE A-201", 0.70),
  ]),
  page(
    3,
    true,
    [
      line("SHEET: A-201 ELEVATIONS", 0.04),
      line("BUILDING HEIGHT 24\u2019-8\u201d", 0.25),
      line("SIDING: FIBER CEMENT LAP, 7 INCH EXPOSURE", 0.32),
      line("ROOF PITCH 6:12", 0.38),
      line("SEE A-101 FOR PLANS", 0.48),
    ],
    "ocr_text",
  ),
  page(4, true, [
    line("SHEET: A-301 BUILDING SECTION", 0.04),
    line("PLATE HEIGHT 9'-0\"", 0.25),
    line("FOOTING DEPTH 3'-6\"", 0.32),
    line("REFER TO S-201 FOR FOUNDATION", 0.44),
  ]),
  page(5, true, [
    line("SHEET: S-201 FOUNDATION PLAN", 0.04),
    line("FOOTING 12 INCH x 24 INCH", 0.25),
    line("STEM WALL 8 INCH", 0.32),
    line("JOISTS 2x10 @ 16 INCH O.C.", 0.39),
    line("SEE A-301 FOR SECTION", 0.50),
  ]),
  page(6, true, [
    line("SHEET: A-501 WALL SECTION", 0.04),
    line("STUD SPACING 16 INCH O.C.", 0.25),
    line("MIN CLEARANCE 5'-0\"", 0.32),
    line("REFER TO A-101 FOR PLAN", 0.44),
  ]),
  page(7, true, [line("SHEET: A-401", 0.04), line("SLOPE 1/4 INCH PER FOOT", 0.25)]),
  page(8, false, []),
];

export interface DrawingBenchmarkExpectation {
  pageNo: number;
  millimetres: number;
  labelIncludes?: string;
}

export interface DrawingBenchmarkReferenceExpectation {
  pageNo: number;
  targetSheetKey: string;
  kind?: string;
}

export interface DrawingBenchmarkLabels {
  dataset: string;
  sheetNumbersByPage: Record<number, string | null>;
  titlesFromIndexByPage: Record<number, string>;
  measurements: DrawingBenchmarkExpectation[];
  references: DrawingBenchmarkReferenceExpectation[];
  /** Lines that state a ratio, scale, slope, pitch, or rate and must not become lengths. */
  ignoredRatioLines: number;
}

export const SYNTHETIC_DRAWING_LABELS: DrawingBenchmarkLabels = {
  dataset: "synthetic-hand-labelled-v1",
  sheetNumbersByPage: {
    1: "G-001",
    2: "A-101",
    3: "A-201",
    4: "A-301",
    5: "S-201",
    6: "A-501",
    7: "A-401",
    8: null,
  },
  titlesFromIndexByPage: { 7: "ROOF PLAN" },
  measurements: [
    { pageNo: 2, millimetres: 4419.6, labelIncludes: "LIVING ROOM" },
    { pageNo: 2, millimetres: 5486.4, labelIncludes: "LIVING ROOM" },
    { pageNo: 2, millimetres: 3657.6, labelIncludes: "KITCHEN" },
    { pageNo: 2, millimetres: 3200.4, labelIncludes: "KITCHEN" },
    { pageNo: 2, millimetres: 3657.6, labelIncludes: "BEDROOM" },
    { pageNo: 2, millimetres: 3505.2, labelIncludes: "BEDROOM" },
    { pageNo: 2, millimetres: 1828.8, labelIncludes: "BATH" },
    { pageNo: 2, millimetres: 2438.4, labelIncludes: "BATH" },
    { pageNo: 2, millimetres: 2743.2, labelIncludes: "CEILING" },
    { pageNo: 2, millimetres: 812.8, labelIncludes: "DOOR" },
    { pageNo: 2, millimetres: 2032, labelIncludes: "DOOR" },
    { pageNo: 3, millimetres: 7518.4, labelIncludes: "BUILDING HEIGHT" },
    { pageNo: 3, millimetres: 177.8, labelIncludes: "FIBER CEMENT" },
    { pageNo: 4, millimetres: 2743.2, labelIncludes: "PLATE HEIGHT" },
    { pageNo: 4, millimetres: 1066.8, labelIncludes: "FOOTING DEPTH" },
    { pageNo: 5, millimetres: 304.8, labelIncludes: "FOOTING" },
    { pageNo: 5, millimetres: 609.6, labelIncludes: "FOOTING" },
    { pageNo: 5, millimetres: 203.2, labelIncludes: "STEM WALL" },
    { pageNo: 5, millimetres: 406.4, labelIncludes: "JOISTS" },
    { pageNo: 6, millimetres: 406.4, labelIncludes: "STUD SPACING" },
    { pageNo: 6, millimetres: 1524, labelIncludes: "MIN CLEARANCE" },
  ],
  references: [
    { pageNo: 2, targetSheetKey: "A501", kind: "sheet" },
    { pageNo: 2, targetSheetKey: "A501", kind: "detail" },
    { pageNo: 3, targetSheetKey: "A101", kind: "sheet" },
    { pageNo: 4, targetSheetKey: "S201", kind: "sheet" },
    { pageNo: 5, targetSheetKey: "A301", kind: "sheet" },
    { pageNo: 6, targetSheetKey: "A101", kind: "sheet" },
  ],
  // Six scale/index lines on the cover, one scale line on page 2, the roof
  // pitch on page 3, and the per-foot slope on page 7.
  ignoredRatioLines: 9,
};
