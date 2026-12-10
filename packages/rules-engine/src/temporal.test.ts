import { describe, expect, it } from "vitest";
import {
  assessCitationWindow,
  assessTimeline,
  changesBetween,
  resolveVersionAt,
  reviewsAffectedByUpdate,
  rulesReferencingSuperseded,
  temporalDecisionLabel,
  type RegulatoryVersionRecord,
} from "./temporal";

function version(overrides: Partial<RegulatoryVersionRecord> & Pick<RegulatoryVersionRecord, "id" | "version">): RegulatoryVersionRecord {
  return {
    codeRef: "CMC 18.14",
    status: "approved",
    effectiveFrom: "2024-01-01",
    effectiveTo: null,
    sectionIds: ["sec_setback"],
    ...overrides,
  };
}

describe("resolveVersionAt", () => {
  const oldVersion = version({ id: "reg_v1", version: 1, effectiveFrom: "2024-01-01", effectiveTo: "2025-12-31" });
  const newVersion = version({
    id: "reg_v2",
    version: 2,
    effectiveFrom: "2026-01-01",
    sectionIds: ["sec_setback_2026"],
  });

  it("resolves the version in force before an update", () => {
    const result = resolveVersionAt([oldVersion, newVersion], "CMC 18.14", "2025-06-01");

    expect(result.decision).toBe("resolved");
    expect(result.version?.id).toBe("reg_v1");
    expect(result.requiresHumanReview).toBe(false);
    expect(result.pending.map((entry) => entry.id)).toEqual(["reg_v2"]);
  });

  it("resolves the new version after an update without changing the old record", () => {
    const result = resolveVersionAt([oldVersion, newVersion], "CMC 18.14", "2026-06-01");

    expect(result.decision).toBe("resolved");
    expect(result.version?.id).toBe("reg_v2");
    expect(result.superseded.map((entry) => entry.id)).toEqual(["reg_v1"]);
  });

  it("reports an overlap during a transition instead of choosing a winner", () => {
    const overlap = version({ id: "reg_v2", version: 2, effectiveFrom: "2025-06-01" });
    const result = resolveVersionAt([oldVersion, overlap], "CMC 18.14", "2025-07-01");

    expect(result.decision).toBe("conflicting_versions");
    expect(result.candidates).toHaveLength(2);
    expect(result.version).toBeNull();
    expect(result.requiresHumanReview).toBe(true);
    expect(result.reasoning).toMatch(/does not infer precedence/i);
  });

  it("reports missing dates instead of assuming a version applies", () => {
    const undated = version({ id: "reg_v1", version: 1, effectiveFrom: null });
    const result = resolveVersionAt([undated], "CMC 18.14", "2026-06-01");

    expect(result.decision).toBe("missing_dates");
    expect(result.requiresHumanReview).toBe(true);
  });

  it("refuses a draft-only code reference", () => {
    const draft = version({ id: "reg_draft", version: 1, status: "draft" });
    const result = resolveVersionAt([draft], "CMC 18.14", "2026-06-01");

    expect(result.decision).toBe("not_approved");
    expect(result.requiresHumanReview).toBe(true);
  });

  it("rejects an invalid date", () => {
    const result = resolveVersionAt([oldVersion], "CMC 18.14", "summer");
    expect(result.decision).toBe("invalid_date");
    expect(temporalDecisionLabel(result.decision)).toBe("Invalid date");
  });
});

describe("assessTimeline", () => {
  it("flags overlapping versions, a gap, a dangling supersession, and a cycle", () => {
    const versions = [
      version({ id: "a", version: 1, effectiveFrom: "2024-01-01", effectiveTo: "2025-06-30" }),
      version({ id: "b", version: 2, effectiveFrom: "2025-06-01", effectiveTo: "2025-12-31", supersedesId: "missing" }),
      version({ id: "c", version: 3, effectiveFrom: "2026-03-01", supersedesId: "d" }),
      version({ id: "d", version: 4, effectiveFrom: "2027-01-01", supersedesId: "c" }),
    ];
    const result = assessTimeline(versions);
    const kinds = new Set(result.issues.map((issue) => issue.kind));

    expect(kinds.has("overlapping_versions")).toBe(true);
    expect(kinds.has("gap_between_versions")).toBe(true);
    expect(kinds.has("dangling_supersedes")).toBe(true);
    expect(kinds.has("supersedes_cycle")).toBe(true);
    expect(result.requiresHumanReview).toBe(true);
  });

  it("flags an invalid range, duplicate version numbers, and a backdated import", () => {
    const versions = [
      version({ id: "x", version: 1, effectiveFrom: "2026-06-01", effectiveTo: "2026-05-01", recordedAt: "2026-07-01" }),
      version({ id: "y", version: 1, effectiveFrom: "2025-01-01" }),
    ];
    const result = assessTimeline(versions);
    const kinds = new Set(result.issues.map((issue) => issue.kind));

    expect(kinds.has("invalid_range")).toBe(true);
    expect(kinds.has("duplicate_version_number")).toBe(true);
    expect(kinds.has("recorded_after_effective")).toBe(true);
    expect(result.issues.find((issue) => issue.kind === "recorded_after_effective")?.severity).toBe("note");
    expect(result.requiresHumanReview).toBe(true);
  });

  it("passes a clean timeline", () => {
    const result = assessTimeline([
      version({ id: "a", version: 1, effectiveFrom: "2024-01-01", effectiveTo: "2025-12-31" }),
      version({ id: "b", version: 2, effectiveFrom: "2026-01-01", supersedesId: "a" }),
    ]);

    expect(result.issues).toEqual([]);
    expect(result.requiresHumanReview).toBe(false);
  });
});

