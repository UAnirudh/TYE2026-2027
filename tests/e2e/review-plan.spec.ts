import { expect, test } from "@playwright/test";
import { CEDARBROOK_STAFF, useSession } from "./support";

/**
 * CL6-005. The plan is covered by a pure unit suite and a component test, but
 * the page could still omit it, or the plan loader could read the wrong tenant
 * data. This test opens a seeded review as staff and checks that both a ready
 * and a blocked planned check are rendered, with the "not a result" statement.
 */
test("the review page shows ready and blocked planned checks", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  await page.goto("/staff/permits/permit_012/review");

  await expect(page.getByRole("heading", { name: "Review plan" })).toBeVisible();
  const plan = page.locator("#review-plan");
  await expect(plan.getByText(/of \d+ configured checks can run/)).toBeVisible();
  await expect(plan.getByRole("cell", { name: "Ready", exact: true }).first()).toBeVisible();
  await expect(plan.getByRole("cell", { name: "Blocked: missing fact" }).first()).toBeVisible();
  await expect(plan.getByText(/A plan is not a result/).first()).toBeVisible();
  await expect(plan.getByRole("table")).toBeVisible();
});
