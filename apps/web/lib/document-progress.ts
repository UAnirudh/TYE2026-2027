export type DocumentCategoryStatus = "ready" | "processing" | "failed" | "missing";

export interface DocumentProgressRow {
  category: string;
  current_version_id: string | null;
  processing_status: string | null;
  version_count: number;
}

export interface DocumentCategoryProgress {
  status: DocumentCategoryStatus;
  versionCount: number;
}

/**
 * Reduce every document in a category to one state for the permit checklist.
 *
 * A category is ready when any current version is ready, because that is the
 * rule the completeness engine applies. A failed or queued sibling must not
 * hide a usable document, and a document with no current version is missing,
 * not processing.
 */
export function documentCategoryProgress(
  rows: readonly DocumentProgressRow[],
): Map<string, DocumentCategoryProgress> {
  const interim = new Map<
    string,
    { ready: boolean; failed: boolean; processing: boolean; versionCount: number }
  >();

  for (const row of rows) {
    const entry = interim.get(row.category) ?? {
      ready: false,
      failed: false,
      processing: false,
      versionCount: 0,
    };
    entry.versionCount += row.version_count;
    if (row.current_version_id) {
      if (row.processing_status === "ready") entry.ready = true;
      else if (row.processing_status === "failed") entry.failed = true;
      else entry.processing = true;
    }
    interim.set(row.category, entry);
  }

  const result = new Map<string, DocumentCategoryProgress>();
  for (const [category, entry] of interim) {
    result.set(category, {
      status: entry.ready ? "ready" : entry.failed ? "failed" : entry.processing ? "processing" : "missing",
      versionCount: entry.versionCount,
    });
  }
  return result;
}
