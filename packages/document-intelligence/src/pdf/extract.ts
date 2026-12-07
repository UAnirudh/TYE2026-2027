import zlib from "node:zlib";
import { estimateTextWidth } from "./font-metrics";

/**
 * PDF text extraction.
 *
 * Scope and honesty:
 * - Handles text-based PDFs whose page content uses the standard text operators
 *   (Tj, TJ, ', ") and either no filter or FlateDecode.
 * - Does not run OCR. Scanned pages are reported with `hasTextLayer: false` so
 *   the pipeline abstains instead of inventing content.
 * - Does not interpret form XObjects or Type3 fonts; those pages may extract
 *   partially. This is recorded in the page's extraction notes.
 * - The browser viewer uses PDF.js for rendering; this module only produces the
 *   text and coordinates that evidence linking depends on.
 */

export interface ExtractedTextBox {
  text: string;
  /** PDF user-space coordinates, origin bottom-left. */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedPage {
  pageNo: number;
  width: number;
  height: number;
  rotation: number;
  text: string;
  hasTextLayer: boolean;
  boxes: ExtractedTextBox[];
  warnings: string[];
}

export interface PdfExtraction {
  pageCount: number;
  pages: ExtractedPage[];
  warnings: string[];
  extractor: string;
}

interface PdfObject {
  num: number;
  dict: string;
  stream: Buffer | null;
}

const OBJ_RE = /(\d+)\s+0\s+obj([\s\S]*?)endobj/g;

function parseObjects(buffer: Buffer): Map<number, PdfObject> {
  const text = buffer.toString("latin1");
  const objects = new Map<number, PdfObject>();
  let match: RegExpExecArray | null;
  OBJ_RE.lastIndex = 0;
  while ((match = OBJ_RE.exec(text))) {
    const num = Number(match[1]);
    const body = match[2];
    const streamIndex = body.indexOf("stream");
    let dict = body;
    let stream: Buffer | null = null;
    if (streamIndex >= 0) {
      dict = body.slice(0, streamIndex);
      let dataStart = match.index + match[0].indexOf("stream") + "stream".length;
      // Skip the EOL that follows the stream keyword.
      if (text[dataStart] === "\r") dataStart += 1;
      if (text[dataStart] === "\n") dataStart += 1;
      const endIndex = body.indexOf("endstream", streamIndex);
      if (endIndex >= 0) {
        const dataEnd = match.index + match[0].indexOf("stream") + endIndex;
        stream = buffer.subarray(dataStart, dataEnd);
        // Trim the EOL that precedes endstream.
        if (stream.length > 1 && stream[stream.length - 2] === 0x0d) {
          stream = stream.subarray(0, stream.length - 2);
        } else if (stream.length > 0 && stream[stream.length - 1] === 0x0a) {
          stream = stream.subarray(0, stream.length - 1);
        }
      }
    }
    objects.set(num, { num, dict, stream });
  }
  return objects;
}

function decodeStream(object: PdfObject | undefined): Buffer | null {
  if (!object?.stream) return null;
  const isFlate = /\/FlateDecode/.test(object.dict);
  if (!isFlate) return object.stream;
  try {
    return zlib.inflateSync(object.stream);
  } catch {
    try {
      return zlib.inflateRawSync(object.stream);
    } catch {
      return null;
    }
  }
}

function refNumbers(value: string): number[] {
  const refs: number[] = [];
  const re = /(\d+)\s+0\s+R/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(value))) refs.push(Number(match[1]));
  return refs;
}

