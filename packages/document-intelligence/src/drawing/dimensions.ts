import type { DrawingBox, DrawingExtractionMethod, DrawingTextBox } from "./types";

/**
 * Explicit dimension parsing.
 *
 * This parser accepts only a complete annotation with a stated unit. A bare
 * number is rejected: without a unit it cannot be a dimension. It never guesses
 * a unit, repairs a missing digit, or converts a drawing scale into a length.
 *
 * Canonical value is millimetres. The original text is always preserved.
 */

export type DimensionSystem = "imperial" | "metric";

export interface ParsedDimension {
  raw: string;
  millimetres: number;
  display: string;
  system: DimensionSystem;
  imperial: {
    feet: number;
    inches: number;
    fractionNumerator: number | null;
    fractionDenominator: number | null;
  } | null;
  metric: { value: number; unit: "mm" | "cm" | "m" } | null;
  notes: string[];
}

export interface DimensionParseSuccess {
  status: "parsed";
  dimension: ParsedDimension;
  alternates: ParsedDimension[];
  contradiction: boolean;
  notes: string[];
}

export interface DimensionParseFailure {
  status: "rejected";
  reason: string;
}

export type DimensionParse = DimensionParseSuccess | DimensionParseFailure;

type SingleParse =
  | { status: "parsed"; dimension: ParsedDimension }
  | { status: "rejected"; reason: string };

const NUMBER = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;

const FEET_INCH_RE = new RegExp(
  String.raw`^(${NUMBER})\s*(?:'|ft\.?|feet)\s*(?:-\s*)?(?:(${NUMBER})\s*(?:[-\s]+(\d+)\s*\/\s*(\d+))?\s*(?:"|in\.?|inch(?:es)?)?)?$`,
  "i",
);
const INCH_MIXED_RE = new RegExp(
  String.raw`^(\d+)[\s-]+(\d+)\s*\/\s*(\d+)\s*(?:"|in\.?|inch(?:es)?)$`,
  "i",
);
const FRACTION_WORD_RE = new RegExp(
  String.raw`^(\d+)\s*\/\s*(\d+)\s*(mm|cm|in|inch|inches|m|ft|feet)$`,
  "i",
);
const FRACTION_QUOTE_RE = new RegExp(String.raw`^(\d+)\s*\/\s*(\d+)\s*(?:"|in\.?|inch(?:es)?)$`, "i");
const INCH_RE = new RegExp(String.raw`^(${NUMBER})\s*(?:"|in\.?|inch(?:es)?)$`, "i");
const METRIC_RE = new RegExp(
  String.raw`^(${NUMBER})\s*(mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|m|meters?|metres?)$`,
  "i",
);

const MM_PER_INCH = 25.4;

/** Normalise typographic variants without changing any digit. */
function canonicalText(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u02bc\u2032]/g, "'")
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2010\u2011\u2013\u2014\u2212]/g, "-")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseNumber(value: string): number {
  return Number(value.replace(/,/g, ""));
}

function roundMillimetres(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y > 0) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

function formatImperial(totalInches: number, fraction: { numerator: number; denominator: number } | null): string {
  const sign = totalInches < 0 ? "-" : "";
  const absolute = Math.abs(totalInches);
  const wholeFeet = Math.floor(absolute / 12 + 1e-9);
  let remainder = absolute - wholeFeet * 12;
  if (remainder < 1e-9) remainder = 0;
  const wholeInches = Math.floor(remainder + 1e-9);
  const fractionInches = remainder - wholeInches;
  let inchText = String(wholeInches);

  if (fractionInches > 1e-7) {
    if (
      fraction &&
      fraction.denominator > 0 &&
      Math.abs(fractionInches - fraction.numerator / fraction.denominator) < 1e-7
    ) {
      const divisor = gcd(fraction.numerator, fraction.denominator);
      inchText += ` ${fraction.numerator / divisor}/${fraction.denominator / divisor}`;
    } else {
      inchText += ` ${Number(fractionInches.toFixed(3))}`;
    }
  }

  return `${sign}${wholeFeet}'-${inchText}"`;
}

