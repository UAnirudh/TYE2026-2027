import { expect, test, type Page } from "@playwright/test";
import {
  BRIGHTWATER_APPLICANT,
  BRIGHTWATER_DOCUMENT_ID,
  BRIGHTWATER_PERMIT_ID,
  BRIGHTWATER_PERMIT_NUMBER,
  BRIGHTWATER_STAFF,
  apiLogin,
  signIn,
  testBaseUrl,
} from "./support";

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

test("applicant completes a draft-to-issuance application and a correction-to-issuance lifecycle", async ({ browser }) => {
  const staffContext = await browser.newContext({ baseURL: testBaseUrl(), viewport: { width: 1440, height: 1000 } });
  const applicantContext = await browser.newContext({ baseURL: testBaseUrl(), viewport: { width: 1280, height: 900 } });
  const staff = await staffContext.newPage();
  const applicant = await applicantContext.newPage();
  const api = await apiLogin(BRIGHTWATER_APPLICANT);
  let newPermitId = "";

  try {
    // Reuse the seeded fictional site plan as the applicant's uploaded plan.
    const sitePlanResponse = await api.get(`/api/v1/documents/${BRIGHTWATER_DOCUMENT_ID}/file`);
    expect(sitePlanResponse.status()).toBe(200);
    const sitePlan = await sitePlanResponse.body();

    await signIn(applicant, BRIGHTWATER_APPLICANT);

    // 1. The applicant creates a draft through the actual wizard UI.
    await applicant.goto("/portal/apply");
    await applicant.getByLabel("Street address").fill("512 Alder Loop");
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
    await applicant.getByRole("button", { name: "Save and continue" }).click();

    // 2. Upload a real PDF, run the advisory pre-check, and submit.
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
    newPermitId = new URL(applicant.url()).pathname.split("/")[3];
    expect(newPermitId).toMatch(/^permit_/);

    // 3. Staff intake accepts the submitted application through its human gates.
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

    // 4. The seeded correction candidate still runs from notice to issuance.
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
