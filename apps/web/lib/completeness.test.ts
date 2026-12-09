import { beforeEach, describe, expect, it, vi } from "vitest";

// The library is server-only in the Next.js build. The marker package throws by
// design outside a server component, so the test replaces it. Nothing else in
// the module is stubbed: the database is a real in-memory SQLite schema.
vi.mock("server-only", () => ({}));

import { all, count, run, useInMemoryDb } from "@civiclayer/database";
import { listCompletenessChecks, readLatestCompletenessCheck, runCompletenessCheck } from "./completeness";
import { evaluateApplicantReadiness } from "./readiness";
import type { PermitAccess } from "./permits";

const MUNI = "mun_cmp";
const PERMIT = "pmt_cmp";
const TYPE = "ptp_cmp";
const NOW = "2026-12-09T10:00:00.000Z";

const FORM = JSON.stringify([
  {
    key: "relationship",
    label: "Your relationship to the property",
    type: "select",
    required: true,
    options: ["owner", "contractor", "agent"],
  },
  { key: "stories", label: "Number of stories", type: "number", required: true, unit: "stories" },
  {
    key: "proposed_building_area_sqft",
    label: "Proposed building area",
    type: "number",
    required: true,
    unit: "sq ft",
  },
  {
    key: "contractor_license",
    label: "Contractor licence number",
    type: "text",
    required: false,
    requiredWhen: { field: "relationship", equals: "contractor" },
  },
]);

function permit(): PermitAccess {
  return {
    id: PERMIT,
    municipality_id: MUNI,
    permit_number: "BLD-2026-9002",
    status: "SUBMITTED",
    applicant_user_id: null,
    applicant_name: "Test Applicant",
    applicant_email: "applicant@example.test",
    applicant_phone: null,
    applicant_relationship: "owner",
    permit_type_id: TYPE,
    property_id: "prp_cmp",
    assigned_reviewer_id: null,
    assigned_department_id: null,
    submitted_at: NOW,
    target_review_at: null,
    sla_days: 20,
    description: "A test application used by the completeness suite.",
    valuation_cents: 100_000,
  };
}

