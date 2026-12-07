import { expect, test, type Page } from "@playwright/test";
import {
  BRIGHTWATER_APPLICANT,
  BRIGHTWATER_DOCUMENT_ID,
  CEDARBROOK_MANAGER,
  CEDARBROOK_REVIEWER,
  apiLogin,
  useSession,
} from "./support";

interface ErrorBody {
  error?: { code?: string; message?: string };
}

async function loadSitePlan(): Promise<Buffer> {
  const api = await apiLogin(BRIGHTWATER_APPLICANT);
  try {
    const response = await api.get(`/api/v1/documents/${BRIGHTWATER_DOCUMENT_ID}/file`);
    expect(response.status()).toBe(200);
    return await response.body();
  } finally {
    await api.dispose();
  }
}

/** Walk the Brightwater wizard to the upload step and return the new draft id. */
async function startBrightwaterDraft(page: Page, address: string): Promise<string> {
  await page.goto("/portal/apply");
  await page.getByLabel("Street address").fill(address);
  await page.getByLabel("City").fill("Brightwater");
  await page.getByLabel("Postal code").fill("98531");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("radio", { name: /Residential site review/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();

  await page
    .getByLabel("Project description")
    .fill("New single-storey residence with an attached garage and a revised driveway approach.");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Your relationship to the property").selectOption("owner");
  const draftResponse = page.waitForResponse(
    (response) => response.url().endsWith("/api/v1/permits") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save and continue" }).click();
  const payload = (await (await draftResponse).json()) as { permitId?: string };
  await expect(page.getByRole("heading", { name: "Upload your documents" })).toBeVisible();
  if (!payload.permitId) throw new Error("The wizard did not return a draft permit id.");
  return payload.permitId;
}

/** Send a transition from the signed-in browser session, bypassing the UI. */
async function transitionFromBrowser(
  page: Page,
  permitId: string,
  trigger: string,
  reason?: string,
): Promise<{ status: number; body: ErrorBody }> {
  return page.evaluate(
    async ({ id, name, why }) => {
      const response = await fetch(`/api/v1/permits/${id}/transition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ trigger: name, reason: why }),
      });
      return { status: response.status, body: (await response.json()) as ErrorBody };
    },
    { id: permitId, name: trigger, why: reason },
  );
}

async function permitStatus(page: Page, permitId: string): Promise<string> {
  return page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/permits/${id}`);
    const body = (await response.json()) as { permit: { status: string } };
    return body.permit.status;
  }, permitId);
}

test("an invalid upload is rejected and the draft cannot continue", async ({ page }) => {
  await useSession(page, BRIGHTWATER_APPLICANT);
  const permitId = await startBrightwaterDraft(page, "516 Alder Loop");

  await page.getByLabel("Upload Site plan").setInputFiles({
    name: "not-a-plan.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("This is not a PDF and has no %PDF signature."),
  });
  await expect(
    page.getByRole("alert").filter({ hasText: "The file contents do not match a supported PDF or image format." }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Upload the site plan before continuing." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Upload your documents" })).toBeVisible();

  const documents = await page.evaluate(async (id) => {
    const response = await fetch(`/api/v1/permits/${id}/documents`);
    return (await response.json()) as { documents: { id: string }[] };
  }, permitId);
  expect(documents.documents).toHaveLength(0);
});

test("an unsigned declaration blocks submission in the UI and on the server", async ({ page }) => {
  const sitePlan = await loadSitePlan();
  await useSession(page, BRIGHTWATER_APPLICANT);
  const permitId = await startBrightwaterDraft(page, "518 Alder Loop");

  await page.getByLabel("Upload Site plan").setInputFiles({
    name: "brightwater-site-plan.pdf",
    mimeType: "application/pdf",
    buffer: sitePlan,
  });
  await expect(page.getByText("Uploaded")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Checks not run", { exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Review and submit" })).toBeVisible();

  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Acknowledge the declaration to submit." })).toBeVisible();
  await expect(page).toHaveURL(/\/portal\/apply$/);

  // The same browser session cannot bypass the declaration by calling the API.
  const missing = await transitionFromBrowser(page, permitId, "applicant.submit");
  expect(missing.status).toBe(422);
  expect(missing.body.error?.code).toBe("declaration_required");
  expect(await permitStatus(page, permitId)).toBe("DRAFT");
});

test("a plan reviewer cannot approve a permit through the UI or the API", async ({ page }) => {
  await useSession(page, CEDARBROOK_REVIEWER);
  await page.goto("/staff/permits/permit_072");
  await expect(page.getByRole("heading", { name: /BLD-2026-0072/ })).toBeVisible();

  await page.getByRole("button", { name: /Actions/ }).click();
  await expect(page.getByRole("menuitem", { name: /Approve permit/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  const forbidden = await transitionFromBrowser(
    page,
    "permit_072",
    "official.approve",
    "Attempted approval outside the reviewer role.",
  );
  expect(forbidden.status).toBe(403);
  expect(forbidden.body.error?.code).toBe("forbidden_transition");
  expect(forbidden.body.error?.message).toContain("Your role cannot perform");
  expect(await permitStatus(page, "permit_072")).toBe("FINAL_REVIEW");
});

test("approval is blocked while findings await a reviewer disposition", async ({ page }) => {
  await useSession(page, CEDARBROOK_MANAGER);
  await page.goto("/staff/permits/permit_011");
  await expect(page.getByRole("heading", { name: /BLD-2026-0011/ })).toBeVisible();

  await page.getByRole("button", { name: /Actions/ }).click();
  await page.getByRole("menuitem", { name: /Begin department review/ }).click();
  await expect(page.getByText("Department review", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: /Actions/ }).click();
  await page.getByRole("menuitem", { name: /Advance to final review/ }).click();
  await expect(page.getByText("Final review", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: /Actions/ }).click();
  const approve = page.getByRole("menuitem", { name: /Approve permit/ });
  await expect(approve).toBeVisible();
  expect(await approve.getAttribute("data-disabled")).not.toBeNull();
  await expect(approve).toHaveAttribute("title", /still need a disposition/);
  await page.keyboard.press("Escape");

  const blocked = await transitionFromBrowser(
    page,
    "permit_011",
    "official.approve",
    "Attempted approval with unresolved findings.",
  );
  expect(blocked.status).toBe(409);
  expect(blocked.body.error?.code).toBe("findings_pending");
  expect(blocked.body.error?.message).toMatch(/still need a reviewer disposition/);
  expect(await permitStatus(page, "permit_011")).toBe("FINAL_REVIEW");
});
