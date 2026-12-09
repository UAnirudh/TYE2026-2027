import { describe, expect, it } from "vitest";

import { documentCategoryProgress, type DocumentProgressRow } from "./document-progress";

function row(overrides: Partial<DocumentProgressRow> = {}): DocumentProgressRow {
  return {
    category: "site_plan",
    current_version_id: "v1",
    processing_status: "ready",
    version_count: 1,
    ...overrides,
  };
}

describe("documentCategoryProgress", () => {
  it("treats a category as ready when any current version is ready", () => {
    const progress = documentCategoryProgress([
      row(),
      row({ current_version_id: "v2", processing_status: "failed", version_count: 2 }),
    ]);

    expect(progress.get("site_plan")).toEqual({ status: "ready", versionCount: 3 });
  });

  it("reports failed when no current version is ready", () => {
    const progress = documentCategoryProgress([
      row({ processing_status: "failed" }),
      row({ current_version_id: "v2", processing_status: "queued" }),
    ]);

    expect(progress.get("site_plan")?.status).toBe("failed");
  });

  it("reports processing only for a current queued version", () => {
    const progress = documentCategoryProgress([row({ processing_status: "processing" })]);

    expect(progress.get("site_plan")?.status).toBe("processing");
  });

  it("does not call a document with no current version processing", () => {
    const progress = documentCategoryProgress([
      row({ current_version_id: null, processing_status: null, version_count: 2 }),
    ]);

    expect(progress.get("site_plan")).toEqual({ status: "missing", versionCount: 2 });
  });

  it("keeps categories separate and sums their versions", () => {
    const progress = documentCategoryProgress([
      row(),
      row({ category: "floor_plan", current_version_id: "v3", processing_status: "queued", version_count: 4 }),
    ]);

    expect(progress.get("site_plan")?.status).toBe("ready");
    expect(progress.get("floor_plan")).toEqual({ status: "processing", versionCount: 4 });
  });
});
