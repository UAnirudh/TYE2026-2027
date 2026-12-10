import { beforeEach, describe, expect, it, vi } from "vitest";

// `review-workflow` and `api` are server-only in the Next.js build. The marker
// package throws by design outside a server component, so the test replaces it.
// Everything else is real: the review pipeline, the sealed record, and the
// in-memory SQLite schema.
vi.mock("server-only", () => ({}));

import { count, run, useInMemoryDb } from "@civiclayer/database";
import { runPermitReview } from "@civiclayer/document-intelligence";
import { disposeFinding } from "./review-workflow";
import type { SessionContext } from "./auth";

const MUNI = "mun_dispose";
const PERMIT = "pmt_dispose";
const NOW = "2026-12-10T10:00:00.000Z";

function reviewerSession(): SessionContext {
  return {
    sessionId: "ses_dispose",
    user: { id: "user_reviewer", email: "reviewer@example.test", name: "Test Reviewer", isPlatformOperator: false },
    role: "plan_reviewer",
    orgId: "org_dispose",
    orgName: "Test Org",
    orgSlug: "test-org-dispose",
    municipalityId: MUNI,
    municipalityName: "Testville",
    municipalitySlug: "testville-dispose",
    municipalityState: "WA",
    municipalityIsDemo: true,
    departmentId: null,
    title: null,
    expiresAt: "2027-01-01T00:00:00.000Z",
  };
}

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

/**
 * A permit with one approved rule that fails, so the pipeline seals exactly one
 * assessment record. This mirrors the fixture in the pipeline's own suite.
 */
function seedFixture(): void {
  run("INSERT INTO organizations (id, name, slug, plan, status, created_at) VALUES ('org_dispose', 'Test Org', 'test-org-dispose', 'pilot', 'active', ?)", [
    NOW,
  ]);
  run(
    `INSERT INTO municipalities (id, org_id, name, slug, state, timezone, settings_json, created_at)
     VALUES (?, 'org_dispose', 'Testville', 'testville-dispose', 'WA', 'America/Los_Angeles', '{}', ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO properties (id, municipality_id, address_line1, city, state, postal_code, zoning, lot_area_sqft, created_at)
     VALUES ('prp_dispose', ?, '12 Test Ave', 'Testville', 'WA', '98000', 'R-1', 7200, ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO permit_types (id, municipality_id, code, name, category, required_documents_json, created_at)
     VALUES ('ptp_dispose', ?, 'RES-ALT', 'Residential alteration', 'residential', '[]', ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO permits (id, municipality_id, permit_number, permit_type_id, property_id, applicant_name, applicant_email,
       description, valuation_cents, status, submitted_at, created_at, updated_at)
     VALUES (?, ?, 'BLD-2026-9101', 'ptp_dispose', 'prp_dispose', 'Test Applicant', 'applicant@example.test',
       'Single-storey rear addition.', 2500000, 'SUBMITTED', ?, ?, ?)`,
    [PERMIT, MUNI, NOW, NOW, NOW],
  );
  run(
    `INSERT INTO regulations (id, municipality_id, code_ref, title, category, authority_level, effective_from, status, version, created_at)
     VALUES ('reg_dispose', ?, 'TMC', 'Testville Municipal Code', 'energy', 'code', '2020-01-01', 'approved', 1, ?)`,
    [MUNI, NOW],
  );
  run(
    `INSERT INTO regulation_sections (id, regulation_id, section_no, heading, text, created_at)
     VALUES ('sec_dispose', 'reg_dispose', '16.24.010', 'Energy documentation', 'A completed energy code compliance form is required.', ?)`,
    [NOW],
  );
  run(
    `INSERT INTO compliance_rules (id, municipality_id, key, name, description, category, severity, regulation_section_id,
       logic_json, enabled, version, created_at)
     VALUES ('rule_dispose', ?, 'DOC-ENERGY-FORM', 'Energy code documentation submitted', 'Energy form required.',
       'energy', 'medium', 'sec_dispose', ?, 1, 1, ?)`,
    [
      MUNI,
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
  addDocument("site_plan", "dver_site_dispose", "aaaaaaaa");
}

/** Break the stored hash so the read model must report the record as failed. */
function tamperSealedRecord(): void {
  run("UPDATE assessment_records SET assessment_hash = 'tampered0000'");
}

async function findingId(): Promise<string> {
  const outcome = await runPermitReview(PERMIT);
  const id = outcome.findings[0]?.id;
  if (!id) throw new Error("The fixture did not produce a finding. The test cannot continue.");
  return id;
}

describe("disposeFinding assessment guard", () => {
  beforeEach(() => {
    useInMemoryDb();
    seedFixture();
  });

  it("confirms a finding whose sealed assessment verifies", async () => {
    const id = await findingId();

    const result = await disposeFinding({
      session: reviewerSession(),
      findingId: id,
      disposition: "confirmed",
      reasoning: "The energy form is genuinely absent from the submitted set.",
    });

    expect(result.disposition).toBe("confirmed");
    expect(count("SELECT COUNT(*) AS c FROM findings WHERE id = ? AND reviewer_disposition = 'confirmed'", [id])).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM reviewer_decisions WHERE finding_id = ? AND disposition = 'confirmed'", [id])).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM audit_events WHERE action = 'finding.confirmed'")).toBe(1);
  });

  it("rejects confirming a finding whose sealed assessment failed verification", async () => {
    const id = await findingId();
    tamperSealedRecord();

    await expect(
      disposeFinding({
        session: reviewerSession(),
        findingId: id,
        disposition: "confirmed",
        reasoning: "Confirming even though the record is broken.",
      }),
    ).rejects.toMatchObject({ status: 409, code: "assessment_failed" });

    expect(count("SELECT COUNT(*) AS c FROM findings WHERE id = ? AND reviewer_disposition = 'pending'", [id])).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM reviewer_decisions WHERE finding_id = ?", [id])).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM audit_events WHERE action = 'finding.confirmed'")).toBe(0);
  });

  it("rejects modifying a finding whose sealed assessment failed verification", async () => {
    const id = await findingId();
    tamperSealedRecord();

    await expect(
      disposeFinding({
        session: reviewerSession(),
        findingId: id,
        disposition: "modified",
        reasoning: "Rewording the finding despite the broken record.",
      }),
    ).rejects.toMatchObject({ status: 409, code: "assessment_failed" });

    expect(count("SELECT COUNT(*) AS c FROM findings WHERE id = ? AND reviewer_disposition = 'pending'", [id])).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM reviewer_decisions WHERE finding_id = ?", [id])).toBe(0);
    expect(count("SELECT COUNT(*) AS c FROM audit_events WHERE action = 'finding.modified'")).toBe(0);
  });

  it("still allows dismissing a finding whose sealed assessment failed verification", async () => {
    const id = await findingId();
    tamperSealedRecord();

    const result = await disposeFinding({
      session: reviewerSession(),
      findingId: id,
      disposition: "dismissed",
      reasoning: "The record is broken and the finding cannot be relied on, so it is dismissed.",
    });

    expect(result.disposition).toBe("dismissed");
    expect(count("SELECT COUNT(*) AS c FROM findings WHERE id = ? AND reviewer_disposition = 'dismissed'", [id])).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM reviewer_decisions WHERE finding_id = ? AND disposition = 'dismissed'", [id])).toBe(1);
    expect(count("SELECT COUNT(*) AS c FROM audit_events WHERE action = 'finding.dismissed'")).toBe(1);
  });
});
