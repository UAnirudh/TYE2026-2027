import {
  scanDimensionAnnotations,
  type DimensionScanResult,
} from "./dimensions";
import type {
  DrawingBox,
  DrawingDocument,
  DrawingExtractionMethod,
  DrawingIndexEntry,
  DrawingMeasurement,
  DrawingModelSource,
  DrawingPageInput,
  DrawingReference,
  DrawingReferenceKind,
  DrawingRegion,
  DrawingRejectedMeasurement,
  DrawingRelationship,
  DrawingSheet,
  DrawingStats,
  DrawingWarning,
} from "./types";

/**
 * Build a hierarchical, deterministic drawing model from extracted page text.
 *
 * The model never scales a drawing, reads vector geometry, or decides whether a
 * dimension satisfies a rule. It reads explicit text runs and keeps the page
 * and region for each measurement and reference.
 */

interface DrawingLine {
  index: number;
  pageNo: number;
  text: string;
  box: DrawingBox | null;
  boxes: DrawingPageInput["boxes"];
  method: DrawingExtractionMethod;
}

interface WorkingSheet {
  sheet: DrawingSheet;
  lines: DrawingLine[];
  regionByLine: Map<number, string>;
  scan: DimensionScanResult;
}

interface SheetIdentity {
  sheetNumber: string;
  sheetKey: string;
  title: string | null;
  lineIndex: number;
}

interface ParsedReference {
  start: number;
  end: number;
  raw: string;
  targetSheetNumber: string;
  targetSheetKey: string;
  kind: DrawingReferenceKind;
  verb: string;
  lineIndex: number;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
}

