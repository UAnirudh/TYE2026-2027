import type { ExtractedPage, ExtractedTextBox } from "./extract";

export interface NormalizedBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Convert PDF user-space boxes to normalized, top-left-origin rectangles. */
export function normalizeBoxes(page: ExtractedPage): (NormalizedBox & { text: string })[] {
  const safeWidth = page.width || 612;
  const safeHeight = page.height || 792;
  return page.boxes.map((box) => ({
    text: box.text,
    x: round(box.x / safeWidth),
    y: round((safeHeight - box.y - box.height) / safeHeight),
    width: round(box.width / safeWidth),
    height: round(box.height / safeHeight),
  }));
}

function round(value: number): number {
  return Math.max(0, Math.min(1, Number(value.toFixed(4))));
}

/**
 * Find the region of the page that contains a phrase.
 *
 * Matching is token-based and tolerant of line wrapping: we find the sequence of
 * boxes whose combined text contains the phrase, then union their bounds. When
 * the phrase cannot be located we return null rather than inventing coordinates.
 */
export function locatePhrase(page: ExtractedPage, phrase: string): NormalizedBox | null {
  const needle = normalise(phrase);
  if (!needle || needle.length < 3) return null;

  // 1. A single text run that contains the phrase is the best evidence: it is
  //    exactly the glyph run a reviewer should see highlighted.
  for (const box of page.boxes) {
    const text = normalise(box.text);
    if (text.includes(needle)) return toBox(box, page);
  }

  // 2. Otherwise, accumulate neighbouring runs on the same baseline (a phrase
  //    split across runs), never spanning unrelated lines.
  for (let start = 0; start < page.boxes.length; start += 1) {
    const anchor = page.boxes[start];
    let combined = normalise(anchor.text);
    const matched: ExtractedTextBox[] = [anchor];
    for (let i = start + 1; i < page.boxes.length && matched.length < 8; i += 1) {
      const box = page.boxes[i];
      if (Math.abs(box.y - anchor.y) > Math.max(3, anchor.height * 0.5)) break;
      combined = `${combined} ${normalise(box.text)}`.trim();
      matched.push(box);
      if (combined.includes(needle)) return union(matched, page);
    }
  }
  return null;
}

function toBox(box: ExtractedTextBox, page: ExtractedPage): NormalizedBox {
  const width = page.width || 612;
  const height = page.height || 792;
  return {
    x: round(box.x / width),
    y: round((height - box.y - box.height) / height),
    width: round(box.width / width),
    height: round(box.height / height),
  };
}

function union(boxes: ExtractedTextBox[], page: ExtractedPage): NormalizedBox {
  const minX = Math.min(...boxes.map((b) => b.x));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  const width = page.width || 612;
  const height = page.height || 792;
  return {
    x: round(minX / width),
    y: round((height - maxY) / height),
    width: round((maxX - minX) / width),
    height: round((maxY - minY) / height),
  };
}

export function normalise(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^a-z0-9$%.,'"/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Find the shortest excerpt around a phrase for display in a finding. */
export function excerptAround(text: string, phrase: string, radius = 90): string | null {
  const haystack = normalise(text);
  const needle = normalise(phrase);
  const index = haystack.indexOf(needle);
  if (index < 0) return null;
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + needle.length + radius);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < text.length ? "…" : "";
  return `${prefix}${text.slice(start, end).replace(/\s+/g, " ").trim()}${suffix}`;
}
