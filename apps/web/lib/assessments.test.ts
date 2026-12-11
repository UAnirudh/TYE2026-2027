import { describe, expect, it, vi } from "vitest";
import type { AssessmentFactRecord } from "@civiclayer/rules-engine";

vi.mock("server-only", () => ({}));

import { evidencePointerFailures } from "./assessments";

/**
 * Every pointer in a sealed record must name a document of this application and
 * an existing page. A range adds one pointer per contributing sheet, so the
 * check cannot stop at the primary fact link.
 */

const versions = new Set(["dver_site", "dver_floor"]);
const pages = new Set(["dver_site:1", "dver_floor:2"]);

function fact(overrides: Partial<AssessmentFactRecord> = {}): AssessmentFactRecord {
  return {
    key: "doc.front_setback_ft",
    label: "Front setback",
    value: 6,
    unit: "ft",
    source: "document",
    evidenceStatus: "located",
    documentId: "doc_site",
    documentVersionId: "dver_site",
    pageNo: 1,
    excerpt: "FRONT SETBACK 6 FT",
    bbox: null,
    bounds: { low: 4, high: 6 },
    evidence: ["dver_site:1", "dver_floor:2"],
    ...overrides,
  };
}

describe("evidencePointerFailures", () => {
  it("accepts a located fact and both range pointers", () => {
    expect(evidencePointerFailures([fact()], versions, pages)).toEqual([]);
  });

  it("rejects a primary version that is not part of this application", () => {
    const failures = evidencePointerFailures([fact({ documentVersionId: "dver_other" })], versions, pages);
    expect(failures.map((failure) => failure.code)).toContain("evidence_not_owned");
  });

  it("rejects a page that no longer exists", () => {
    const failures = evidencePointerFailures([fact({ pageNo: 9 })], versions, pages);
    expect(failures.map((failure) => failure.code)).toContain("evidence_page_missing");
  });

  it("rejects a range pointer to another application", () => {
    const failures = evidencePointerFailures([fact({ evidence: ["dver_site:1", "dver_other:1"] })], versions, pages);
    expect(failures.map((failure) => failure.code)).toContain("evidence_pointer_not_owned");
  });

  it("rejects a range pointer to a missing page", () => {
    const failures = evidencePointerFailures([fact({ evidence: ["dver_site:1", "dver_floor:7"] })], versions, pages);
    expect(failures.map((failure) => failure.code)).toContain("evidence_pointer_page_missing");
  });

  it("rejects a malformed range pointer", () => {
    const failures = evidencePointerFailures([fact({ evidence: ["nope"] })], versions, pages);
    expect(failures.map((failure) => failure.code)).toContain("evidence_pointer_invalid");
  });
});
