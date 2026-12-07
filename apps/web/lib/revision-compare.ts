import "server-only";
import { all, one } from "@civiclayer/database";

export interface TextBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageRecord {
  pageNo: number;
  text: string;
  boxes: TextBox[];
}

export interface LineChange {
  kind: "added" | "removed";
  page: number;
  text: string;
  boxes: TextBox[];
}

export interface DimensionChange {
  page: number;
  before: string;
  after: string;
}

export interface RevisionDiff {
  from: { id: string; versionNo: number; uploadedAt: string; filename: string; pageCount: number };
  to: { id: string; versionNo: number; uploadedAt: string; filename: string; pageCount: number };
  added: LineChange[];
  removed: LineChange[];
  dimensionChanges: DimensionChange[];
  sheets: { before: string[]; after: string[]; added: string[]; removed: string[] };
  changedPages: { page: number; added: number; removed: number }[];
  summary: string;
}

function parseBoxes(json: string | null): TextBox[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return [];
    const boxes: TextBox[] = [];
    for (const box of parsed) {
      if (!box || typeof box !== "object") continue;
      const candidate = box as Record<string, unknown>;
      const text = [candidate.text, candidate.str].find((value) => typeof value === "string");
      const x = [candidate.x, candidate.left].find((value) => typeof value === "number");
      const y = [candidate.y, candidate.top].find((value) => typeof value === "number");
      const width = [candidate.width, candidate.w].find((value) => typeof value === "number");
      const height = [candidate.height, candidate.h].find((value) => typeof value === "number");
      if (typeof text !== "string" || typeof x !== "number" || typeof y !== "number" || typeof width !== "number" || typeof height !== "number") {
        continue;
      }
      boxes.push({ text, x, y, width, height });
    }
    return boxes;
  } catch {
    return [];
  }
}

function loadPages(versionId: string): PageRecord[] {
  return all<{ page_no: number; text: string | null; text_boxes_json: string | null }>(
    "SELECT page_no, text, text_boxes_json FROM document_pages WHERE document_version_id = ? ORDER BY page_no",
    [versionId],
  ).map((page) => ({ pageNo: page.page_no, text: page.text ?? "", boxes: parseBoxes(page.text_boxes_json) }));
}

function linesFor(page: PageRecord): string[] {
  return (page.text ?? "")
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0);
}

function boxesFor(line: string, boxes: TextBox[]): TextBox[] {
  const normalized = line.toLowerCase();
  const matches = boxes.filter((box) => normalized.includes(box.text.toLowerCase().trim()) && box.text.trim().length > 2);
  if (matches.length > 0) return matches.slice(0, 3);
  const firstToken = normalized.split(" ").slice(0, 3).join(" ");
  return boxes.filter((box) => firstToken.length > 4 && box.text.toLowerCase().includes(firstToken)).slice(0, 2);
}

const DIMENSION = /(\d+(?:\.\d+)?)\s*(?:ft|feet|')/gi;

function dimensionLines(lines: string[]): string[] {
  return lines.filter((line) => {
    DIMENSION.lastIndex = 0;
    return DIMENSION.test(line) && /(setback|height|area|width|depth|length|clearance|distance|sq)/i.test(line);
  });
}

function tokenSimilarity(a: string, b: string): number {
  const left = new Set(a.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean));
  const right = new Set(b.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean));
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

export function loadVersions(documentId: string) {
  return all<{
    id: string;
    version_no: number;
    filename: string;
    uploaded_at: string;
    page_count: number | null;
    processing_status: string;
  }>(
    "SELECT id, version_no, filename, uploaded_at, page_count, processing_status FROM document_versions WHERE document_id = ? ORDER BY version_no DESC",
    [documentId],
  );
}

/**
 * Deterministic revision comparison over extracted text and text positions.
 * It reports what the extraction can actually support; it never infers geometry
 * from a raster image or claims that an unchanged drawing is compliant.
 */
