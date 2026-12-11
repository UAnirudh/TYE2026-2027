import { expect, test } from "@playwright/test";
import { CEDARBROOK_APPLICANT, CEDARBROOK_STAFF, useSession } from "./support";

/**
 * CL6-013. The uncertainty panel is otherwise covered only by unit and jsdom
 * tests, so a regression in the review page's `uncertainty_json` selection or in
 * the workbench's placement of the panel would pass the whole suite.
 *
 * The finding is reached through the application's own link, so the `?finding=`
 * URL is the one the record produces rather than a hardcoded identifier.
 */
test("a finding deep link renders its recorded evidence conditions", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  await page.goto("/staff/permits/permit_012?tab=findings");
  await expect(page.getByRole("heading", { name: /BLD-2026-0012/ })).toBeVisible();

  // An information-request finding: the required floor plan is absent, so the
  // pipeline abstains instead of asserting anything about the application. The
  // earlier energy fixture now has its document and no longer abstains.
  await page
    .getByRole("link", { name: /Floor plan submitted/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/staff\/permits\/permit_012\/review\?finding=fnd_[0-9a-f-]+$/);

  const panel = page.getByRole("region", { name: "Evidence conditions" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Evidence conditions", { exact: true })).toBeVisible();

  // An abstention reads as "not concluded", never as a violation.
  await expect(panel.getByText("Not concluded", { exact: true })).toBeVisible();
  await expect(panel.getByText("No conclusion is asserted: cited document region is located.")).toBeVisible();

  // Exactly one recorded condition is outstanding, and one item would resolve it.
  await expect(panel.locator("ul").first().getByRole("listitem")).toHaveCount(1);
  await expect(panel.locator("ul").first()).toContainText("Cited document region is located");
  await expect(panel.getByText("Would resolve it", { exact: true })).toBeVisible();
  await expect(panel.locator("ul").nth(1).getByRole("listitem")).toHaveCount(1);

  // The sealed assessment record is shown below the workbench and re-verifies.
  await expect(page.getByRole("heading", { name: "Assessment records" })).toBeVisible();
  await expect(page.getByText(/^[1-9]\d* of [1-9]\d* verified$/)).toBeVisible();
  // The pre-review plan also has a "Floor plan submitted" row, so scope the
  // record assertion to the sealed-assessment table instead of the first match.
  const records = page.getByRole("table", {
    name: "Sealed assessment records for this application, with their independent verification result",
  });
  await expect(
    records.getByRole("row", { name: /Floor plan submitted/ }).getByText("Record verified", { exact: true }),
  ).toBeVisible();
});

test("an applicant cannot read internal assessment records", async ({ page }) => {
  await useSession(page, CEDARBROOK_APPLICANT);
  const response = await page.request.get("/api/v1/permits/permit_012/assessments");
  expect(response.status()).toBe(403);
  expect(await response.text()).toContain("internal review data");
});
