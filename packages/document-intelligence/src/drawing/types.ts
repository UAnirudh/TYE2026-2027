/**
 * Serialisable types for the architectural drawing model.
 *
 * The model is a text-layer representation only. Coordinates are normalised
 * page rectangles (origin top-left, 0..1), matching the viewer's evidence
 * overlay. Nothing in this module infers geometry, scale, or code compliance.
 */

export type DrawingExtractionMethod = "native_text" | "ocr_text" | "vector" | "vision" | "hybrid";

export interface DrawingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawingTextBox extends DrawingBox {
  text: string;
  method?: DrawingExtractionMethod;
}

export interface DrawingPageInput {
  pageNo: number;
  width: number;
  height: number;
  text: string;
  hasTextLayer: boolean;
  boxes: DrawingTextBox[];
  /** Default method for boxes that do not name one. */
  method?: DrawingExtractionMethod;
}

export interface DrawingTextRun {
  text: string;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

export interface DrawingRegion {
  id: string;
  pageNo: number;
  /** A layout grouping only. It is not a semantic room or drawing area. */
  kind: "text_block" | "title_block";
  box: DrawingBox | null;
  text: string;
  textRuns: DrawingTextRun[];
}

export interface DrawingMeasurement {
  id: string;
  pageNo: number;
  regionId: string | null;
  raw: string;
  label: string | null;
  display: string;
  millimetres: number;
  system: "imperial" | "metric";
  alternates: { raw: string; display: string; millimetres: number }[];
  contradiction: boolean;
  notes: string[];
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

export interface DrawingRejectedMeasurement {
  id: string;
  pageNo: number;
  raw: string;
  label: string | null;
  reason: string;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

export type DrawingReferenceKind = "sheet" | "detail" | "section" | "elevation" | "plan" | "callout";

export interface DrawingReference {
  id: string;
  pageNo: number;
  regionId: string | null;
  raw: string;
  targetSheetNumber: string;
  targetSheetKey: string;
  targetSheetTitle: string | null;
  targetPageNo: number | null;
  kind: DrawingReferenceKind;
  verb: string;
  resolved: boolean;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

export interface DrawingIndexEntry {
  id: string;
  pageNo: number;
  sheetNumber: string;
  sheetKey: string;
  title: string;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

export interface DrawingRelationship {
  id: string;
  basis: "explicit_reference" | "index_entry";
  fromPageNo: number;
  toPageNo: number | null;
  toSheetNumber: string;
  toSheetKey: string;
  kind: DrawingReferenceKind | "index";
  raw: string;
  resolved: boolean;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

export interface DrawingWarning {
  code: string;
  message: string;
  pageNo: number | null;
}

export interface DrawingSheet {
  pageNo: number;
  width: number;
  height: number;
  hasTextLayer: boolean;
  sheetNumber: string | null;
  sheetKey: string | null;
  title: string | null;
  titleSource: "title_block" | "index_inferred" | "none";
  regions: DrawingRegion[];
  measurements: DrawingMeasurement[];
  rejectedMeasurements: DrawingRejectedMeasurement[];
  references: DrawingReference[];
  warnings: DrawingWarning[];
}

export interface DrawingStats {
  pages: number;
  textLayerPages: number;
  sheetsIdentified: number;
  measurements: number;
  rejectedMeasurements: number;
  contradictions: number;
  references: number;
  unresolvedReferences: number;
  indexEntries: number;
  unresolvedIndexEntries: number;
  ignoredRatioLines: number;
  ignoredBearingLines: number;
}

export interface DrawingModelSource {
  documentId?: string | null;
  versionId?: string | null;
}

export interface DrawingDocument {
  schemaVersion: "1.0";
  /** The stored document this model was built from; null for an ad-hoc input. */
  documentId: string | null;
  /** The stored document version; null for an ad-hoc input. */
  versionId: string | null;
  /** Extracted objects are unverified until a person checks them. */
  verificationStatus: "unverified";
  pageCount: number;
  sheets: DrawingSheet[];
  indexEntries: DrawingIndexEntry[];
  relationships: DrawingRelationship[];
  warnings: DrawingWarning[];
  stats: DrawingStats;
  disclaimer: string;
}
