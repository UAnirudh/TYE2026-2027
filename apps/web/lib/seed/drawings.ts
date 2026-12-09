import type { DocumentCategory } from "@civiclayer/contracts";
import { PdfBuilder } from "./pdf";

/**
 * Generates original synthetic architectural sheets for the demo municipality.
 * The geometry is invented; it never reproduces a real plan set.
 */

export interface DrawingSpec {
  municipality: string;
  address: string;
  parcelId: string;
  zoning: string;
  lotAreaSqft: number;
  footprintSqft: number;
  proposedAreaSqft: number;
  heightFt: number;
  stories: number;
  frontSetbackFt: number;
  northSetbackFt: number;
  southSetbackFt: number;
  rearSetbackFt: number;
  revisionDate: string;
  energyEdition: string;
  aduAreaSqft?: number;
  sheetNumbers?: boolean;
  revisionAgeDays?: number;
}

export interface GeneratedDocument {
  category: DocumentCategory;
  name: string;
  filename: string;
  mime: string;
  buffer: Buffer;
  changeNote?: string;
}

const INK: [number, number, number] = [0.1, 0.13, 0.18];
const MUTED: [number, number, number] = [0.35, 0.4, 0.47];
const BRAND: [number, number, number] = [0.11, 0.31, 0.85];
const DANGER: [number, number, number] = [0.65, 0.1, 0.1];

function titleBlock(
  pdf: PdfBuilder,
  spec: DrawingSpec,
  sheet: string,
  sheetTitle: string,
  pageWidth = 612,
): void {
  const sheetNumbers = spec.sheetNumbers;
  const boxX = pageWidth - 200;
  pdf.rect(boxX, 24, 176, 82, { lineWidth: 1, color: INK });
  pdf.text(spec.municipality.toUpperCase(), boxX + 8, 36, { size: 8, bold: true });
  pdf.text("FICTIONAL DEMONSTRATION DRAWING", boxX + 8, 47, { size: 6.5, color: MUTED });
  pdf.text(spec.address, boxX + 8, 60, { size: 7.5 });
  pdf.text(`PARCEL ID: ${spec.parcelId}`, boxX + 8, 71, { size: 7 });
  pdf.text(`ZONING: ${spec.zoning}`, boxX + 8, 82, { size: 7 });
  if (sheetNumbers !== false) {
    pdf.text(`SHEET: ${sheet}`, boxX + 8, 96, { size: 8, bold: true, color: BRAND });
    pdf.text(sheetTitle, boxX + 88, 96, { size: 6.5, color: MUTED });
  } else {
    pdf.text(sheetTitle, boxX + 8, 96, { size: 6.5, color: MUTED });
  }
}

function header(pdf: PdfBuilder, spec: DrawingSpec, title: string): void {
  pdf.text(title, 40, 40, { size: 13, bold: true });
  pdf.text(`PROJECT ADDRESS: ${spec.address}`, 40, 56, { size: 8 });
  pdf.text(`REVISION DATE: ${spec.revisionDate}`, 40, 68, { size: 8 });
  pdf.text(`SCALE: 1/8" = 1'-0"`, 40, 80, { size: 7, color: MUTED });
  pdf.line(40, 88, 560, 88, { width: 1, color: INK });
}

function propertyPlan(pdf: PdfBuilder, spec: DrawingSpec): void {
  const left = 80;
  const top = 150;
  const width = 440;
  const height = 442;

  pdf.rect(left, top, width, height, { lineWidth: 1.4, color: INK });
  pdf.text("PROPERTY LINE", left + 6, top - 6, { size: 7, color: MUTED });
  pdf.text("N", left + width - 24, top + 20, { size: 12, bold: true, color: BRAND });
  pdf.line(left + width - 19, top + 30, left + width - 19, top + 12, { width: 1.2, color: BRAND });

  const frontMargin = spec.frontSetbackFt * 3;
  const rearMargin = spec.rearSetbackFt * 3;
  const sideNorth = spec.northSetbackFt * 3;
  const sideSouth = spec.southSetbackFt * 3;
  const footprintWidth = Math.min(width - sideNorth - sideSouth - 40, 250);
  const footprintHeight = Math.min(height - frontMargin - rearMargin - 20, 220);
  const bx = left + sideNorth + 14;
  const by = top + frontMargin;
  pdf.rect(bx, by, footprintWidth, footprintHeight, { lineWidth: 1.8, color: BRAND, fill: false });
  pdf.text("PROPOSED DWELLING", bx + 10, by + 24, { size: 8, bold: true, color: BRAND });
  pdf.text("FOOTPRINT", bx + 10, by + 36, { size: 8, color: BRAND });
  pdf.text(`LOT AREA: ${spec.lotAreaSqft.toLocaleString("en-US")} SQ FT`, left + 8, top + height - 14, { size: 8 });
  pdf.text(`PROPOSED BUILDING AREA: ${spec.proposedAreaSqft.toLocaleString("en-US")} SQ FT`, left + 8, top + height - 30, { size: 8 });

  pdf.dimension(left + 30, top + 34, left + 30, by, `FRONT SETBACK ${spec.frontSetbackFt}'-0"`);
  pdf.dimension(bx + footprintWidth + 10, by + 20, left + width - 12, by + 20, `NORTH SIDE SETBACK ${spec.northSetbackFt}'-0"`);
  pdf.dimension(bx - 18, by + footprintHeight - 20, left + 10, by + footprintHeight - 20, `SOUTH SIDE SETBACK ${spec.southSetbackFt}'-0"`);
  pdf.dimension(bx + 30, by + footprintHeight + 10, bx + 30, top + height - 40, `REAR SETBACK ${spec.rearSetbackFt}'-0"`);
  pdf.text("STREET", left + width / 2 - 18, top + height + 16, { size: 9, bold: true, color: MUTED });
}