const SHEET_ID_RE =
  /^\s*(?:SHEET|DWG\.?|DRAWING)\s*(?:NO\.?|NUMBER|#)?\s*[:#-]?\s*([A-Z]{1,2}[\s.-]?\d{1,3}(?:\.\d{1,2})?)\b\s*(.*)$/i;
const SHEET_TOKEN = String.raw`[A-Z]{1,2}[\s.-]?\d{1,3}(?:\.\d{1,2})?`;
const INDEX_ENTRY_RE = new RegExp(String.raw`^([A-Z]{1,2}[\s.-]?\d{1,3}(?:\.\d{1,2})?)\s+(.{2,90})$`, "i");
const INDEX_HEADING_RE = /\b(?:DRAWING|SHEET|PLAN)\s+INDEX\b|\bINDEX\s+OF\s+(?:DRAWINGS|SHEETS|PLANS)\b/i;
const MAJOR_HEADING_RE =
  /^(?:GENERAL|SITE|KEY|STRUCTURAL|ELECTRICAL|MECHANICAL|PLUMBING|ENERGY|LIFE SAFETY)\s+NOTES?\b|^(?:LEGEND|REVISIONS?|REVISION HISTORY|KEY PLAN)\b/i;

const DISCLAIMER =
  "This drawing model reads explicit text layers only. It does not scale drawings, measure geometry, verify dimensions, or decide code compliance. A person must confirm every sheet, dimension, and reference.";

function round(value: number): number {
  return Number(value.toFixed(4));
}

function toBox(box: DrawingBox): DrawingBox {
  return {
    x: round(Math.max(0, box.x)),
    y: round(Math.max(0, box.y)),
    width: round(Math.max(0, box.width)),
    height: round(Math.max(0, box.height)),
  };
}

function unionBoxes(boxes: DrawingBox[]): DrawingBox {
  const minX = Math.min(...boxes.map((box) => box.x));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.x + box.width));
  const maxY = Math.max(...boxes.map((box) => box.y + box.height));
  return toBox({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
}

function mergeMethod(methods: DrawingExtractionMethod[]): DrawingExtractionMethod {
  const unique = [...new Set(methods)];
  if (unique.length === 0) return "native_text";
  if (unique.length === 1) return unique[0];
  return "hybrid";
}

function buildLines(page: DrawingPageInput): DrawingLine[] {
  const pageMethod = page.method ?? "native_text";
  const boxes = page.boxes.map((box) => ({ ...box, method: box.method ?? pageMethod }));

  if (boxes.length === 0) {
    return page.text
      .split(/\r?\n/)
      .map((text) => text.replace(/\s+/g, " ").trim())
      .filter((text) => text.length > 0)
      .map((text, index) => ({
        index,
        pageNo: page.pageNo,
        text,
        box: null,
        boxes: [],
        method: pageMethod,
      }));
  }

  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  const groups: { y: number; height: number; boxes: typeof boxes }[] = [];

  for (const box of sorted) {
    const center = box.y + box.height / 2;
    const existing = groups.find((group) => {
      const groupCenter = group.y + group.height / 2;
      return Math.abs(groupCenter - center) <= Math.max(0.006, Math.min(group.height, box.height) * 0.5);
    });
    if (existing) {
      existing.boxes.push(box);
      existing.y = Math.min(existing.y, box.y);
      existing.height = Math.max(existing.height, box.height);
    } else {
      groups.push({ y: box.y, height: box.height, boxes: [box] });
    }
  }

  return groups
    .sort((a, b) => a.y - b.y)
    .map((group, index) => {
      const ordered = [...group.boxes].sort((a, b) => a.x - b.x);
      const text = ordered
        .map((box) => box.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      return {
        index,
        pageNo: page.pageNo,
        text,
        box: unionBoxes(ordered),
        boxes: ordered,
        method: mergeMethod(ordered.map((box) => box.method ?? pageMethod)),
      };
    })
    .filter((line) => line.text.length > 0);
}

function buildRegions(lines: DrawingLine[], pageNo: number): { regions: DrawingRegion[]; byLine: Map<number, string> } {
  const groups: DrawingLine[][] = [];

  for (const line of lines) {
    const current = groups[groups.length - 1];
    if (!current) {
      groups.push([line]);
      continue;
    }
    const previous = current[current.length - 1];
    if (!previous.box || !line.box) {
      groups.push([line]);
      continue;
    }
    const gap = line.box.y - (previous.box.y + previous.box.height);
    const overlap =
      Math.min(previous.box.x + previous.box.width, line.box.x + line.box.width) - Math.max(previous.box.x, line.box.x);
    if (gap > Math.max(0.035, Math.max(previous.box.height, line.box.height) * 2.2) || overlap <= 0) {
      groups.push([line]);
    } else {
      current.push(line);
    }
  }

  const byLine = new Map<number, string>();
  const regions = groups.map((group, index) => {
    const id = `region:${pageNo}:${index + 1}`;
    for (const line of group) byLine.set(line.index, id);
    const boxes = group.map((line) => line.box).filter((box): box is DrawingBox => box !== null);
    return {
      id,
      pageNo,
      kind: "text_block" as const,
      box: boxes.length > 0 ? unionBoxes(boxes) : null,
      text: group.map((line) => line.text).join("\n"),
      textRuns: group.flatMap((line) =>
        line.boxes.map((box) => ({
          text: box.text,
          box: toBox(box),
          method: box.method ?? line.method,
        })),
      ),
    };
  });

  return { regions, byLine };
}

function normaliseSheetNumber(value: string): string {
  return value.toUpperCase().replace(/\s+/g, "");
}

/** A comparison key. Separators are removed; dots are kept. */
export function drawingSheetKey(value: string): string {
  return normaliseSheetNumber(value).replace(/[-_]/g, "");
}

function cleanSheetTitle(value: string): string | null {
  const cleaned = value
    .replace(/^[\s\-–—:.]+/, "")
    .replace(/\s+/g, " ")
    .replace(/\s+REV(?:ISION)?\s+\d+.*$/i, "")
    .replace(/\s+DATE\s*[:#].*$/i, "")
    .replace(/\s+(?:\d+\s+)?\d+\s*\/\s*\d+"?\s*=\s*\d+\s*'[^ ]*"?\s*$/i, "")
    .trim()
    .replace(/[\s,;:-]+$/, "");
  if (cleaned.length < 2) return null;
  if (/^(?:SCALE|REV(?:ISION)?|DATE|SHEET)\b/i.test(cleaned)) return null;
  return cleaned.slice(0, 80);
}

function detectSheetIdentity(lines: DrawingLine[]): SheetIdentity | null {
  for (const line of lines) {
    const match = line.text.match(SHEET_ID_RE);
    if (!match) continue;
    const sheetNumber = normaliseSheetNumber(match[1]);
    if (!sheetNumber) continue;
    return {
      sheetNumber,
      sheetKey: drawingSheetKey(sheetNumber),
      title: cleanSheetTitle(match[2] ?? ""),
      lineIndex: line.index,
    };
  }
  return null;
}

function cleanIndexTitle(value: string): string | null {
  const cleaned = value
    .replace(/\s+(?:\d+\s+)?\d+\s*\/\s*\d+"?\s*=\s*\d+\s*'[^ ]*"?\s*$/i, "")
    .replace(/\s+SCALE\s*[:#]?\s*.*$/i, "")
    .replace(/\.{3,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s,;:-]+$/, "");
  if (cleaned.length < 2) return null;
  if (/^(?:SCALE|SHEET|NO\.?|TITLE|DATE)\b/i.test(cleaned)) return null;
  return cleaned.slice(0, 90);
}

function parseDrawingIndex(
  lines: DrawingLine[],
  pageNo: number,
): { entries: DrawingIndexEntry[]; warnings: DrawingWarning[] } {
  const entries: DrawingIndexEntry[] = [];
  const warnings: DrawingWarning[] = [];
  const headingIndex = lines.findIndex((line) => INDEX_HEADING_RE.test(line.text));
  if (headingIndex < 0) return { entries, warnings };

  const seen = new Set<string>();
  let misses = 0;

  for (let index = headingIndex + 1; index < lines.length && entries.length + misses < 40; index += 1) {
    const line = lines[index];
    const text = line.text.trim();
    if (!text) continue;
    if (entries.length > 0 && MAJOR_HEADING_RE.test(text)) break;

    const match = text.match(INDEX_ENTRY_RE);
    if (!match) {
      if (entries.length > 0) {
        misses += 1;
        if (misses >= 3) break;
      }
      continue;
    }

    const sheetNumber = normaliseSheetNumber(match[1]);
    const title = cleanIndexTitle(match[2]);
    if (!title) {
      misses += 1;
      continue;
    }
    const key = drawingSheetKey(sheetNumber);
    if (seen.has(key)) {
      warnings.push({
        code: "duplicate_index_entry",
        message: `Sheet ${sheetNumber} appears more than once in the drawing index; the first entry was used.`,
        pageNo,
      });
      continue;
    }
    seen.add(key);
    misses = 0;
    entries.push({
      id: `index:${pageNo}:${entries.length + 1}`,
      pageNo,
      sheetNumber,
      sheetKey: key,
      title,
      box: line.box,
      method: line.method,
    });
  }

  return { entries, warnings };
}

function scanReferences(line: DrawingLine, currentSheetKey: string | null): ParsedReference[] {
  const references: ParsedReference[] = [];
  const spans: { start: number; end: number }[] = [];

  const verbRe = new RegExp(
    String.raw`\b(SEE|REFER\s+TO|PER|SHOWN\s+ON|LOCATED\s+ON|COORDINATE\s+WITH)\s+(?:SHEET\s+|DWG\.?\s*)?(${SHEET_TOKEN})`,
    "gi",
  );
  for (const match of line.text.matchAll(verbRe)) {
    const start = match.index;
    const target = normaliseSheetNumber(match[2]);
    const key = drawingSheetKey(target);
    if (currentSheetKey && key === currentSheetKey) continue;
    references.push({
      start,
      end: start + match[0].length,
      raw: match[0].replace(/\s+/g, " ").trim(),
      targetSheetNumber: target,
      targetSheetKey: key,
      kind: "sheet",
      verb: match[1].replace(/\s+/g, " ").toUpperCase(),
      lineIndex: line.index,
      box: line.box,
      method: line.method,
    });
    spans.push({ start, end: start + match[0].length });
  }

  const calloutRe = new RegExp(
    String.raw`\b(DETAIL|SECTION|ELEVATION|PLAN)\s+(\d{1,2})\s*\/\s*(${SHEET_TOKEN})`,
    "gi",
  );
  for (const match of line.text.matchAll(calloutRe)) {
    const start = match.index;
    const target = normaliseSheetNumber(match[3]);
    const key = drawingSheetKey(target);
    if (currentSheetKey && key === currentSheetKey) continue;
    references.push({
      start,
      end: start + match[0].length,
      raw: match[0].replace(/\s+/g, " ").trim(),
      targetSheetNumber: target,
      targetSheetKey: key,
      kind: match[1].toLowerCase() as DrawingReferenceKind,
      verb: match[1].toUpperCase(),
      lineIndex: line.index,
      box: line.box,
      method: line.method,
    });
    spans.push({ start, end: start + match[0].length });
  }

  // A bare callout such as `3/A-501` inside a detail bubble. It is accepted
  // only when it is not already part of a named reference.
  const bareRe = new RegExp(String.raw`(?:^|[\s(,;])(\d{1,2})\s*\/\s*(${SHEET_TOKEN})`, "gi");
  for (const match of line.text.matchAll(bareRe)) {
    const detailStart = match.index + match[0].indexOf(match[1]);
    if (spans.some((span) => detailStart >= span.start && detailStart < span.end)) continue;
    const target = normaliseSheetNumber(match[2]);
    const key = drawingSheetKey(target);
    if (currentSheetKey && key === currentSheetKey) continue;
    references.push({
      start: detailStart,
      end: match.index + match[0].length,
      raw: `${match[1]}/${match[2]}`,
      targetSheetNumber: target,
      targetSheetKey: key,
      kind: "callout",
      verb: "CALLOUT",
      lineIndex: line.index,
      box: line.box,
      method: line.method,
    });
  }

  const seen = new Set<string>();
  return references.filter((reference) => {
    const key = `${reference.targetSheetKey}|${reference.kind}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function buildSheet(page: DrawingPageInput): WorkingSheet {
  const lines = buildLines(page);
  const { regions, byLine } = buildRegions(lines, page.pageNo);
  const identity = detectSheetIdentity(lines);

  if (identity) {
    const identityLine = lines.find((line) => line.index === identity.lineIndex);
    if (identityLine) {
      const titleRegion = regions.find((region) => region.text.includes(identityLine.text));
      if (titleRegion) titleRegion.kind = "title_block";
    }
  }

  const scan = scanDimensionAnnotations(
    lines.map((line) => ({
      lineIndex: line.index,
      pageNo: page.pageNo,
      text: line.text,
      box: line.box,
      boxes: line.boxes,
      method: line.method,
    })),
  );

  const measurements: DrawingMeasurement[] = [];
  const rejectedMeasurements: DrawingRejectedMeasurement[] = [];

  for (const annotation of scan.annotations) {
    const regionId = byLine.get(annotation.lineIndex) ?? null;
    if (annotation.parse.status === "parsed") {
      measurements.push({
        id: `dim:${page.pageNo}:${measurements.length + 1}`,
        pageNo: page.pageNo,
        regionId,
        raw: annotation.raw,
        label: annotation.label,
        display: annotation.parse.dimension.display,
        millimetres: annotation.parse.dimension.millimetres,
        system: annotation.parse.dimension.system,
        alternates: annotation.parse.alternates.map((alternate) => ({
          raw: alternate.raw,
          display: alternate.display,
          millimetres: alternate.millimetres,
        })),
        contradiction: annotation.parse.contradiction,
        notes: annotation.parse.notes,
        box: annotation.box,
        method: annotation.method,
      });
    } else {
      rejectedMeasurements.push({
        id: `rejected:${page.pageNo}:${rejectedMeasurements.length + 1}`,
        pageNo: page.pageNo,
        raw: annotation.raw,
        label: annotation.label,
        reason: annotation.parse.reason,
        box: annotation.box,
        method: annotation.method,
      });
    }
  }

  const warnings: DrawingWarning[] = [];
  if (!page.hasTextLayer) {
    warnings.push({
      code: "no_text_layer",
      message: `Page ${page.pageNo} has no native text layer. Only supplied extraction methods were used; the pipeline does not run OCR.`,
      pageNo: page.pageNo,
    });
  }
  if (!identity) {
    warnings.push({
      code: "sheet_number_missing",
      message: "No title-block sheet number was found. Other sheets cannot reliably refer to this page.",
      pageNo: page.pageNo,
    });
  }

  const sheet: DrawingSheet = {
    pageNo: page.pageNo,
    width: page.width,
    height: page.height,
    hasTextLayer: page.hasTextLayer,
    sheetNumber: identity?.sheetNumber ?? null,
    sheetKey: identity?.sheetKey ?? null,
    title: identity?.title ?? null,
    titleSource: identity?.title ? "title_block" : "none",
    regions,
    measurements,
    rejectedMeasurements,
    references: [],
    warnings,
  };

  return { sheet, lines, regionByLine: byLine, scan };
}

/**
 * Build a document from pages. The result is deterministic for the same input:
 * there are no timestamps, random identifiers, or model calls.
 */
export function buildDrawingModel(pages: DrawingPageInput[], source: DrawingModelSource = {}): DrawingDocument {
  const sorted = [...pages].sort((a, b) => a.pageNo - b.pageNo);
  const workingSheets = sorted.map((page) => buildSheet(page));
  const warnings: DrawingWarning[] = [];

  const allIndexEntries: DrawingIndexEntry[] = [];
  for (const working of workingSheets) {
    const parsed = parseDrawingIndex(working.lines, working.sheet.pageNo);
    allIndexEntries.push(...parsed.entries);
    warnings.push(...parsed.warnings);
  }

  const indexSeen = new Set<string>();
  const indexEntries = allIndexEntries.filter((entry) => {
    if (indexSeen.has(entry.sheetKey)) {
      warnings.push({
        code: "duplicate_index_entry",
        message: `Sheet ${entry.sheetNumber} appears more than once across drawing indexes; the first entry was used.`,
        pageNo: entry.pageNo,
      });
      return false;
    }
    indexSeen.add(entry.sheetKey);
    return true;
  });

  for (const working of workingSheets) {
    if (!working.sheet.title && working.sheet.sheetKey) {
      const entry = indexEntries.find((candidate) => candidate.sheetKey === working.sheet.sheetKey);
      if (entry) {
        working.sheet.title = entry.title;
        working.sheet.titleSource = "index_inferred";
      }
    }
    if (!working.sheet.title) {
      working.sheet.warnings.push({
        code: "title_missing",
        message: "The sheet has no title in its title block or drawing index.",
        pageNo: working.sheet.pageNo,
      });
    }
  }

  const byKey = new Map<string, DrawingSheet>();
  for (const working of workingSheets) {
    if (!working.sheet.sheetKey) continue;
    const existing = byKey.get(working.sheet.sheetKey);
    if (existing) {
      warnings.push({
        code: "duplicate_sheet_number",
        message: `Sheet ${working.sheet.sheetNumber} also appears on page ${existing.pageNo}; references resolve to the first page.`,
        pageNo: working.sheet.pageNo,
      });
      continue;
    }
    byKey.set(working.sheet.sheetKey, working.sheet);
  }

  const measurements = workingSheets.reduce((sum, working) => sum + working.sheet.measurements.length, 0);
  const rejectedMeasurements = workingSheets.reduce(
    (sum, working) => sum + working.sheet.rejectedMeasurements.length,
    0,
  );
  const contradictions = workingSheets.reduce(
    (sum, working) => sum + working.sheet.measurements.filter((measurement) => measurement.contradiction).length,
    0,
  );
  const ignoredRatioLines = workingSheets.reduce((sum, working) => sum + working.scan.skippedRatioLines, 0);
  const ignoredBearingLines = workingSheets.reduce((sum, working) => sum + working.scan.skippedBearingLines, 0);

  let referenceCount = 0;
  let unresolvedReferenceCount = 0;

  for (const working of workingSheets) {
    const references: DrawingReference[] = [];
    for (const line of working.lines) {
      for (const parsed of scanReferences(line, working.sheet.sheetKey)) {
        const target = byKey.get(parsed.targetSheetKey);
        const reference: DrawingReference = {
          id: `ref:${working.sheet.pageNo}:${references.length + 1}`,
          pageNo: working.sheet.pageNo,
          regionId: working.regionByLine.get(parsed.lineIndex) ?? null,
          raw: parsed.raw,
          targetSheetNumber: parsed.targetSheetNumber,
          targetSheetKey: parsed.targetSheetKey,
          targetSheetTitle: target?.title ?? null,
          targetPageNo: target?.pageNo ?? null,
          kind: parsed.kind,
          verb: parsed.verb,
          resolved: Boolean(target),
          box: parsed.box,
          method: parsed.method,
        };
        references.push(reference);
        referenceCount += 1;
        if (!target) {
          unresolvedReferenceCount += 1;
          working.sheet.warnings.push({
            code: "unresolved_reference",
            message: `Reference to sheet ${reference.targetSheetNumber} does not resolve to a page in this document.`,
            pageNo: working.sheet.pageNo,
          });
        }
      }
    }
    working.sheet.references = references;
  }

  for (const entry of indexEntries) {
    if (!byKey.has(entry.sheetKey)) {
      warnings.push({
        code: "unresolved_index_entry",
        message: `Index entry ${entry.sheetNumber} (${entry.title}) does not resolve to a page in this document.`,
        pageNo: entry.pageNo,
      });
    }
  }

  const relationships: DrawingRelationship[] = [];
  for (const working of workingSheets) {
    for (const reference of working.sheet.references) {
      relationships.push({
        id: `rel:${reference.id}`,
        basis: "explicit_reference",
        fromPageNo: working.sheet.pageNo,
        toPageNo: reference.targetPageNo,
        toSheetNumber: reference.targetSheetNumber,
        toSheetKey: reference.targetSheetKey,
        kind: reference.kind,
        raw: reference.raw,
        resolved: reference.resolved,
        box: reference.box,
        method: reference.method,
      });
    }
  }
  for (const entry of indexEntries) {
    const target = byKey.get(entry.sheetKey);
    relationships.push({
      id: `rel:index:${entry.id}`,
      basis: "index_entry",
      fromPageNo: entry.pageNo,
      toPageNo: target?.pageNo ?? null,
      toSheetNumber: entry.sheetNumber,
      toSheetKey: entry.sheetKey,
      kind: "index",
      raw: `${entry.sheetNumber} ${entry.title}`,
      resolved: Boolean(target),
      box: entry.box,
      method: entry.method,
    });
  }
  relationships.sort(
    (a, b) => a.fromPageNo - b.fromPageNo || a.basis.localeCompare(b.basis) || a.raw.localeCompare(b.raw),
  );

  const sheets = workingSheets.map((working) => working.sheet);
  const textLayerPages = sheets.filter((sheet) => sheet.hasTextLayer).length;
  const sheetsIdentified = sheets.filter((sheet) => sheet.sheetNumber !== null).length;
  const stats: DrawingStats = {
    pages: sheets.length,
    textLayerPages,
    sheetsIdentified,
    measurements,
    rejectedMeasurements,
    contradictions,
    references: referenceCount,
    unresolvedReferences: unresolvedReferenceCount,
    indexEntries: indexEntries.length,
    unresolvedIndexEntries: indexEntries.filter((entry) => !byKey.has(entry.sheetKey)).length,
    ignoredRatioLines,
    ignoredBearingLines,
  };

  if (sorted.length === 0) {
    warnings.push({ code: "no_pages", message: "No pages were provided.", pageNo: null });
  }
  if (sorted.length > 0 && textLayerPages === 0) {
    warnings.push({
      code: "no_text_layer_document",
      message: "No page has a native text layer. The drawing model is empty; the pipeline does not run OCR.",
      pageNo: null,
    });
  }
  if (sorted.length > 0 && sheetsIdentified === 0) {
    warnings.push({
      code: "no_sheet_numbers",
      message: "No page carries a title-block sheet number. The document cannot be navigated by sheet number.",
      pageNo: null,
    });
  }
  if (unresolvedReferenceCount > 0) {
    warnings.push({
      code: "unresolved_references",
      message: `${unresolvedReferenceCount} explicit reference${unresolvedReferenceCount === 1 ? "" : "s"} target a sheet that is not in this document. They are shown as unresolved, not guessed.`,
      pageNo: null,
    });
  }

  warnings.sort((a, b) => {
    const pageA = a.pageNo ?? 0;
    const pageB = b.pageNo ?? 0;
    return pageA - pageB || a.code.localeCompare(b.code);
  });

  return {
    schemaVersion: "1.0",
    documentId: source.documentId ?? null,
    versionId: source.versionId ?? null,
    verificationStatus: "unverified",
    pageCount: sheets.length,
    sheets,
    indexEntries,
    relationships,
    warnings,
    stats,
    disclaimer: DISCLAIMER,
  };
}