function imperialDimension(
  raw: string,
  totalInches: number,
  fraction: { numerator: number; denominator: number } | null,
  notes: string[],
): ParsedDimension {
  const absolute = Math.abs(totalInches);
  const feet = Math.floor(absolute / 12 + 1e-9);
  const inches = Math.max(0, absolute - feet * 12);
  return {
    raw,
    millimetres: roundMillimetres(totalInches * MM_PER_INCH),
    display: formatImperial(totalInches, fraction),
    system: "imperial",
    imperial: {
      feet,
      inches: Number(inches.toFixed(6)),
      fractionNumerator: fraction?.numerator ?? null,
      fractionDenominator: fraction?.denominator ?? null,
    },
    metric: null,
    notes,
  };
}

function metricDimension(raw: string, value: number, unit: "mm" | "cm" | "m"): ParsedDimension {
  const factor = unit === "mm" ? 1 : unit === "cm" ? 10 : 1000;
  return {
    raw,
    millimetres: roundMillimetres(value * factor),
    display: `${Number(value.toFixed(6))} ${unit}`,
    system: "metric",
    imperial: null,
    metric: { value, unit },
    notes: [],
  };
}

function reject(reason: string): SingleParse {
  return { status: "rejected", reason };
}

function parseSingle(raw: string): SingleParse {
  const text = canonicalText(raw);
  if (!text) return reject("The annotation is empty.");
  if (/^-/.test(text)) return reject("Negative dimensions are not accepted.");
  if (/[=:]/.test(text)) return reject("A ratio, scale, or time expression is not a dimension.");
  if (
    /\b(?:slope|pitch|grade|ratio)\b/i.test(text) ||
    /\bper\s+(?:linear\s+)?(?:foot|feet|ft|met(?:er|re))\b/i.test(text) ||
    /%/.test(text)
  ) {
    return reject("A slope, pitch, grade, ratio, or rate is not a length dimension.");
  }

  const feetInches = text.match(FEET_INCH_RE);
  if (feetInches) {
    const feet = parseNumber(feetInches[1]);
    const inches = feetInches[2] ? parseNumber(feetInches[2]) : 0;
    const numerator = feetInches[3] ? Number(feetInches[3]) : null;
    const denominator = feetInches[4] ? Number(feetInches[4]) : null;
    if (denominator === 0) return reject("A fraction denominator of zero is not valid.");
    const notes: string[] = [];
    if (numerator !== null && denominator !== null && numerator >= denominator) {
      notes.push("The inch fraction is not a proper fraction; its value was still used.");
    }
    const totalInches = feet * 12 + inches + (numerator !== null && denominator !== null ? numerator / denominator : 0);
    if (inches + (numerator !== null && denominator !== null ? numerator / denominator : 0) >= 12) {
      notes.push("Inches were 12 or more and were normalised into feet.");
    }
    return {
      status: "parsed",
      dimension: imperialDimension(
        raw,
        totalInches,
        numerator !== null && denominator !== null ? { numerator, denominator } : null,
        notes,
      ),
    };
  }

  const mixedInches = text.match(INCH_MIXED_RE);
  if (mixedInches) {
    const whole = Number(mixedInches[1]);
    const numerator = Number(mixedInches[2]);
    const denominator = Number(mixedInches[3]);
    if (denominator === 0) return reject("A fraction denominator of zero is not valid.");
    const notes = numerator >= denominator ? ["The inch fraction is not a proper fraction; its value was still used."] : [];
    return {
      status: "parsed",
      dimension: imperialDimension(raw, whole + numerator / denominator, { numerator, denominator }, notes),
    };
  }

  const fractionWord = text.match(FRACTION_WORD_RE);
  if (fractionWord) {
    const numerator = Number(fractionWord[1]);
    const denominator = Number(fractionWord[2]);
    if (denominator === 0) return reject("A fraction denominator of zero is not valid.");
    const unit = fractionWord[3].toLowerCase();
    if (unit === "mm" || unit === "cm" || unit === "m") {
      return { status: "parsed", dimension: metricDimension(raw, numerator / denominator, unit as "mm" | "cm" | "m") };
    }
    const inches = unit === "ft" || unit === "feet" ? (numerator / denominator) * 12 : numerator / denominator;
    return {
      status: "parsed",
      dimension: imperialDimension(raw, inches, { numerator, denominator }, []),
    };
  }

  const fractionQuote = text.match(FRACTION_QUOTE_RE);
  if (fractionQuote) {
    const numerator = Number(fractionQuote[1]);
    const denominator = Number(fractionQuote[2]);
    if (denominator === 0) return reject("A fraction denominator of zero is not valid.");
    return {
      status: "parsed",
      dimension: imperialDimension(raw, numerator / denominator, { numerator, denominator }, []),
    };
  }

  const inches = text.match(INCH_RE);
  if (inches) {
    const value = parseNumber(inches[1]);
    return { status: "parsed", dimension: imperialDimension(raw, value, null, []) };
  }

  const metric = text.match(METRIC_RE);
  if (metric) {
    const value = parseNumber(metric[1]);
    const unitText = metric[2].toLowerCase();
    const unit: "mm" | "cm" | "m" =
      unitText.startsWith("mm") || unitText.startsWith("millimet")
        ? "mm"
        : unitText.startsWith("cm") || unitText.startsWith("centimet")
          ? "cm"
          : "m";
    return { status: "parsed", dimension: metricDimension(raw, value, unit) };
  }

  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return reject("A bare number has no unit and is not treated as a dimension.");
  }
  if (/\b(?:sq\.?\s*ft|sqft|sf|square\s+feet|sq\.?\s*m|sqm|square\s+met(?:er|re)s?|acres?)\b/i.test(text)) {
    return reject("Area is not a length dimension.");
  }
  if (/\d+\s*[x×]\s*\d+/.test(text)) {
    return reject("A pair of values without units is ambiguous.");
  }
  return reject("No supported length unit was found.");
}

