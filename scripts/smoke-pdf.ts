import { extractPdf, extractFields, locatePhrase } from "@civiclayer/document-intelligence";
import { PdfBuilder } from "../apps/web/lib/seed/pdf";

const pdf = new PdfBuilder();
pdf.text("CEDARBROOK MUNICIPALITY - FICTIONAL DEMONSTRATION DRAWING", 40, 40, { size: 10, bold: true });
pdf.text("PROJECT ADDRESS: 1420 Cedar Avenue", 40, 62, { size: 9 });
pdf.text("PARCEL ID: 042-118-0033", 40, 76, { size: 9 });
pdf.text("ZONING: R-1", 40, 90, { size: 9 });
pdf.text("SHEET: A1.0", 480, 40, { size: 9, bold: true });
pdf.text("REVISION DATE: 2026-09-12", 460, 54, { size: 8 });
pdf.text("LOT AREA: 7,200 SQ FT", 40, 120, { size: 9 });
pdf.text("PROPOSED BUILDING AREA: 2,850 SQ FT", 40, 134, { size: 9 });
pdf.line(100, 200, 500, 200, { width: 1.2 });
pdf.text("FRONT SETBACK 18'-0\"", 220, 220, { size: 8 });
pdf.text("NORTH SIDE SETBACK 4'-0\"", 120, 300, { size: 8 });
pdf.text("SOUTH SIDE SETBACK 6'-0\"", 320, 300, { size: 8 });
pdf.text("REAR SETBACK 20'-0\"", 260, 520, { size: 8 });
pdf.text("BUILDING HEIGHT: 32'-6\"", 40, 560, { size: 9 });
pdf.text("STORIES: 2", 40, 574, { size: 9 });

const buffer = pdf.toBuffer("A1.0 Site Plan");
console.log("PDF bytes:", buffer.length, buffer.subarray(0, 8).toString("latin1"));
const extraction = extractPdf(buffer);
console.log("pages:", extraction.pageCount, "warnings:", extraction.warnings);
console.log("page text:\n" + (extraction.pages[0]?.text ?? "(none)"));
console.log("boxes:", extraction.pages[0]?.boxes.length);
const fields = extractFields(extraction.pages);
console.log(
  "fields:",
  fields.map((f) => `${f.fieldKey}=${f.normalizedValue}${f.unit ? f.unit : ""}${f.bbox ? " [box]" : ""}`),
);
const bbox = locatePhrase(extraction.pages[0]!, "NORTH SIDE SETBACK 4'-0\"");
console.log("bbox:", bbox);