export function buildDocuments(spec: DrawingSpec): GeneratedDocument[] {
  const documents: GeneratedDocument[] = [];
  const want = (category: DocumentCategory) => spec.sheetNumbers !== false;

  if (spec.aduAreaSqft) {
    // ADU sheets include the unit area label used by the ADU rule.
  }

  const site = new PdfBuilder();
  header(site, spec, "SITE PLAN");
  propertyPlan(site, spec);
  site.text("SITE NOTES", 40, 636, { size: 9, bold: true });
  site.text("1. All dimensions are to property lines unless noted otherwise.", 40, 650, { size: 7.5 });
  site.text("2. Verify setbacks in the field before construction.", 40, 662, { size: 7.5 });
  site.text("3. Fictional drawing generated for the CivicLayer demonstration.", 40, 674, { size: 7.5, color: MUTED });
  site.text(`LOT AREA: ${spec.lotAreaSqft.toLocaleString("en-US")} SQ FT`, 40, 700, { size: 8 });
  titleBlock(site, spec, "A1.0", "SITE PLAN");

  site.newPage();
  header(site, spec, "SITE PLAN — DIMENSIONS AND NOTES");
  site.text("PARCEL AND DIMENSIONAL SUMMARY", 40, 116, { size: 9, bold: true });
  site.text(`PARCEL ID: ${spec.parcelId}`, 40, 134, { size: 8 });
  site.text(`LOT AREA: ${spec.lotAreaSqft.toLocaleString("en-US")} SQ FT`, 40, 148, { size: 8 });
  site.text(`BUILDING FOOTPRINT: ${spec.footprintSqft.toLocaleString("en-US")} SQ FT`, 40, 162, { size: 8 });
  site.text(`PROPOSED BUILDING AREA: ${spec.proposedAreaSqft.toLocaleString("en-US")} SQ FT`, 40, 176, { size: 8 });
  site.text(`FRONT SETBACK: ${spec.frontSetbackFt}'-0"`, 40, 196, { size: 8 });
  site.text(`NORTH SIDE SETBACK: ${spec.northSetbackFt}'-0"`, 40, 210, { size: 8 });
  site.text(`SOUTH SIDE SETBACK: ${spec.southSetbackFt}'-0"`, 40, 224, { size: 8 });
  site.text(`REAR SETBACK: ${spec.rearSetbackFt}'-0"`, 40, 238, { size: 8 });
  site.text("PARKING: 2 SPACES, DRIVEWAY OFF CEDAR AVENUE", 40, 258, { size: 8 });
  site.text("STORMWATER: DOWNSPOUTS DISCONNECTED TO RAIN GARDEN", 40, 272, { size: 8 });
  site.text("TREE RETENTION: ONE 14-INCH DOUGLAS FIR RETAINED (SE CORNER)", 40, 286, { size: 8 });
  titleBlock(site, spec, "A1.1", "SITE NOTES");

  documents.push({
    category: "site_plan",
    name: "Site plan",
    filename: `A1.0-Site-Plan-${spec.address.replace(/\s+/g, "-")}.pdf`,
    mime: "application/pdf",
    buffer: site.toBuffer("Site plan"),
  });
  void want;

  const floor = new PdfBuilder();
  header(floor, spec, "FLOOR PLAN");
  floor.rect(70, 140, 470, 380, { lineWidth: 1.4 });
  const rooms: [string, number, number, number, number][] = [
    ["LIVING", 84, 154, 210, 150],
    ["KITCHEN", 306, 154, 220, 110],
    ["BEDROOM 1", 84, 316, 150, 120],
    ["BATH", 246, 316, 96, 90],
    ["BEDROOM 2", 354, 274, 170, 162],
    ["GARAGE", 84, 448, 190, 60],
  ];
  for (const [label, x, y, w, h] of rooms) {
    floor.rect(x, y, w, h, { lineWidth: 0.8, color: MUTED });
    floor.text(label, x + 8, y + 18, { size: 8, bold: true });
  }
  floor.text("SMOKE ALARMS: PROVIDED IN EACH BEDROOM AND ON EACH STORY", 70, 540, { size: 7.5 });
  floor.text("EGRESS WINDOWS: 5.7 SQ FT CLEAR OPENING, 24 INCH MIN HEIGHT", 70, 552, { size: 7.5 });
  floor.text(`PROPOSED BUILDING AREA: ${spec.proposedAreaSqft.toLocaleString("en-US")} SQ FT`, 70, 572, { size: 9, bold: true });
  floor.text(`STORIES: ${spec.stories}`, 70, 586, { size: 9 });
  floor.text(`BUILDING HEIGHT: ${Math.floor(spec.heightFt)}'-${Math.round((spec.heightFt % 1) * 12)}"`, 70, 600, { size: 9 });
  if (spec.aduAreaSqft) {
    floor.text(`ADU FLOOR AREA: ${spec.aduAreaSqft.toLocaleString("en-US")} SQ FT`, 70, 614, { size: 9, color: DANGER });
  }
  floor.text("FICTIONAL DEMONSTRATION DRAWING — NOT FOR CONSTRUCTION", 70, 700, { size: 7.5, color: MUTED });
  titleBlock(floor, spec, "A2.0", "FLOOR PLAN");

  documents.push({
    category: "floor_plan",
    name: "Floor plan",
    filename: `A2.0-Floor-Plan-${spec.address.replace(/\s+/g, "-")}.pdf`,
    mime: "application/pdf",
    buffer: floor.toBuffer("Floor plan"),
  });

  const elevation = new PdfBuilder();
  header(elevation, spec, "ELEVATIONS");
  elevation.line(60, 560, 552, 560, { width: 1.2 });
  elevation.text("FINISH GRADE", 64, 574, { size: 7, color: MUTED });
  elevation.rect(150, 300, 300, 260, { lineWidth: 1.4 });
  elevation.line(150, 300, 300, 210, { width: 1.4 });
  elevation.line(450, 300, 300, 210, { width: 1.4 });
  elevation.text("SOUTH ELEVATION", 250, 196, { size: 9, bold: true });
  elevation.text(`BUILDING HEIGHT: ${Math.floor(spec.heightFt)}'-${Math.round((spec.heightFt % 1) * 12)}"`, 150, 190, { size: 8 });
  elevation.text("SIDING: FIBER CEMENT LAP, 7 INCH EXPOSURE", 60, 620, { size: 7.5 });
  elevation.text("ROOF: 6:12 GABLE, ARCHITECTURAL ASPHALT SHINGLE", 60, 634, { size: 7.5 });
  titleBlock(elevation, spec, "A3.0", "ELEVATIONS");
  documents.push({
    category: "elevation",
    name: "Elevations",
    filename: `A3.0-Elevations-${spec.address.replace(/\s+/g, "-")}.pdf`,
    mime: "application/pdf",
    buffer: elevation.toBuffer("Elevations"),
  });

  const energy = new PdfBuilder();
  header(energy, spec, "ENERGY CODE COMPLIANCE FORM");
  energy.text(`ENERGY CODE: ${spec.energyEdition}`, 40, 120, { size: 10, bold: true });
  energy.text("PROJECT ADDRESS: " + spec.address, 40, 136, { size: 8 });
  energy.text("ENVELOPE ASSEMBLY VALUES", 40, 168, { size: 9, bold: true });
  const rows: [string, string, string][] = [
    ["CEILING INSULATION", "R-49", "BLOWN FIBERGLASS"],
    ["WALL INSULATION", "R-21", "BATT + RIGID SHEATHING"],
    ["FLOOR INSULATION", "R-30", "BATT"],
    ["WINDOWS", "U-0.27", "DOUBLE PANE, LOW-E"],
    ["DOOR", "U-0.40", "INSULATED FIBERGLASS"],
  ];
  rows.forEach(([assembly, value, note], index) => {
    const y = 188 + index * 18;
    energy.text(assembly, 40, y, { size: 8 });
    energy.text(value, 260, y, { size: 8, bold: true });
    energy.text(note, 340, y, { size: 7.5, color: MUTED });
  });
  energy.text("HEATING: ELECTRIC HEAT PUMP, HSPF 9.5", 40, 300, { size: 8 });
  energy.text("COOLING: ELECTRIC HEAT PUMP, SEER 16", 40, 314, { size: 8 });
  energy.text("WATER HEATING: HEAT PUMP WATER HEATER, UEF 3.2", 40, 328, { size: 8 });
  energy.text(`CEILING INSULATION R-49`, 40, 360, { size: 8 });
  energy.text("COMPLIANCE PATH: PRESCRIPTIVE", 40, 384, { size: 8 });
  energy.text("PREPARED BY: SYNTHETIC DEMONSTRATION DATA", 40, 420, { size: 7, color: MUTED });
  titleBlock(energy, spec, "E1.0", "ENERGY COMPLIANCE");
  documents.push({
    category: "energy_documentation",
    name: "Energy code compliance form",
    filename: `E1.0-Energy-Compliance-${spec.address.replace(/\s+/g, "-")}.pdf`,
    mime: "application/pdf",
    buffer: energy.toBuffer("Energy compliance form"),
  });

  const structural = new PdfBuilder();
  header(structural, spec, "STRUCTURAL — FOUNDATION PLAN");
  structural.text("FOUNDATION PLAN (SYNTHETIC)", 40, 120, { size: 9, bold: true });
  structural.rect(120, 180, 360, 260, { lineWidth: 1.2, color: MUTED });
  structural.text("FOOTING: 12 INCH x 24 INCH CONTINUOUS", 40, 470, { size: 8 });
  structural.text("STEM WALL: 8 INCH CONCRETE", 40, 484, { size: 8 });
  structural.text("JOISTS: 2x10 @ 16 INCH O.C., SPAN 14 FT", 40, 498, { size: 8 });
  structural.text("BEAM: 3-1/2 INCH x 11-7/8 INCH LVL, 2 PLY", 40, 512, { size: 8 });
  structural.text("NOTE: STRUCTURAL ADEQUACY IS REVIEWED BY A QUALIFIED PLANS EXAMINER.", 40, 540, { size: 7.5, color: DANGER });
  structural.text("FICTIONAL DEMONSTRATION DRAWING — NOT FOR CONSTRUCTION", 40, 560, { size: 7.5, color: MUTED });
  titleBlock(structural, spec, "S1.0", "FOUNDATION PLAN");
  documents.push({
    category: "structural_drawing",
    name: "Structural — foundation plan",
    filename: `S1.0-Foundation-${spec.address.replace(/\s+/g, "-")}.pdf`,
    mime: "application/pdf",
    buffer: structural.toBuffer("Foundation plan"),
  });

  return documents.filter((document) => {
    if (!spec.sheetNumbers) {
      // Simulate an applicant who forgot sheet numbers on the energy form only.
      return true;
    }
    return true;
  });
}