export function compareVersions(documentId: string, fromVersionId: string, toVersionId: string): RevisionDiff | null {
  const versions = all<{
    id: string;
    document_id: string;
    version_no: number;
    filename: string;
    uploaded_at: string;
    page_count: number | null;
  }>("SELECT id, document_id, version_no, filename, uploaded_at, page_count FROM document_versions WHERE id IN (?, ?)", [
    fromVersionId,
    toVersionId,
  ]);
  if (versions.length !== 2 || versions.some((version) => version.document_id !== documentId)) return null;
  const from = versions.find((version) => version.id === fromVersionId)!;
  const to = versions.find((version) => version.id === toVersionId)!;
  const fromPages = loadPages(fromVersionId);
  const toPages = loadPages(toVersionId);

  const added: LineChange[] = [];
  const removed: LineChange[] = [];
  const maxPage = Math.max(fromPages.length, toPages.length, from.page_count ?? 0, to.page_count ?? 0);

  for (let pageNumber = 1; pageNumber <= maxPage; pageNumber += 1) {
    const before = fromPages.find((page) => page.pageNo === pageNumber);
    const after = toPages.find((page) => page.pageNo === pageNumber);
    const beforeLines = before ? linesFor(before) : [];
    const afterLines = after ? linesFor(after) : [];
    const remainingBefore = [...beforeLines];
    for (const line of afterLines) {
      const index = remainingBefore.findIndex((candidate) => candidate === line);
      if (index >= 0) remainingBefore.splice(index, 1);
      else
        added.push({
          kind: "added",
          page: pageNumber,
          text: line,
          boxes: boxesFor(line, after?.boxes ?? []),
        });
    }
    for (const line of remainingBefore) {
      removed.push({
        kind: "removed",
        page: pageNumber,
        text: line,
        boxes: boxesFor(line, before?.boxes ?? []),
      });
    }
  }

  // Pair dimension-like removed/added lines on the same page when they share
  // most of their wording; this is a text change, not a measured geometry diff.
  const dimensionChanges: DimensionChange[] = [];
  const usedAdded = new Set<number>();
  for (const oldLine of dimensionLines(removed.map((change) => change.text))) {
    let best = -1;
    let bestScore = 0.35;
    added.forEach((change, index) => {
      if (usedAdded.has(index)) return;
      if (!dimensionLines([change.text]).length) return;
      const score = tokenSimilarity(oldLine, change.text);
      if (score > bestScore) {
        best = index;
        bestScore = score;
      }
    });
    if (best >= 0) {
      usedAdded.add(best);
      const oldPage = removed.find((change) => change.text === oldLine)?.page ?? 0;
      dimensionChanges.push({ page: oldPage, before: oldLine, after: added[best].text });
    }
  }

  const sheetPattern = /^(?:SHEET\s*)?([A-Z]{1,2}-?\d{2,4})\b/i;
  const sheets = (pages: PageRecord[]) =>
    Array.from(
      new Set(
        pages
          .flatMap((page) => linesFor(page))
          .map((line) => line.match(sheetPattern)?.[1]?.toUpperCase())
          .filter((value): value is string => Boolean(value)),
      ),
    );
  const beforeSheets = sheets(fromPages);
  const afterSheets = sheets(toPages);

  const changedPages = Array.from({ length: maxPage }, (_, index) => index + 1)
    .map((page) => ({
      page,
      added: added.filter((change) => change.page === page).length,
      removed: removed.filter((change) => change.page === page).length,
    }))
    .filter((entry) => entry.added > 0 || entry.removed > 0);

  const pageDelta = (to.page_count ?? toPages.length) - (from.page_count ?? fromPages.length);
  const parts = [
    `${added.length} line(s) added`,
    `${removed.length} line(s) removed`,
    dimensionChanges.length ? `${dimensionChanges.length} dimension-related text change(s)` : null,
    pageDelta !== 0 ? `${pageDelta > 0 ? "+" : ""}${pageDelta} page(s)` : null,
    changedPages.length ? `${changedPages.length} page(s) changed` : null,
  ].filter(Boolean);

  return {
    from: {
      id: from.id,
      versionNo: from.version_no,
      uploadedAt: from.uploaded_at,
      filename: from.filename,
      pageCount: from.page_count ?? fromPages.length,
    },
    to: {
      id: to.id,
      versionNo: to.version_no,
      uploadedAt: to.uploaded_at,
      filename: to.filename,
      pageCount: to.page_count ?? toPages.length,
    },
    added,
    removed,
    dimensionChanges,
    sheets: {
      before: beforeSheets,
      after: afterSheets,
      added: afterSheets.filter((sheet) => !beforeSheets.includes(sheet)),
      removed: beforeSheets.filter((sheet) => !afterSheets.includes(sheet)),
    },
    changedPages,
    summary: parts.length ? parts.join(" · ") : "No extracted text differences were found.",
  };
}

export function versionForDocument(documentId: string, versionId: string | null | undefined) {
  return one<{ id: string; version_no: number; page_count: number | null; processing_status: string }>(
    "SELECT id, version_no, page_count, processing_status FROM document_versions WHERE id = ? AND document_id = ?",
    [versionId ?? "", documentId],
  );
}