function addAnswer(key: string, value: string): void {
  run(
    `INSERT INTO application_answers (id, permit_id, field_key, value, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [`ans_${key}`, PERMIT, key, value, NOW, NOW],
  );
}

function addDocument(status: "ready" | "queued"): void {
  run(
    `INSERT INTO documents (id, municipality_id, permit_id, name, category, current_version_id, created_at, updated_at)
     VALUES ('doc_cmp', ?, ?, 'site-plan.pdf', 'site_plan', 'dver_cmp', ?, ?)`,
    [MUNI, PERMIT, NOW, NOW],
  );
  run(
    `INSERT INTO document_versions (id, document_id, version_no, storage_key, filename, mime_type, size_bytes,
       checksum_sha256, uploaded_at, processing_status, page_count)
     VALUES ('dver_cmp', 'doc_cmp', 1, 'storage/site-plan.pdf', 'site-plan.pdf', 'application/pdf', 2048,
       'checksum-cmp', ?, ?, 1)`,
    [NOW, status],
  );
}

function addExtractedArea(value: string): void {
  run(
    `INSERT INTO extracted_fields (id, municipality_id, permit_id, document_version_id, page_no, field_key, label,
       raw_value, normalized_value, unit, method, verification_status, created_at)
     VALUES ('ef_cmp', ?, ?, 'dver_cmp', 1, 'proposed_building_area_sqft', 'Proposed building area',
       ?, ?, 'sqft', 'text_rule', 'unverified', ?)`,
    [MUNI, PERMIT, value, value, NOW],
  );
}

function seedFixture(): void {
  run(
    "INSERT INTO organizations (id, name, slug, plan, status, created_at) VALUES ('org_cmp', 'Test Org', 'test-org-cmp', 'pilot', 'active', ?)",
    [NOW],
  );
  run(
    `INSERT INTO municipalities (id, org_id, name, slug, state, timezone, settings_json, created_at)
     VALUES (?, 'org_cmp', 'Testville', 'testville-cmp', 'WA', 'America/Los_Angeles', '{}', ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO properties (id, municipality_id, address_line1, city, state, postal_code, zoning, created_at)
     VALUES ('prp_cmp', ?, '12 Test Ave', 'Testville', 'WA', '98000', 'R-1', ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO permit_types (id, municipality_id, code, name, category, form_schema_json, required_documents_json, created_at)
     VALUES (?, ?, 'SFR', 'Residential new construction', 'Residential', ?, '["site_plan"]', ?)`,
    [TYPE, MUNI, FORM, NOW],
  );
  run(
    `INSERT INTO permits (id, municipality_id, permit_number, permit_type_id, property_id, applicant_name, applicant_email,
       description, valuation_cents, status, submitted_at, created_at, updated_at)
     VALUES (?, ?, 'BLD-2026-9002', ?, 'prp_cmp', 'Test Applicant', 'applicant@example.test',
       'A test application used by the completeness suite.', 100000, 'SUBMITTED', ?, ?, ?)`,
    [PERMIT, MUNI, TYPE, NOW, NOW, NOW],
  );
  addAnswer("relationship", "owner");
  addAnswer("stories", "2");
  addAnswer("proposed_building_area_sqft", "2000");
  addDocument("ready");
  addExtractedArea("2000");
}

describe("runCompletenessCheck", () => {
  beforeEach(() => {
    useInMemoryDb();
    seedFixture();
  });

  it("stores a report for a complete submission and records an audit event", () => {
    const result = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });

    expect(result.report.outcome).toBe("complete");
    expect(result.report.missingFields).toHaveLength(0);
    expect(result.report.missingDocuments).toHaveLength(0);
    expect(result.report.requirementsSatisfied).toBe(4);
    expect(result.cached).toBe(false);
    expect(count("SELECT COUNT(*) AS c FROM completeness_checks WHERE permit_id = ?", [PERMIT])).toBe(1);
    expect(
      count("SELECT COUNT(*) AS c FROM audit_events WHERE entity_id = ? AND action = 'completeness.checked'", [PERMIT]),
    ).toBe(1);
  });

  it("returns the stored row for an unchanged repeat instead of duplicating it", () => {
    const first = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    const second = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });

    expect(second.cached).toBe(true);
    expect(second.checkId).toBe(first.checkId);
    expect(second.report.inputsFingerprint).toBe(first.report.inputsFingerprint);
    expect(count("SELECT COUNT(*) AS c FROM completeness_checks WHERE permit_id = ?", [PERMIT])).toBe(1);
    expect(
      count("SELECT COUNT(*) AS c FROM audit_events WHERE entity_id = ? AND action = 'completeness.checked'", [PERMIT]),
    ).toBe(1);
  });

  it("creates a new report when an answer changes and preserves the previous row", () => {
    const first = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    run("UPDATE application_answers SET value = '2200' WHERE permit_id = ? AND field_key = 'proposed_building_area_sqft'", [
      PERMIT,
    ]);
    const second = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });

    expect(second.cached).toBe(false);
    expect(second.checkId).not.toBe(first.checkId);
    expect(second.report.outcome).toBe("needs_human_review");
    expect(second.report.potentialInconsistencies).toHaveLength(1);
    expect(second.report.potentialInconsistencies[0]?.detail).toContain("2200");
    expect(second.report.potentialInconsistencies[0]?.detail).toContain("2000");
    expect(count("SELECT COUNT(*) AS c FROM completeness_checks WHERE permit_id = ?", [PERMIT])).toBe(2);
  });

  it("does not count an unprocessed document as available", () => {
    run("UPDATE document_versions SET processing_status = 'queued' WHERE id = 'dver_cmp'");
    const result = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });

    expect(result.report.outcome).toBe("needs_human_review");
    expect(result.report.missingDocuments).toHaveLength(0);
    expect(result.report.undeterminedRequirements[0]?.status).toBe("not_processed");
  });

  it("applies an administrator-authored conditional requirement", () => {
    run("UPDATE application_answers SET value = 'contractor' WHERE permit_id = ? AND field_key = 'relationship'", [PERMIT]);
    const result = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });

    expect(result.report.outcome).toBe("incomplete");
    expect(result.report.missingFields.map((item) => item.requirementKey)).toContain("contractor_license");
  });

  it("returns the most recent stored report for the permit", () => {
    const first = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    run("UPDATE application_answers SET value = '2200' WHERE permit_id = ? AND field_key = 'proposed_building_area_sqft'", [
      PERMIT,
    ]);
    const second = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    const latest = readLatestCompletenessCheck(permit());

    expect(latest?.checkId).toBe(second.checkId);
    expect(latest?.stale).toBe(false);
    expect(latest?.checkId).not.toBe(first.checkId);
    expect(latest?.report.inputsFingerprint).toBe(second.report.inputsFingerprint);
  });

  it("lists recent stored checks newest first from the summary columns", () => {
    const first = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    run("UPDATE application_answers SET value = '2200' WHERE permit_id = ? AND field_key = 'proposed_building_area_sqft'", [
      PERMIT,
    ]);
    const second = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    const history = listCompletenessChecks(PERMIT, MUNI);

    expect(history).toHaveLength(2);
    expect(history[0]?.id).toBe(second.checkId);
    expect(history[1]?.id).toBe(first.checkId);
    expect(history[0]?.outcome).toBe("needs_human_review");
    expect(history[0]?.inconsistencies).toBe(1);
    expect(history[0]?.missingDocuments).toBe(0);
  });

  it("does not return another municipality's report", () => {
    runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    expect(readLatestCompletenessCheck({ ...permit(), municipality_id: "mun_other" })).toBeNull();
  });

  it("marks a stored report stale when an answer changes before a re-run", () => {
    const first = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    run("UPDATE application_answers SET value = '2200' WHERE permit_id = ? AND field_key = 'proposed_building_area_sqft'", [
      PERMIT,
    ]);
    const latest = readLatestCompletenessCheck(permit());

    expect(latest?.checkId).toBe(first.checkId);
    expect(latest?.stale).toBe(true);
    expect(latest?.staleReason).toContain("changed after this check");

    const second = runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    const refreshed = readLatestCompletenessCheck(permit());
    expect(refreshed?.checkId).toBe(second.checkId);
    expect(refreshed?.stale).toBe(false);
  });

  it("leaves the permit status and findings unchanged", () => {
    runCompletenessCheck({ permit: permit(), actorId: "user_cmp" });
    const status = all<{ status: string }>("SELECT status FROM permits WHERE id = ?", [PERMIT]);
    expect(status[0]?.status).toBe("SUBMITTED");
    expect(count("SELECT COUNT(*) AS c FROM findings WHERE permit_id = ?", [PERMIT])).toBe(0);
  });
});

describe("evaluateApplicantReadiness", () => {
  beforeEach(() => {
    useInMemoryDb();
    seedFixture();
  });

  it("returns a configuration-problem view when the form configuration has the wrong shape", () => {
    run("UPDATE permit_types SET form_schema_json = '{\"bad\":true}' WHERE id = ?", [TYPE]);
    const readiness = evaluateApplicantReadiness(permit());

    expect(readiness.overall).toBe("configuration_problem");
    expect(readiness.inputsFingerprint).toBeNull();
    expect(readiness.items[0]?.action).toContain("still submit");
  });

  it("returns a configuration-problem view when the document configuration has the wrong shape", () => {
    run("UPDATE permit_types SET required_documents_json = '{\"bad\":true}' WHERE id = ?", [TYPE]);
    const readiness = evaluateApplicantReadiness(permit());

    expect(readiness.overall).toBe("configuration_problem");
    expect(readiness.items[0]?.detail).toContain("required-document configuration");
  });
});