function splitDualValue(text: string): { primary: string; alternate: string } | null {
  const match = text.match(/^(.+?)\s*[\(\[]\s*([^\)\]]+?)\s*[\)\]]$/);
  if (!match) return null;
  return { primary: match[1].trim(), alternate: match[2].trim() };
}

/**
 * Parse one complete dimension annotation.
 *
 * A dual-unit annotation such as `12'-6" (3810 mm)` returns the primary value
 * plus an alternate. Both are preserved. A disagreement is reported as a
 * contradiction; the parser never chooses the more convenient value.
 */
export function parseDimension(raw: string): DimensionParse {
  const text = canonicalText(raw);
  if (!text) return { status: "rejected", reason: "The annotation is empty." };
  if (text.length > 80) {
    return { status: "rejected", reason: "The annotation is longer than 80 characters; it is not treated as one dimension." };
  }

  const dual = splitDualValue(text);
  if (dual) {
    const primary = parseSingle(dual.primary);
    if (primary.status === "rejected") {
      return { status: "rejected", reason: `The primary value is not a supported dimension: ${primary.reason}` };
    }
    const alternate = parseSingle(dual.alternate);
    if (alternate.status === "rejected") {
      return {
        status: "parsed",
        dimension: primary.dimension,
        alternates: [],
        contradiction: false,
        notes: ["The secondary unit value could not be parsed."],
      };
    }
    const difference = Math.abs(primary.dimension.millimetres - alternate.dimension.millimetres);
    const tolerance = Math.max(5, Math.max(primary.dimension.millimetres, alternate.dimension.millimetres) * 0.005);
    const contradiction = difference > tolerance;
    return {
      status: "parsed",
      dimension: primary.dimension,
      alternates: [alternate.dimension],
      contradiction,
      notes: [
        contradiction
          ? `The two stated unit values differ by ${Math.round(difference)} mm.`
          : "The two stated unit values agree within 0.5%.",
      ],
    };
  }

  const single = parseSingle(text);
  if (single.status === "rejected") return { status: "rejected", reason: single.reason };
  return {
    status: "parsed",
    dimension: single.dimension,
    alternates: [],
    contradiction: false,
    notes: single.dimension.notes,
  };
}

const PRIME = "['\u2018\u2019\u2032]";
const QUOTE = '["\u201c\u201d\u2033]';
const FEET_UNIT = `(?:${PRIME}|ft\\.?|feet)`;