function collectPages(objects: Map<number, PdfObject>, buffer: Buffer): PdfObject[] {
  const text = buffer.toString("latin1");
  const rootMatch = text.match(/\/Root\s+(\d+)\s+0\s+R/);
  const visited = new Set<number>();
  const ordered: PdfObject[] = [];

  const walk = (num: number) => {
    if (visited.has(num)) return;
    visited.add(num);
    const object = objects.get(num);
    if (!object) return;
    if (/\/Type\s*\/Page[^s]/.test(object.dict)) {
      ordered.push(object);
      return;
    }
    if (/\/Type\s*\/Pages/.test(object.dict)) {
      const kidsMatch = object.dict.match(/\/Kids\s*\[([\s\S]*?)\]/);
      if (kidsMatch) {
        for (const kid of refNumbers(kidsMatch[1])) walk(kid);
      }
    }
  };

  if (rootMatch) {
    const catalog = objects.get(Number(rootMatch[1]));
    const pagesMatch = catalog?.dict.match(/\/Pages\s+(\d+)\s+0\s+R/);
    if (pagesMatch) walk(Number(pagesMatch[1]));
  }

  if (ordered.length === 0) {
    // Fallback: object order. Correct for the fixtures and many simple PDFs.
    for (const object of [...objects.values()].sort((a, b) => a.num - b.num)) {
      if (/\/Type\s*\/Page[^s]/.test(object.dict)) ordered.push(object);
    }
  }
  return ordered;
}

function mediaBox(object: PdfObject): { width: number; height: number; rotation: number } {
  const match = object.dict.match(/\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/);
  const rotationMatch = object.dict.match(/\/Rotate\s+(-?\d+)/);
  const width = match ? Math.abs(Number(match[3]) - Number(match[1])) : 612;
  const height = match ? Math.abs(Number(match[4]) - Number(match[2])) : 792;
  return { width, height, rotation: rotationMatch ? Number(rotationMatch[1]) : 0 };
}

const ESCAPES: Record<string, string> = {
  n: "\n",
  r: "\r",
  t: "\t",
  b: "\b",
  f: "\f",
  "(": "(",
  ")": ")",
  "\\": "\\",
};

function readLiteralString(content: string, start: number): { value: string; end: number } {
  let depth = 0;
  let value = "";
  let i = start;
  while (i < content.length) {
    const char = content[i];
    if (char === "\\") {
      const next = content[i + 1];
      if (next && next >= "0" && next <= "7") {
        let octal = "";
        let j = i + 1;
        while (j < content.length && octal.length < 3 && content[j] >= "0" && content[j] <= "7") {
          octal += content[j];
          j += 1;
        }
        value += String.fromCharCode(parseInt(octal, 8));
        i = j;
        continue;
      }
      value += ESCAPES[next ?? ""] ?? next ?? "";
      i += 2;
      continue;
    }
    if (char === "(") {
      depth += 1;
      if (depth === 1) {
        i += 1;
        continue;
      }
    }
    if (char === ")") {
      depth -= 1;
      if (depth === 0) return { value, end: i + 1 };
    }
    if (depth >= 1) value += char;
    i += 1;
  }
  return { value, end: i };
}

interface TextState {
  x: number;
  y: number;
  fontSize: number;
  leading: number;
}