describe("changesBetween", () => {
  it("separates started and ended versions and lists undated ones", () => {
    const result = changesBetween(
      [
        version({ id: "old", version: 1, effectiveFrom: "2024-01-01", effectiveTo: "2026-03-31" }),
        version({ id: "new", version: 2, effectiveFrom: "2026-04-01" }),
        version({ id: "undated", version: 3, effectiveFrom: null }),
      ],
      "2026-01-01",
      "2026-12-31",
    );

    expect(result.valid).toBe(true);
    expect(result.started.map((entry) => entry.versionId)).toEqual(["new"]);
    expect(result.ended.map((entry) => entry.versionId)).toEqual(["old"]);
    expect(result.undated.map((entry) => entry.versionId)).toEqual(["undated"]);
  });

  it("refuses an inverted range", () => {
    const result = changesBetween([], "2026-12-31", "2026-01-01");
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/start date/i);
  });
});

describe("rulesReferencingSuperseded", () => {
  it("finds a rule that still cites the replaced version", () => {
    const versions = [
      version({ id: "old", version: 1, effectiveFrom: "2024-01-01", effectiveTo: "2025-12-31", sectionIds: ["sec_old"] }),
      version({ id: "new", version: 2, effectiveFrom: "2026-01-01", sectionIds: ["sec_new"] }),
    ];
    const stale = rulesReferencingSuperseded(
      [
        { ruleKey: "ZONE-SETBACK", codeRef: "CMC 18.14", sectionId: "sec_old" },
        { ruleKey: "ZONE-HEIGHT", codeRef: "CMC 18.14", sectionId: "sec_new" },
      ],
      versions,
      "2026-06-01",
    );

    expect(stale).toHaveLength(1);
    expect(stale[0]?.ruleKey).toBe("ZONE-SETBACK");
    expect(stale[0]?.replacementVersionId).toBe("new");
    expect(stale[0]?.reason).toMatch(/ended on 2025-12-31/);
  });
});

describe("reviewsAffectedByUpdate", () => {
  const update = version({
    id: "new",
    version: 2,
    effectiveFrom: "2026-06-01",
    sectionIds: ["sec_setback"],
  });

  it("reports an active review submitted before the update", () => {
    const impact = reviewsAffectedByUpdate(
      [
        { permitId: "pmt_before", status: "DEPARTMENT_REVIEW", submittedAt: "2026-05-01T09:00:00.000Z", sectionIds: ["sec_setback"] },
        { permitId: "pmt_after", status: "SUBMITTED", submittedAt: "2026-07-01T09:00:00.000Z", sectionIds: ["sec_setback"] },
        { permitId: "pmt_done", status: "ISSUED", submittedAt: "2026-05-01T09:00:00.000Z", sectionIds: ["sec_setback"] },
      ],
      [update],
    );

    expect(impact.affected.map((entry) => entry.permitId)).toEqual(["pmt_before"]);
    expect(impact.affected[0]?.reason).toMatch(/Preserve the historical assessment/i);
  });

  it("reports an undated review instead of assuming either outcome", () => {
    const impact = reviewsAffectedByUpdate(
      [{ permitId: "pmt_undated", status: "INTAKE_REVIEW", submittedAt: "", sectionIds: ["sec_setback"] }],
      [update],
    );

    expect(impact.affected).toHaveLength(0);
    expect(impact.undetermined[0]?.permitId).toBe("pmt_undated");
  });

  it("rejects an impossible effective date instead of normalising it", () => {
    const result = assessCitationWindow(
      { status: "approved", effectiveFrom: "2026-02-30", effectiveTo: null, codeRef: "CMC 18.14" },
      "2026-06-01",
    );

    expect(result.problem).toBe("invalid_date");
    expect(result.inForce).toBe(false);
  });
});
