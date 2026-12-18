import { statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, test, type Page } from "@playwright/test";
import { PdfBuilder } from "../../apps/web/lib/seed/pdf";
import {
  BRIGHTWATER_APPLICANT,
  BRIGHTWATER_DOCUMENT_ID,
  BRIGHTWATER_ID,
  BRIGHTWATER_PERMIT_ID,
  BRIGHTWATER_PERMIT_NUMBER,
  BRIGHTWATER_STAFF,
  apiLogin,
  signIn,
  testBaseUrl,
} from "./support";

const SETBACK_FINDING = "North side setback below the required minimum";

/** Activate the existing fictional Brightwater section as a rule in the isolated e2e database. */
function seedSetbackRule(): void {
  // Match scripts/e2e-server.mjs, which creates and seeds this isolated database.
  const databasePath = "data/e2e/civiclayer-e2e.db";
  expect(statSync(databasePath).isFile()).toBe(true);
  const db = new DatabaseSync(databasePath);
  try {
    const result = db.prepare(
      `INSERT INTO compliance_rules (id, municipality_id, key, name, description, category, severity,
         regulation_section_id, logic_json, enabled, version, created_at)
       SELECT ?, r.municipality_id, ?, ?, ?, 'zoning', 'medium', s.id, ?, 1, 1, ?
       FROM regulation_sections s
       JOIN regulations r ON r.id = s.regulation_id
       JOIN municipalities m ON m.id = r.municipality_id
       WHERE r.municipality_id = ? AND m.is_demo = 1 AND r.code_ref = ? AND s.section_no = ?
       ON CONFLICT(id) DO UPDATE SET enabled = excluded.enabled
       WHERE compliance_rules.municipality_id = excluded.municipality_id`,
    ).run(
      "rule_e2e_brightwater_setback",
      "E2E-BRIGHTWATER-SETBACK",
      SETBACK_FINDING,
      "Check the north side setback shown on the fictional plan.",
      JSON.stringify({
        requires: ["doc.side_setback_north_ft"],
        all: [{ fact: "doc.side_setback_north_ft", op: "gte", value: 5 }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "The north side setback meets the fictional minimum.",
        failMessage: "The north side setback is below the fictional five-foot minimum.",
      }),
      new Date().toISOString(),
      BRIGHTWATER_ID,
      "BW-DEMO-14.20",
      "14.20.3",
    );
    expect(result.changes).toBe(1);
  } finally {
    db.close();
  }
}

function syntheticSitePlan(setbackFeet: number): Buffer {
  const pdf = new PdfBuilder();
  pdf.text("FICTIONAL SITE PLAN - SHEET A1.0", 40, 45, { bold: true });
  pdf.text("PROJECT: 514 Alder Loop, Brightwater, WA 98531", 40, 75);
  pdf.text(`NORTH SIDE SETBACK: ${setbackFeet}'-0"`, 40, 105);
  return pdf.toBuffer("Brightwater synthetic site plan");
}

/** Apply a lifecycle action from the staff Actions menu and wait for its status. */
async function applyTransition(page: Page, label: RegExp, status: string): Promise<void> {
  await page.getByRole("button", { name: /Actions/ }).click();
  await page.getByRole("menuitem", { name: label }).click();
  await expect(page.getByText(status, { exact: true }).first()).toBeVisible();
}

/** Every legal decision records a reason and is confirmed in its dialog. */
async function approveWithReason(page: Page, reason: string): Promise<void> {
  await page.getByRole("button", { name: /Actions/ }).click();
  await page.getByRole("menuitem", { name: /Approve permit/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Reason (required)").fill(reason);
  await page.getByRole("button", { name: /Confirm approve permit/ }).click();
  await expect(page.getByText("Approved", { exact: true }).first()).toBeVisible();
}

async function issuePermit(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Actions/ }).click();
  await page.getByRole("menuitem", { name: /Issue permit/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: /Confirm issue permit/ }).click();
  await expect(page.getByText("Issued", { exact: true }).first()).toBeVisible();
}

async function submitBrightwaterDraft(applicant: Page, address: string, sitePlan: Buffer): Promise<string> {
  await applicant.goto("/portal/apply");
  await applicant.getByLabel("Street address").fill(address);
  await applicant.getByLabel("City").fill("Brightwater");
  await applicant.getByLabel("Postal code").fill("98531");
  await applicant.getByRole("button", { name: "Continue" }).click();

  await applicant.getByRole("radio", { name: /Residential site review/ }).check();
  await applicant.getByRole("button", { name: "Continue" }).click();

  await applicant
    .getByLabel("Project description")
    .fill("New single-storey residence with an attached garage and a revised driveway approach.");
  await applicant.getByRole("button", { name: "Continue" }).click();

  await applicant.getByLabel("Your relationship to the property").selectOption("owner");
  const draftResponse = applicant.waitForResponse(
    (response) => response.url().endsWith("/api/v1/permits") && response.request().method() === "POST",
  );
  await applicant.getByRole("button", { name: "Save and continue" }).click();
  const draft = (await (await draftResponse).json()) as { permitId?: string };
  expect(draft.permitId).toMatch(/^permit_/);

  await expect(applicant.getByRole("heading", { name: "Upload your documents" })).toBeVisible();
  await applicant.getByLabel("Upload Site plan").setInputFiles({
    name: "brightwater-site-plan.pdf",
    mimeType: "application/pdf",
    buffer: sitePlan,
  });
  await expect(applicant.getByText("Uploaded")).toBeVisible();
  await applicant.getByRole("button", { name: "Continue" }).click();

  await expect(applicant.getByText("Checks not run", { exact: true })).toBeVisible({ timeout: 30_000 });
  // The readiness panel comes from the same deterministic completeness
  // report. This checklist is complete: one site plan and no configured form
  // fields, so it must say ready without claiming approval.
  await expect(applicant.getByRole("heading", { name: "Submission readiness" })).toBeVisible();
  await expect(applicant.getByText("Ready to submit", { exact: true })).toBeVisible();
  await expect(applicant.getByText(/not an approval/)).toBeVisible();
  await applicant.getByRole("button", { name: "Continue" }).click();

  await applicant.getByRole("checkbox").check();
  await applicant.getByLabel("Type your full name as a signature").fill("Noah Patel");
  await applicant.getByRole("button", { name: "Submit application" }).click();
  await applicant.waitForURL(/\/portal\/applications\/[^/?]+\?submitted=1/, { timeout: 30_000 });
  const newPermitId = new URL(applicant.url()).pathname.split("/")[3];
  expect(newPermitId).toBe(draft.permitId);
  return newPermitId;
}

test("applicant completes a draft-to-issuance application and a correction-to-issuance lifecycle", async ({ browser }) => {
  const staffContext = await browser.newContext({ baseURL: testBaseUrl(), viewport: { width: 1440, height: 1000 } });
  const applicantContext = await browser.newContext({ baseURL: testBaseUrl(), viewport: { width: 1280, height: 900 } });
  const staff = await staffContext.newPage();
  const applicant = await applicantContext.newPage();
  const api = await apiLogin(BRIGHTWATER_APPLICANT);

  try {
    // Reuse the seeded fictional site plan as the applicant's uploaded plan.
    const sitePlanResponse = await api.get(`/api/v1/documents/${BRIGHTWATER_DOCUMENT_ID}/file`);
    expect(sitePlanResponse.status()).toBe(200);
    const sitePlan = await sitePlanResponse.body();

    await signIn(applicant, BRIGHTWATER_APPLICANT);

    const newPermitId = await submitBrightwaterDraft(applicant, "512 Alder Loop", sitePlan);

    // Staff intake accepts the submitted application through its human gates.
    await signIn(staff, BRIGHTWATER_STAFF);
    await staff.goto(`/staff/permits/${newPermitId}`);
    await expect(staff.getByRole("heading", { name: /BLD-\d{4}-\d{4}/ })).toBeVisible();

    await applyTransition(staff, /Begin intake review/, "Intake review");
    await applyTransition(staff, /Accept application/, "Accepted");
    await applyTransition(staff, /Begin department review/, "Department review");
    await applyTransition(staff, /Advance to final review/, "Final review");
    await approveWithReason(
      staff,
      "Intake complete and the uploaded plan satisfies the synthetic checklist. Approved by the authorized municipal administrator.",
    );
    await issuePermit(staff);

    await applicant.goto(`/portal/applications/${newPermitId}`);
    await expect(applicant.getByText("Issued", { exact: true }).first()).toBeVisible();

    // The new application is part of the tenant's own export.
    const staffApi = await apiLogin(BRIGHTWATER_STAFF);
    try {
      const csvResponse = await staffApi.get("/api/v1/permits/export.csv");
      expect(csvResponse.status()).toBe(200);
      const csvText = await csvResponse.text();
      expect(csvText).toContain("512 Alder Loop");
      expect(csvText).toContain(BRIGHTWATER_PERMIT_NUMBER);
    } finally {
      await staffApi.dispose();
    }

    // The seeded correction candidate still runs from notice to issuance.
    await staff.goto(`/staff/permits/${BRIGHTWATER_PERMIT_ID}?tab=findings`);
    await expect(staff.getByRole("heading", { name: new RegExp(BRIGHTWATER_PERMIT_NUMBER) })).toBeVisible();
    await expect(staff.getByText("Side setback dimension is below the minimum").first()).toBeVisible();

    // A staff reviewer, not AI, sends the cited correction to the applicant.
    await staff.getByRole("button", { name: /Send correction notice/ }).click();
    await expect(staff.getByText("Corrections required", { exact: true }).first()).toBeVisible();

    // The applicant sees the notice, responds, and resubmits.
    await applicant.goto(`/portal/applications/${BRIGHTWATER_PERMIT_ID}/corrections`);
    await expect(applicant.getByText(/COR-\d{4}-\d{3}/).first()).toBeVisible();
    await applicant
      .getByLabel("What did you change?")
      .fill("Updated sheet A1.0 so the north side setback dimension reads five feet.");
    await applicant.getByRole("button", { name: /Send response/ }).click();
    await expect(applicant.getByText(/Response received/).first()).toBeVisible();
    await expect(applicant.getByText(/awaiting staff review/i).first()).toBeVisible();

    // Staff accepts the response item, then advances through the human gates.
    await staff.goto(`/staff/permits/${BRIGHTWATER_PERMIT_ID}?tab=corrections`);
    await expect(staff.getByRole("button", { name: "Resolve item" })).toBeVisible();
    await staff.getByRole("button", { name: "Resolve item" }).click();
    await staff
      .getByLabel("What did you verify?")
      .fill("Checked revised sheet A1.0; the north side setback now measures five feet against the cited synthetic standard.");
    await staff.getByRole("button", { name: "Accept response" }).click();
    await expect(staff.getByText(/1 of 1 resolved/i).first()).toBeVisible();

    await applyTransition(staff, /Begin department review/, "Department review");
    await applyTransition(staff, /Advance to final review/, "Final review");
    await approveWithReason(
      staff,
      "Verified the revised site plan against the cited synthetic standard. Approved by the authorized municipal administrator.",
    );

    // Approval and issuance are separate human decisions.
    await issuePermit(staff);

    // The decision is persisted and visible to the applicant.
    await applicant.goto(`/portal/applications/${BRIGHTWATER_PERMIT_ID}`);
    await expect(applicant.getByText("Issued", { exact: true }).first()).toBeVisible();
    await expect(applicant.getByText(/Your permit is active/i).first()).toBeVisible();

    // Issuance enables the applicant's own inspection request.
    await applicant.goto(`/portal/applications/${BRIGHTWATER_PERMIT_ID}/inspections`);
    await expect(applicant.getByText("Request an inspection", { exact: true })).toBeVisible();
    await applicant.getByRole("button", { name: /Request inspection/ }).click();
    await expect(applicant.getByText(/Inspection requested\. Staff will confirm/)).toBeVisible();
  } finally {
    await Promise.allSettled([api.dispose(), staffContext.close(), applicantContext.close()]);
  }
});

test("one permit goes from draft through correction, final inspection, and closure", async ({ browser }) => {
  const staffContext = await browser.newContext({ baseURL: testBaseUrl(), viewport: { width: 1440, height: 1000 } });
  const applicantContext = await browser.newContext({ baseURL: testBaseUrl(), viewport: { width: 1280, height: 900 } });
  const staff = await staffContext.newPage();
  const applicant = await applicantContext.newPage();

  try {
    seedSetbackRule();
    await signIn(applicant, BRIGHTWATER_APPLICANT);
    const permitId = await submitBrightwaterDraft(applicant, "514 Alder Loop", syntheticSitePlan(4));
    const portalPermit = `/portal/applications/${permitId}`;
    const staffPermit = `/staff/permits/${permitId}`;

    await signIn(staff, BRIGHTWATER_STAFF);
    await staff.goto(staffPermit);
    await applyTransition(staff, /Begin intake review/, "Intake review");
    await applyTransition(staff, /Accept application/, "Accepted");
    await applyTransition(staff, /Begin department review/, "Department review");

    await staff.goto(`${staffPermit}/review`);
    await staff.getByRole("button", { name: "Run AI review" }).click();
    await expect(staff.getByText(SETBACK_FINDING, { exact: true }).first()).toBeVisible();
    await staff.goto(`${staffPermit}?tab=findings`);
    await staff.getByRole("link", { name: new RegExp(SETBACK_FINDING) }).click();
    await staff.getByRole("button", { name: "Decide", exact: true }).click();
    await staff.getByLabel("Reasoning").fill("The fictional plan shows a four-foot north side setback.");
    await staff.getByRole("button", { name: "Save decision" }).click();
    await expect(staff.getByRole("dialog")).toBeHidden();
    await staff.goto(`${staffPermit}?tab=findings`);
    await staff.getByRole("button", { name: "Send correction notice" }).click();
    await expect(staff.getByText("Corrections required", { exact: true }).first()).toBeVisible();

    await applicant.goto(`${portalPermit}/corrections`);
    await expect(applicant.getByText(/BW-DEMO-14\.20 14\.20\.3/)).toBeVisible();
    await applicant.getByLabel("What did you change?").fill("Revised sheet A1.0 to show a five-foot north side setback.");
    await applicant.getByLabel("Attach revised documents").setInputFiles({
      name: "brightwater-site-plan-revised.pdf",
      mimeType: "application/pdf",
      buffer: syntheticSitePlan(5),
    });
    await applicant.getByRole("button", { name: "Send response" }).click();
    await expect(applicant.getByText(/Response received.*awaiting staff review/)).toBeVisible();

    await staff.goto(`${staffPermit}?tab=corrections`);
    await staff.getByRole("button", { name: "Resolve item" }).click();
    await staff.getByLabel("What did you verify?").fill("The attached revised sheet shows a five-foot setback.");
    await staff.getByRole("button", { name: "Accept response" }).click();
    await expect(staff.getByText(/1 of 1 resolved/i)).toBeVisible();
    await applyTransition(staff, /Begin department review/, "Department review");
    await applyTransition(staff, /Advance to final review/, "Final review");
    await approveWithReason(staff, "Verified the revised plan against the fictional setback requirement.");
    await issuePermit(staff);

    await applicant.goto(`${portalPermit}/inspections`);
    await applicant.getByLabel("Inspection type").selectOption("final");
    await applicant.getByRole("button", { name: "Request inspection" }).click();
    await expect(applicant.getByText(/Inspection requested\. Staff will confirm/)).toBeVisible();

    await staff.goto(`${staffPermit}?tab=inspections`);
    await applyTransition(staff, /Open inspections/, "Inspection pending");
    await applyTransition(staff, /Start inspections/, "Inspections in progress");
    await expect(staff.getByText("final inspection", { exact: true })).toBeVisible();
    await staff.getByRole("link", { name: "Open", exact: true }).click();
    await expect(staff.getByRole("heading", { name: /Final inspection/ })).toBeVisible();
    await expect(staff.locator(`a[href="${staffPermit}"]`)).toBeVisible();
    await staff.getByLabel("Official result").selectOption("passed");
    await staff.getByLabel("What did you observe?").fill("The completed work matches the revised synthetic plan.");
    await staff.getByLabel("Work matches the approved drawings").check();
    await staff.getByRole("button", { name: "Record result" }).click();
    await expect(staff.getByText("Result recorded and the applicant notified.")).toBeVisible();
    await expect(staff.getByText("Inspections in progress", { exact: true })).toBeVisible();

    await staff.goto(staffPermit);
    await staff.getByRole("button", { name: /Actions/ }).click();
    await staff.getByRole("menuitem", { name: /Complete permit/ }).click();
    await staff.getByLabel("Reason (required)").fill("Final inspection passed. Closing the fictional permit.");
    await staff.getByRole("button", { name: /Confirm complete permit/ }).click();
    await expect(staff.getByText("Completed", { exact: true }).first()).toBeVisible();

    await applicant.goto(portalPermit);
    await expect(applicant.getByText("This permit is closed out.", { exact: false })).toBeVisible();
    await applicant.goto(`${portalPermit}/inspections`);
    await expect(applicant.getByText("Result: passed", { exact: true })).toBeVisible();
  } finally {
    await Promise.allSettled([staffContext.close(), applicantContext.close()]);
  }
});