function extractPageText(content: string, pageWidth: number): { boxes: ExtractedTextBox[]; warnings: string[] } {
  const boxes: ExtractedTextBox[] = [];
  const warnings: string[] = [];
  const state: TextState = { x: 0, y: 0, fontSize: 10, leading: 14 };
  let i = 0;
  let textObjectDepth = 0;
  let sawXObject = false;

  const pushText = (text: string) => {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    const width = estimateTextWidth(clean, state.fontSize);
    boxes.push({
      text: clean,
      x: state.x,
      y: state.y,
      width,
      height: state.fontSize * 1.18,
    });
    state.x += width;
  };

  while (i < content.length) {
    const char = content[i];
    if (char === "(") {
      const { value, end } = readLiteralString(content, i);
      // Look ahead for the operator that consumes this string.
      const rest = content.slice(end, end + 40);
      if (/^\s*(Tj|'|")/.test(rest) || /^\s*\]/.test(rest) || /^\s*[\d.-]/.test(rest) || /^\s*\(/.test(rest)) {
        pushText(value);
      }
      i = end;
      continue;
    }
    if (char === "<" && content[i + 1] !== "<") {
      const end = content.indexOf(">", i);
      if (end > i) {
        const hex = content.slice(i + 1, end).replace(/[^0-9a-fA-F]/g, "");
        let decoded = "";
        for (let h = 0; h + 1 < hex.length; h += 2) {
          decoded += String.fromCharCode(parseInt(hex.slice(h, h + 2), 16));
        }
        pushText(decoded);
        i = end + 1;
        continue;
      }
    }
    if (char === "/") {
      // Handle XObject invocation for the limitation note.
      if (content.startsWith("/Im", i) || content.startsWith("/Fm", i)) sawXObject = true;
      i += 1;
      continue;
    }
    if (char === "B" && content.startsWith("BT", i)) {
      textObjectDepth += 1;
      state.x = 0;
      state.y = 0;
      i += 2;
      continue;
    }
    if (char === "E" && content.startsWith("ET", i)) {
      textObjectDepth = Math.max(0, textObjectDepth - 1);
      i += 2;
      continue;
    }
    const opMatch = content.slice(i, i + 60).match(/^(Tf|Td|TD|Tm|T\*|TL|TJ|Tj|'|")\b/);
    if (opMatch) {
      const op = opMatch[1];
      const preceding = content.slice(Math.max(0, i - 80), i).trim();
      const numbers = preceding.match(/-?\d*\.?\d+/g)?.map(Number) ?? [];
      if (op === "Tf" && numbers.length >= 1) {
        state.fontSize = Math.abs(numbers[numbers.length - 1]) || state.fontSize;
      } else if (op === "Td" || op === "TD") {
        const tx = numbers[numbers.length - 2] ?? 0;
        const ty = numbers[numbers.length - 1] ?? 0;
        state.x += tx;
        state.y += ty;
        if (op === "TD") state.leading = -ty;
      } else if (op === "Tm") {
        const e = numbers[numbers.length - 2] ?? 0;
        const f = numbers[numbers.length - 1] ?? 0;
        if (e < 0 || e > pageWidth * 1.5) warnings.push("A text matrix placed text outside the page box.");
        state.x = e;
        state.y = f;
      } else if (op === "T*") {
        state.y -= state.leading || state.fontSize * 1.4;
        state.x = 0;
      } else if (op === "TL" && numbers.length >= 1) {
        state.leading = numbers[numbers.length - 1];
      }
      i += op.length;
      continue;
    }
    i += 1;
  }

  if (sawXObject) warnings.push("Page references an image or form XObject; embedded text may be incomplete.");
  return { boxes, warnings };
}

export function extractPdf(buffer: Buffer): PdfExtraction {
  const warnings: string[] = [];
  const objects = parseObjects(buffer);
  if (objects.size === 0) {
    return { pageCount: 0, pages: [], warnings: ["Not a readable PDF (no objects found)."], extractor: "civiclayer-pdf-v1" };
  }

  const pageObjects = collectPages(objects, buffer);
  const pages: ExtractedPage[] = [];

  pageObjects.forEach((pageObject, index) => {
    const { width, height, rotation } = mediaBox(pageObject);
    const contentsMatch = pageObject.dict.match(/\/Contents\s*(\[[^\]]*\]|\d+\s+0\s+R)/);
    const contentRefs = contentsMatch ? refNumbers(contentsMatch[1]) : [];
    const chunks: Buffer[] = [];
    for (const ref of contentRefs) {
      const decoded = decodeStream(objects.get(ref));
      if (decoded) chunks.push(decoded);
    }
    const content = Buffer.concat(chunks).toString("latin1");
    const { boxes, warnings: pageWarnings } = extractPageText(content, width);

    const lines: { y: number; items: ExtractedTextBox[] }[] = [];
    for (const box of boxes.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const line = lines.find((candidate) => Math.abs(candidate.y - box.y) <= Math.max(2, box.height * 0.4));
      if (line) line.items.push(box);
      else lines.push({ y: box.y, items: [box] });
    }
    const text = lines
      .map((line) => line.items.sort((a, b) => a.x - b.x).map((item) => item.text).join(" "))
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (!text) {
      pageWarnings.push(
        "No text layer detected. This page may be a scan and would require OCR, which is not enabled in this environment.",
      );
    }

    pages.push({
      pageNo: index + 1,
      width,
      height,
      rotation,
      text,
      hasTextLayer: text.length > 0,
      boxes,
      warnings: pageWarnings,
    });
  });

  if (pages.length === 0) warnings.push("No pages could be resolved from the PDF page tree.");
  return { pageCount: pages.length, pages, warnings, extractor: "civiclayer-pdf-v1" };
}