const TOKEN_SOURCE = [
  // 12'-6", 12' 6", 12'6", 12', 12.5', 12 ft 6 in
  `${NUMBER}\\s*${FEET_UNIT}\\s*(?:-\\s*)?(?:${NUMBER}\\s*(?:[-\\s]+\\d+\\s*\\/\\s*\\d+)?\\s*(?:${QUOTE}|inch(?:es)?\\b|in\\b\\.?)?)?`,
  // 6 1/2" or 6-1/2"
  `${NUMBER}[-\\s]+\\d+\\s*\\/\\s*\\d+\\s*(?:${QUOTE}|inch(?:es)?\\b|in\\b\\.?)`,
  // 1/4 INCH, 3/8 mm
  `\\d+\\s*\\/\\s*\\d+\\s*(?:mm|cm|inch(?:es)?\\b|in\\b|ft|feet|m)\\b`,
  // 1/2"
  `\\d+\\s*\\/\\s*\\d+\\s*(?:${QUOTE}|inch(?:es)?\\b|in\\b\\.?)`,
  // 6"
  `${NUMBER}\\s*(?:${QUOTE}|inch(?:es)?\\b|in\\b\\.?)`,
  // 3.81 m, 16 INCH, 14-INCH
  `${NUMBER}\\s*[-\\s]?\\s*(?:mm|cm|meters?|metres?|m|ft|feet|inch(?:es)?|in)\\b`,
].join("|");

const TOKEN_RE = new RegExp(TOKEN_SOURCE, "gi");
const DUAL_TOKEN_RE = new RegExp(String.raw`(?:${TOKEN_SOURCE})\s*[\(\[]\s*(?:${TOKEN_SOURCE})\s*[\)\]]`, "gi");

export interface DimensionScanLine {
  /** Caller's line index, used to attach a measurement to its region. */
  lineIndex: number;
  pageNo: number;
  text: string;
  box: DrawingBox | null;
  boxes: DrawingTextBox[];
  method: DrawingExtractionMethod;
}

export interface ScannedDimension {
  lineIndex: number;
  raw: string;
  label: string | null;
  lineText: string;
  pageNo: number;
  box: DrawingBox | null;
  method: DrawingExtractionMethod;
  parse: DimensionParse;
}

export interface DimensionScanResult {
  annotations: ScannedDimension[];
  /** Lines that state a ratio, scale, slope, pitch, grade, percentage, or per-foot rate rather than a length. */
  skippedRatioLines: number;
  /** Lines that look like a bearing (`N 45° 30' 00"`), not a length. */
  skippedBearingLines: number;
}

