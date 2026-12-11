import { beforeEach, describe, expect, it, vi } from "vitest";
import { run, useInMemoryDb } from "@civiclayer/database";

vi.mock("server-only", () => ({}));

import { loadReviewPlan } from "./review-plan";

/**
 * The plan loader reads stored rows, so a unit test of the pure planner is not
 * enough. These tests prove two properties the panel relies on:
 *
 *  1. a permit from another municipality returns no plan at all;
 *  2. an enabled rule with broken JSON, or no pass/fail text, is reported as
 *     unsupported and never appears as a ready check.
 */

const MUNI = "mun_plan_a";
const OTHER_MUNI = "mun_plan_b";
const PERMIT = "pmt_plan_a";
const OTHER_PERMIT = "pmt_plan_b";
const NOW = "2026-12-08T10:00:00.000Z";

function addTenant(municipalityId: string, label: string, permitId: string, permitNumber: string): void {
  run(
    `INSERT INTO municipalities (id, org_id, name, slug, state, timezone, settings_json, created_at)
     VALUES (?, 'org_plan', ?, ?, 'WA', 'America/Los_Angeles', '{}', ?)`,
    [municipalityId, label, municipalityId, NOW],
  );
  run(
    `INSERT INTO properties (id, municipality_id, address_line1, city, state, postal_code, zoning, lot_area_sqft, created_at)
     VALUES (?, ?, ?, ?, 'WA', '98000', 'R-1', 7200, ?)`,
    [`prp_${municipalityId}`, municipalityId, `${label} Way`, label, NOW],
  );
  run(
    `INSERT INTO permit_types (id, municipality_id, code, name, category, required_documents_json, created_at)
     VALUES (?, ?, 'RES-ALT', 'Residential alteration', 'residential', '["site_plan"]', ?)`,
    [`ptp_${municipalityId}`, municipalityId, NOW],
  );
  run(
    `INSERT INTO permits (id, municipality_id, permit_number, permit_type_id, property_id, applicant_name, applicant_email,
       description, valuation_cents, status, submitted_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'Test Applicant', 'applicant@example.test', 'Rear addition.', 2500000, 'SUBMITTED', ?, ?, ?)`,
    [
      permitId,
      municipalityId,
      permitNumber,
      `ptp_${municipalityId}`,
      `prp_${municipalityId}`,
      NOW,
      NOW,
      NOW,
    ],
  );
}

function addReadySitePlan(municipalityId: string): void {
  run(
    `INSERT INTO documents (id, municipality_id, permit_id, name, category, current_version_id, created_at, updated_at)
     VALUES (?, ?, ?, 'Site plan', 'site_plan', ?, ?, ?)`,
    [`doc_plan_${municipalityId}`, municipalityId, PERMIT, `ver_plan_${municipalityId}`, NOW, NOW],
  );
  run(
    `INSERT INTO document_versions (id, document_id, version_no, storage_key, filename, mime_type, size_bytes,
       checksum_sha256, uploaded_at, processing_status, page_count)
     VALUES (?, ?, 1, ?, 'site-plan.pdf', 'application/pdf', 1024, 'aaaaaaaa', ?, 'ready', 1)`,
    [`ver_plan_${municipalityId}`, `doc_plan_${municipalityId}`, "storage/site-plan.pdf", NOW],
  );
  run(
    `INSERT INTO document_pages (id, document_version_id, page_no, width, height, rotation, text, has_text_layer)
     VALUES (?, ?, 1, 612, 792, 0, 'SITE PLAN SHEET A1.1', 1)`,
    [`pg_plan_${municipalityId}`, `ver_plan_${municipalityId}`],
  );
}

function addRule(
  id: string,
  key: string,
  logicJson: string,
  sectionId: string | null,
): void {
  run(
    `INSERT INTO compliance_rules (id, municipality_id, key, name, description, category, severity, regulation_section_id,
       logic_json, enabled, version, created_at)
     VALUES (?, ?, ?, ?, 'Test rule.', 'documentation', 'high', ?, ?, 1, 1, ?)`,
    [id, MUNI, key, key, sectionId, logicJson, NOW],
  );
}

function seedFixture(): void {
  run(
    "INSERT INTO organizations (id, name, slug, plan, status, created_at) VALUES ('org_plan', 'Plan Org', 'plan-org', 'pilot', 'active', ?)",
    [NOW],
  );
  addTenant(MUNI, "Testville", PERMIT, "BLD-2026-9101");
  addTenant(OTHER_MUNI, "Otherville", OTHER_PERMIT, "BLD-2026-9102");
  addReadySitePlan(MUNI);

  run(
    `INSERT INTO regulations (id, municipality_id, code_ref, title, category, authority_level, effective_from, status, version, created_at)
     VALUES ('reg_plan', ?, 'TMC', 'Testville Municipal Code', 'administrative', 'code', '2020-01-01', 'approved', 1, ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO regulation_sections (id, regulation_id, section_no, heading, text, created_at)
     VALUES ('sec_plan', 'reg_plan', '16.20.020', 'Site plan', 'A site plan is required.', ?)`,
    [NOW],
  );

  addRule(
    "rule_plan_valid",
    "PLAN-VALID",
    JSON.stringify({
      requires: ["docs.has_site_plan"],
      all: [{ fact: "docs.has_site_plan", op: "eq", value: true }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "missing_information",
      passMessage: "A site plan is present.",
      failMessage: "No site plan was identified.",
    }),
    "sec_plan",
  );
  addRule("rule_plan_bad_json", "PLAN-BAD-JSON", "{not json", null);
  addRule("rule_plan_bad_messages", "PLAN-BAD-MESSAGES", "{}", null);
}

describe("loadReviewPlan", () => {
  beforeEach(() => {
    useInMemoryDb();
    seedFixture();
  });

  it("returns null for a permit in another municipality", () => {
    expect(loadReviewPlan(PERMIT, MUNI)).not.toBeNull();
    expect(loadReviewPlan(OTHER_PERMIT, MUNI)).toBeNull();
    expect(loadReviewPlan(OTHER_PERMIT, OTHER_MUNI)).not.toBeNull();
  });

  it("reports malformed enabled rules as unsupported and never as ready checks", () => {
    const plan = loadReviewPlan(PERMIT, MUNI);
    if (!plan) throw new Error("expected a plan for the owning tenant");

    expect(plan.checks.map((check) => check.ruleKey)).toEqual(["PLAN-VALID"]);
    expect(plan.checks[0]?.status).toBe("ready");
    expect(plan.readyChecks).toBe(1);
    expect(plan.blockedChecks).toBe(0);

    const configuration = plan.unsupported.find((entry) => entry.area === "Rule configuration");
    expect(configuration).toBeDefined();
    expect(configuration?.reason).toMatch(/2 enabled rules/);
    expect(configuration?.reason).toMatch(/skip them/);
  });
});
