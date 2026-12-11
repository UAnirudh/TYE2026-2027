import { beforeEach, describe, expect, it } from "vitest";
import { all, count, run, useInMemoryDb } from "@civiclayer/database";
import { verifySealedAssessment, type AssessmentContent } from "@civiclayer/rules-engine";
import { runPermitReview } from "./review";

/**
 * Orchestrator tests for the review pipeline (CL6-003).
 *
 * These run against a throwaway in-memory database rather than the seeded demo
 * data, so they assert the pipeline's own contract: one run per input hash,
 * pending findings superseded on re-run, and a reviewer-confirmed finding never
 * silently removed. AGENTS.md makes the last rule explicit.
 */

const MUNI = "mun_test";
const PERMIT = "pmt_test";
const RULE = "DOC-ENERGY-FORM";
const NOW = "2026-12-08T10:00:00.000Z";

function addDocument(category: string, versionId: string, checksum: string): void {
  const documentId = `doc_${category}`;
  run(
    `INSERT INTO documents (id, municipality_id, permit_id, name, category, current_version_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [documentId, MUNI, PERMIT, `${category}.pdf`, category, versionId, NOW, NOW],
  );
  run(
    `INSERT INTO document_versions (id, document_id, version_no, storage_key, filename, mime_type, size_bytes,
       checksum_sha256, uploaded_at, processing_status, page_count)
     VALUES (?, ?, 1, ?, ?, 'application/pdf', 1024, ?, ?, 'ready', 1)`,
    [versionId, documentId, `storage/${category}.pdf`, `${category}.pdf`, checksum, NOW],
  );
}

function seedFixture(): void {
  useInMemoryDb();
  run("INSERT INTO organizations (id, name, slug, plan, status, created_at) VALUES ('org_test', 'Test Org', 'test-org', 'pilot', 'active', ?)", [
    NOW,
  ]);
  run(
    `INSERT INTO municipalities (id, org_id, name, slug, state, timezone, settings_json, created_at)
     VALUES (?, 'org_test', 'Testville', 'testville', 'WA', 'America/Los_Angeles', '{}', ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO properties (id, municipality_id, address_line1, city, state, postal_code, zoning, lot_area_sqft, created_at)
     VALUES ('prp_test', ?, '12 Test Ave', 'Testville', 'WA', '98000', 'R-1', 7200, ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO permit_types (id, municipality_id, code, name, category, required_documents_json, created_at)
     VALUES ('ptp_test', ?, 'RES-ALT', 'Residential alteration', 'residential', '[]', ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO permits (id, municipality_id, permit_number, permit_type_id, property_id, applicant_name, applicant_email,
       description, valuation_cents, status, submitted_at, created_at, updated_at)
     VALUES (?, ?, 'BLD-2026-9001', 'ptp_test', 'prp_test', 'Test Applicant', 'applicant@example.test',
       'Single-storey rear addition.', 2500000, 'SUBMITTED', ?, ?, ?)`,
    [PERMIT, MUNI, NOW, NOW, NOW],
  );

  // One approved regulation section, so the citation gate lets the rule through.
  run(
    `INSERT INTO regulations (id, municipality_id, code_ref, title, category, authority_level, effective_from, status, version, created_at)
     VALUES ('reg_test', ?, 'TMC', 'Testville Municipal Code', 'energy', 'code', '2020-01-01', 'approved', 1, ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO regulation_sections (id, regulation_id, section_no, heading, text, created_at)
     VALUES ('sec_test', 'reg_test', '16.24.010', 'Energy documentation', 'A completed energy code compliance form is required.', ?)`,
    [NOW],
  );
  run(
    `INSERT INTO compliance_rules (id, municipality_id, key, name, description, category, severity, regulation_section_id,
       logic_json, enabled, version, created_at)
     VALUES ('rule_test', ?, ?, 'Energy code documentation submitted', 'Energy form required.', 'energy', 'medium',
       'sec_test', ?, 1, 1, ?)`,
    [
      MUNI,
      RULE,
      JSON.stringify({
        requires: ["docs.has_energy_documentation"],
        all: [{ fact: "docs.has_energy_documentation", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "Energy code documentation is present.",
        failMessage: "No energy code compliance documentation was identified.",
      }),
      NOW,
    ],
  );

  addDocument("site_plan", "dver_site", "aaaaaaaa");
}

function findings(): {
  id: string;
  title: string;
  outcome: string;
  reviewer_disposition: string;
  superseded_at: string | null;
  review_run_id: string | null;
}[] {
  return all(
    "SELECT id, title, outcome, reviewer_disposition, superseded_at, review_run_id FROM findings ORDER BY created_at, title",
  );
}

describe("runPermitReview orchestration", () => {
  beforeEach(() => {
    seedFixture();
  });

  it("records one completed run and one actionable finding for the fixture", async () => {
    const outcome = await runPermitReview(PERMIT);

    expect(outcome.status).toBe("completed");
    expect(outcome.cached).toBe(false);
    expect(outcome.checksPerformed).toBe(1);
    expect(outcome.findings).toHaveLength(1);
    expect(outcome.findings[0]?.outcome).toBe("missing_information");
    // No document region supports a "document is absent" request, so the trail
    // must never be labelled verified.
    expect(outcome.findings[0]?.verificationStatus).toBe("unverified");
    expect(count("SELECT COUNT(*) AS c FROM review_runs WHERE status = 'completed'")).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM findings WHERE superseded_at IS NULL")).toBe(1);
  });

  it("stores a sealed assessment record that verifies independently", async () => {
    await runPermitReview(PERMIT);
    const rows = all<{ content_json: string; assessment_hash: string; validation_status: string }>(
      "SELECT content_json, assessment_hash, validation_status FROM assessment_records",
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.validation_status).toBe("valid");
    const content = JSON.parse(rows[0]?.content_json ?? "{}") as AssessmentContent;
    const verification = verifySealedAssessment({ content, hash: rows[0]?.assessment_hash ?? "" });
    expect(verification.valid).toBe(true);
    expect(content.permitId).toBe(PERMIT);
    expect(content.evaluation.outcome).toBe("missing_information");
    // The presence fact is supplied (false), so the request is an assessment,
    // not an abstention from a missing input.
    expect(content.facts.find((fact) => fact.key === "docs.has_energy_documentation")?.value).toBe(false);
    expect(content.dependencies.map((entry) => entry.kind).sort()).toEqual(["regulation_version", "rule_version"]);
    expect(content.dependencies.every((entry) => entry.resolved)).toBe(true);
  });

  it("returns the cached run instead of duplicating findings for identical inputs", async () => {
    const first = await runPermitReview(PERMIT);
    const second = await runPermitReview(PERMIT);

    expect(second.cached).toBe(true);
    expect(second.runId).toBe(first.runId);
    expect(second.findings.map((finding) => finding.id)).toEqual(first.findings.map((finding) => finding.id));
    expect(count("SELECT COUNT(*) AS c FROM review_runs")).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM findings")).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM assessment_records")).toBe(1);
  });

  it("supersedes pending findings when a new document changes the inputs", async () => {
    const first = await runPermitReview(PERMIT);

    // A new document version changes the input hash, so the next call re-runs
    // the pipeline rather than serving the cache.
    addDocument("energy_documentation", "dver_energy", "bbbbbbbb");
    const second = await runPermitReview(PERMIT);

    expect(second.cached).toBe(false);
    expect(second.runId).not.toBe(first.runId);
    expect(count("SELECT COUNT(*) AS c FROM review_runs")).toBe(2);

    const superseded = all<{ id: string; superseded_at: string | null }>(
      "SELECT id, superseded_at FROM findings WHERE id = ?",
      [first.findings[0]?.id ?? ""],
    );
    expect(superseded[0]?.superseded_at).not.toBeNull();
    // Historical assessments are preserved; a re-run adds a new record.
    expect(count("SELECT COUNT(*) AS c FROM assessment_records")).toBe(2);

    const active = findings().filter((finding) => finding.superseded_at === null);
    expect(active).toHaveLength(1);
    expect(active[0]?.review_run_id).toBe(second.runId);
    expect(active[0]?.outcome).toBe("satisfied");
  });

  it("preserves a reviewer-confirmed finding across a re-run", async () => {
    const first = await runPermitReview(PERMIT);
    const confirmedId = first.findings[0]?.id ?? "";
    run("UPDATE findings SET reviewer_disposition = 'confirmed', decided_at = ? WHERE id = ?", [NOW, confirmedId]);

    addDocument("energy_documentation", "dver_energy", "bbbbbbbb");
    const second = await runPermitReview(PERMIT);

    expect(second.cached).toBe(false);
    const confirmed = all<{ superseded_at: string | null; reviewer_disposition: string }>(
      "SELECT superseded_at, reviewer_disposition FROM findings WHERE id = ?",
      [confirmedId],
    );
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0]?.superseded_at).toBeNull();
    expect(confirmed[0]?.reviewer_disposition).toBe("confirmed");
  });

  it("does not emit a finding for a rule whose regulation is not approved", async () => {
    run("UPDATE regulations SET status = 'draft' WHERE id = 'reg_test'");

    const outcome = await runPermitReview(PERMIT);

    expect(outcome.findings).toHaveLength(0);
    expect(outcome.checksSkipped.some((entry) => entry.ruleKey === RULE)).toBe(true);
    expect(outcome.checksSkipped.find((entry) => entry.ruleKey === RULE)?.reason).toMatch(/not approved/i);
  });

  it("does not emit a finding when the regulation is not yet in force", async () => {
    run("UPDATE regulations SET effective_from = '2027-01-01' WHERE id = 'reg_test'");

    const outcome = await runPermitReview(PERMIT);

    expect(outcome.findings).toHaveLength(0);
    expect(outcome.checksSkipped.find((entry) => entry.ruleKey === RULE)?.reason).toMatch(/takes effect after/i);
  });

  it("skips a rule whose stored logic cannot be parsed rather than guessing", async () => {
    run("UPDATE compliance_rules SET logic_json = '{not json' WHERE id = 'rule_test'");

    const outcome = await runPermitReview(PERMIT);

    expect(outcome.findings).toHaveLength(0);
    expect(outcome.checksSkipped.find((entry) => entry.ruleKey === RULE)?.reason).toMatch(/not valid JSON/i);
  });

  it("skips a rule that parses but has no pass/fail messages", async () => {
    run("UPDATE compliance_rules SET logic_json = '{}' WHERE id = 'rule_test'");

    const outcome = await runPermitReview(PERMIT);

    expect(outcome.findings).toHaveLength(0);
    expect(outcome.checksSkipped.find((entry) => entry.ruleKey === RULE)?.reason).toMatch(/pass\/fail messages/i);
  });

  it("records at most one mismatch finding per declared field", async () => {
    // Regression: the same declared value can appear on more than one sheet, so
    // the pipeline produced one identical finding per sheet instead of one per
    // field. Only the first mismatch for a field key may survive.
    addDocument("floor_plan", "dver_floor", "cccccccc");
    run(
      `INSERT INTO application_answers (id, permit_id, field_key, value, created_at, updated_at)
       VALUES ('ans_area', ?, 'proposed_building_area_sqft', '2000', ?, ?)`,
      [PERMIT, NOW, NOW],
    );
    for (const [id, version, value] of [
      ["fld_site", "dver_site", "3000"],
      ["fld_floor", "dver_floor", "3200"],
    ] as const) {
      run(
        `INSERT INTO extracted_fields (id, municipality_id, permit_id, document_version_id, page_no, field_key, label,
           normalized_value, unit, method, evidence_excerpt, verification_status, created_at)
         VALUES (?, ?, ?, ?, 1, 'proposed_building_area_sqft', 'Proposed building area', ?, 'sqft', 'text_rule',
           'PROPOSED BUILDING AREA', 'unverified', ?)`,
        [id, MUNI, PERMIT, version, value, NOW],
      );
    }

    const outcome = await runPermitReview(PERMIT);
    const mismatches = outcome.findings.filter((finding) => finding.title === "Application value differs from the drawings");
    expect(mismatches).toHaveLength(1);
    expect(count("SELECT COUNT(*) AS c FROM findings WHERE title = 'Application value differs from the drawings'")).toBe(1);
  });

  it("abstains when two located drawings straddle a numeric threshold", async () => {
    // A measurement stated on two sheets is a range, not one value. When the
    // range crosses the rule threshold, the check must ask for the exact value
    // instead of trusting whichever sheet was read last.
    run(
      `UPDATE compliance_rules SET logic_json = ? WHERE id = 'rule_test'`,
      [
        JSON.stringify({
          requires: ["doc.front_setback_ft"],
          all: [{ fact: "doc.front_setback_ft", op: "gte", value: 5, label: "Front setback" }],
          outcomeWhenPass: "satisfied",
          outcomeWhenFail: "potential_noncompliance",
          passMessage: "The front setback meets the minimum.",
          failMessage: "The front setback is below the minimum.",
        }),
      ],
    );
    addDocument("floor_plan", "dver_floor", "cccccccc");
    for (const [id, version, value] of [
      ["fld_setback_site", "dver_site", "4"],
      ["fld_setback_floor", "dver_floor", "6"],
    ] as const) {
      run(
        `INSERT INTO extracted_fields (id, municipality_id, permit_id, document_version_id, page_no, field_key, label,
           normalized_value, unit, method, evidence_excerpt, verification_status, created_at)
         VALUES (?, ?, ?, ?, 1, 'front_setback_ft', 'Front setback', ?, 'ft', 'text_rule',
           'FRONT SETBACK', 'unverified', ?)`,
        [id, MUNI, PERMIT, version, value, NOW],
      );
    }

    const outcome = await runPermitReview(PERMIT);
    const finding = outcome.findings.find((entry) => entry.ruleKey === RULE);
    expect(outcome.findings).toHaveLength(1);
    expect(finding?.outcome).toBe("unable_to_determine");
    expect(finding?.explanation).toContain("range crosses the rule threshold");

    const record = all<{ content_json: string; assessment_hash: string }>(
      "SELECT content_json, assessment_hash FROM assessment_records WHERE finding_id = ?",
      [finding?.id ?? ""],
    );
    expect(record).toHaveLength(1);
    const content = JSON.parse(record[0]?.content_json ?? "{}") as AssessmentContent;
    const fact = content.facts.find((entry) => entry.key === "doc.front_setback_ft");
    expect(fact?.bounds).toEqual({ low: 4, high: 6 });
    expect(fact?.evidence).toHaveLength(2);
    expect(verifySealedAssessment({ content, hash: record[0]?.assessment_hash ?? "" }).valid).toBe(true);
  });

  it("keeps a noncompliance outcome when every drawing reading is below the threshold", async () => {
    run(
      `UPDATE compliance_rules SET logic_json = ? WHERE id = 'rule_test'`,
      [
        JSON.stringify({
          requires: ["doc.front_setback_ft"],
          all: [{ fact: "doc.front_setback_ft", op: "gte", value: 5, label: "Front setback" }],
          outcomeWhenPass: "satisfied",
          outcomeWhenFail: "potential_noncompliance",
          passMessage: "The front setback meets the minimum.",
          failMessage: "The front setback is below the minimum.",
        }),
      ],
    );
    addDocument("floor_plan", "dver_floor", "cccccccc");
    for (const [id, version, value] of [
      ["fld_setback_site", "dver_site", "3"],
      ["fld_setback_floor", "dver_floor", "4"],
    ] as const) {
      run(
        `INSERT INTO extracted_fields (id, municipality_id, permit_id, document_version_id, page_no, field_key, label,
           normalized_value, unit, method, evidence_excerpt, verification_status, created_at)
         VALUES (?, ?, ?, ?, 1, 'front_setback_ft', 'Front setback', ?, 'ft', 'text_rule',
           'FRONT SETBACK', 'unverified', ?)`,
        [id, MUNI, PERMIT, version, value, NOW],
      );
    }

    const outcome = await runPermitReview(PERMIT);
    const finding = outcome.findings.find((entry) => entry.ruleKey === RULE);
    expect(outcome.findings).toHaveLength(1);
    expect(finding?.outcome).toBe("potential_noncompliance");
  });

  it("does not form a range when the sheets state different units", async () => {
    // Two readings in different units are not one measurement. The pipeline
    // must not invent a bound by comparing them.
    run(
      `UPDATE compliance_rules SET logic_json = ? WHERE id = 'rule_test'`,
      [
        JSON.stringify({
          requires: ["doc.front_setback_ft"],
          all: [{ fact: "doc.front_setback_ft", op: "gte", value: 5, label: "Front setback" }],
          outcomeWhenPass: "satisfied",
          outcomeWhenFail: "potential_noncompliance",
          passMessage: "The front setback meets the minimum.",
          failMessage: "The front setback is below the minimum.",
        }),
      ],
    );
    addDocument("floor_plan", "dver_floor", "cccccccc");
    for (const [id, version, value, unit] of [
      ["fld_setback_site", "dver_site", "4", "ft"],
      ["fld_setback_floor", "dver_floor", "6", "sqft"],
    ] as const) {
      run(
        `INSERT INTO extracted_fields (id, municipality_id, permit_id, document_version_id, page_no, field_key, label,
           normalized_value, unit, method, evidence_excerpt, verification_status, created_at)
         VALUES (?, ?, ?, ?, 1, 'front_setback_ft', 'Front setback', ?, ?, 'text_rule',
           'FRONT SETBACK', 'unverified', ?)`,
        [id, MUNI, PERMIT, version, value, unit, NOW],
      );
    }

    const outcome = await runPermitReview(PERMIT);
    const finding = outcome.findings.find((entry) => entry.ruleKey === RULE);
    expect(finding).toBeDefined();
    const record = all<{ content_json: string }>(
      "SELECT content_json FROM assessment_records WHERE finding_id = ?",
      [finding?.id ?? ""],
    );
    const content = JSON.parse(record[0]?.content_json ?? "{}") as AssessmentContent;
    const fact = content.facts.find((entry) => entry.key === "doc.front_setback_ft");
    expect(fact?.bounds).toBeNull();
    expect(fact?.evidence).toEqual([]);
  });

  it("fails the run record and rethrows when the permit does not exist", async () => {
    await expect(runPermitReview("pmt_missing")).rejects.toThrow(/Permit not found/i);
  });
});