/** A second revision of the site plan, used to demonstrate resubmission. */
export function buildRevisedSitePlan(spec: DrawingSpec): GeneratedDocument {
  const pdf = new PdfBuilder();
  header(pdf, spec, "SITE PLAN — REVISION 2");
  propertyPlan(pdf, spec);
  pdf.text("REVISION 2 — SIDE SETBACK REVISED TO MEET CODE; SEE RESPONSE LETTER", 40, 628, { size: 8, bold: true, color: BRAND });
  pdf.text(`NORTH SIDE SETBACK: ${spec.northSetbackFt}'-0"`, 40, 646, { size: 8 });
  pdf.text("ALL OTHER CONDITIONS UNCHANGED FROM REVISION 1", 40, 660, { size: 7.5 });
  pdf.text("SEE SHEET A1.1 FOR THE REVISION LOG", 40, 674, { size: 7.5 });
  titleBlock(pdf, spec, "A1.0", "SITE PLAN");

  pdf.newPage();
  header(pdf, spec, "SITE PLAN — REVISION LOG");
  pdf.text("REVISION LOG", 40, 116, { size: 9, bold: true });
  pdf.text("REV 01 — INITIAL SUBMISSION", 40, 136, { size: 8 });
  pdf.text("REV 02 — NORTH SIDE SETBACK REVISED; SITE PLAN UPDATED", 40, 150, { size: 8 });
  pdf.text(`REVISED NORTH SIDE SETBACK: ${spec.northSetbackFt}'-0"`, 40, 170, { size: 8 });
  pdf.text(`LOT AREA: ${spec.lotAreaSqft.toLocaleString("en-US")} SQ FT`, 40, 184, { size: 8 });
  pdf.text("SEE SHEET A1.0 FOR THE REVISED SITE PLAN GEOMETRY.", 40, 208, { size: 7.5 });
  pdf.text("FICTIONAL DEMONSTRATION DRAWING — NOT FOR CONSTRUCTION", 40, 700, { size: 7.5, color: MUTED });
  titleBlock(pdf, spec, "A1.1", "REVISION LOG");

  return {
    category: "site_plan",
    name: "Site plan",
    filename: `A1.0-Site-Plan-Rev2-${spec.address.replace(/\s+/g, "-")}.pdf`,
    mime: "application/pdf",
    buffer: pdf.toBuffer("Site plan revision 2"),
    changeNote: "Revised north side setback to 6'-0\" and added a response letter note.",
  };
}