function compact(value: string): string {
  return canonicalText(value)
    .toLowerCase()
    .replace(/[^a-z0-9'".-]+/g, "")
    .trim();
}

function toBox(box: DrawingBox): DrawingBox {
  return {
    x: Number(Math.max(0, box.x).toFixed(4)),
    y: Number(Math.max(0, box.y).toFixed(4)),
    width: Number(Math.max(0, box.width).toFixed(4)),
    height: Number(Math.max(0, box.height).toFixed(4)),
  };
}

function unionBoxes(boxes: DrawingBox[]): DrawingBox {
  const minX = Math.min(...boxes.map((box) => box.x));
  const minY = Math.min(...boxes.map((box) => box.y));
  const maxX = Math.max(...boxes.map((box) => box.x + box.width));
  const maxY = Math.max(...boxes.map((box) => box.y + box.height));
  return toBox({ x: minX, y: minY, width: maxX - minX, height: maxY - minY });
}

/** Locate the nearest text run(s) that contain the raw token. */
function locateToken(boxes: DrawingTextBox[], raw: string): DrawingBox | null {
  const needle = compact(raw);
  if (!needle) return null;
  const sorted = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);

  for (const box of sorted) {
    if (compact(box.text).includes(needle)) return toBox(box);
  }

  for (let start = 0; start < sorted.length; start += 1) {
    const anchor = sorted[start];
    const anchorCenter = anchor.y + anchor.height / 2;
    let combined = compact(anchor.text);
    const matched: DrawingTextBox[] = [anchor];
    for (let index = start + 1; index < sorted.length && matched.length < 10; index += 1) {
      const next = sorted[index];
      const nextCenter = next.y + next.height / 2;
      if (Math.abs(nextCenter - anchorCenter) > Math.max(anchor.height, next.height) * 0.5) break;
      combined = `${combined}${compact(next.text)}`;
      matched.push(next);
      if (combined.includes(needle)) return unionBoxes(matched);
    }
  }
  return null;
}

function labelFor(text: string, index: number): string | null {
  const prefix = text.slice(0, index).replace(/^\s*\d+[.)]\s*/, "");
  // Keep the label before a trailing colon (`BUILDING HEIGHT: 27'-0"`). When
  // text follows the colon (`SIDING: FIBER CEMENT LAP, 7 INCH`), use the last
  // segment so a field prefix does not swallow the whole label.
  const separator = Math.max(prefix.lastIndexOf(":"), prefix.lastIndexOf(";"));
  const afterSeparator = separator >= 0 ? prefix.slice(separator + 1).trim() : "";
  const segment = afterSeparator.length >= 2 ? afterSeparator : prefix;
  const label = segment
    .replace(/^[\s,;:.()\-–—]+/, "")
    .replace(/^\([^)]*\)\s*/, "")
    .replace(/[\s,;:\-–—(@]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return label.length >= 2 ? label : null;
}

/**
 * Scan text lines for explicit dimension annotations.
 *
 * Lines with an equals sign, a ratio, a scale, a slope, a pitch, a grade, a
 * percentage, or a per-foot rate are ignored because they are not lengths.
 * Bearing lines are ignored because degrees/minutes/seconds are angular. Both
 * skips are counted so the caller can report them instead of silently dropping
 * information.
 */
export function scanDimensionAnnotations(lines: DimensionScanLine[]): DimensionScanResult {
  const annotations: ScannedDimension[] = [];
  let skippedRatioLines = 0;
  let skippedBearingLines = 0;

  for (const line of lines) {
    if (!line.text) continue;
    const nonLength =
      line.text.includes("=") ||
      /\b(?:slope|pitch|ratio)\b/i.test(line.text) ||
      /\bper\s+(?:linear\s+)?(?:foot|feet|ft|met(?:er|re))\b/i.test(line.text) ||
      /%/.test(line.text) ||
      /\b\d+(?:\.\d+)?\s*:\s*\d+(?:\.\d+)?\b/.test(line.text);
    if (nonLength) {
      skippedRatioLines += 1;
      continue;
    }
    if (/[°]/.test(line.text) || /\b[NS]\s*\d{1,3}[°\s]/.test(line.text)) {
      skippedBearingLines += 1;
      continue;
    }

    // A dual-unit annotation is one measurement, not two. Parse it first and
    // suppress its component tokens so a contradiction stays attached to the
    // annotation that states both values.
    const dualSpans: { start: number; end: number }[] = [];
    DUAL_TOKEN_RE.lastIndex = 0;
    for (const match of line.text.matchAll(DUAL_TOKEN_RE)) {
      const raw = match[0].trim();
      if (!raw) continue;
      const parse = parseDimension(raw);
      annotations.push({
        lineIndex: line.lineIndex,
        raw,
        label: labelFor(line.text, match.index),
        lineText: line.text,
        pageNo: line.pageNo,
        box: line.boxes.length > 0 ? locateToken(line.boxes, raw) : null,
        method: line.method,
        parse,
      });
      dualSpans.push({ start: match.index, end: match.index + match[0].length });
    }

    TOKEN_RE.lastIndex = 0;
    for (const match of line.text.matchAll(TOKEN_RE)) {
      if (dualSpans.some((span) => match.index >= span.start && match.index < span.end)) continue;
      const raw = match[0].trim();
      if (!raw) continue;
      const parse = parseDimension(raw);
      annotations.push({
        lineIndex: line.lineIndex,
        raw,
        label: labelFor(line.text, match.index),
        lineText: line.text,
        pageNo: line.pageNo,
        box: line.boxes.length > 0 ? locateToken(line.boxes, raw) : null,
        method: line.method,
        parse,
      });
    }
  }

  return { annotations, skippedRatioLines, skippedBearingLines };
}
