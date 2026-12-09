import { expect, test } from "@playwright/test";
import {
  BRIGHTWATER_STAFF,
  CEDARBROOK_APPLICANT,
  CEDARBROOK_STAFF,
  apiLogin,
  testBaseUrl,
  useSession,
} from "./support";

/**
 * The completeness capability has its own deterministic unit and in-memory
 * database tests. This spec checks the parts those cannot: the panel renders on
 * the real permit page, the HTTP route is same-origin protected and
 * tenant-scoped, and an unchanged repeat is served from the stored row.
 */
test("the completeness panel runs and caches against a seeded permit", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  await page.goto("/staff/permits/permit_011?tab=completeness");

  await expect(page.getByRole("heading", { name: /BLD-2026-0011/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Application completeness" })).toBeVisible();

  const first = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/permits/permit_011/completeness") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Run completeness check" }).click();
  const firstResponse = await first;
  expect(firstResponse.status()).toBe(200);
  const firstBody = (await firstResponse.json()) as {
    checkId?: string;
    cached: boolean;
    report?: {
      outcome?: string;
      missingDocuments?: { requirementKey: string }[];
      potentialInconsistencies?: unknown[];
      undeterminedRequirements?: unknown[];
      consistencyNotEvaluated?: unknown[];
    };
  };
  expect(firstBody.cached).toBe(false);
  // permit_011 is the RALT candidate with a current site plan and floor plan.
  // Both required documents are present, but a configured value comparison has
  // no extracted counterpart, so the report must say a person is needed rather
  // than show a green complete.
  expect(firstBody.report?.outcome).toBe("needs_human_review");
  expect(firstBody.report?.missingDocuments).toHaveLength(0);
  const unresolved =
    (firstBody.report?.potentialInconsistencies?.length ?? 0) +
    (firstBody.report?.undeterminedRequirements?.length ?? 0) +
    (firstBody.report?.consistencyNotEvaluated?.length ?? 0);
  expect(unresolved).toBeGreaterThan(0);

  // The GET route must return the same stored report.
  const stored = await page.request.get("/api/v1/permits/permit_011/completeness");
  expect(stored.status()).toBe(200);
  const storedBody = (await stored.json()) as { latest?: { checkId?: string } };
  expect(storedBody.latest?.checkId).toBe(firstBody.checkId);

  await expect(page.getByText(/Checked /)).toBeVisible();
  await expect(page.getByText("Requirements met", { exact: true })).toBeVisible();
  await expect(page.getByText(/Completeness is not compliance/)).toBeVisible();

  const second = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/permits/permit_011/completeness") && response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Re-run check" }).click();
  const secondResponse = await second;
  expect(secondResponse.status()).toBe(200);
  const secondBody = (await secondResponse.json()) as { cached: boolean };
  expect(secondBody.cached).toBe(true);
});

test("the standalone evaluator accepts a synthetic snapshot without storing a report or permit", async () => {
  const api = await apiLogin(CEDARBROOK_STAFF);
  try {
    const response = await api.post("/api/v1/completeness/evaluate", {
      headers: { origin: testBaseUrl() },
      data: {
        permitTypeCode: "SFR",
        asOf: "2026-12-09",
        answers: { relationship: "owner", stories: 2, proposed_building_area_sqft: 2000 },
        documents: [{ category: "site_plan", processingStatus: "ready", version: 1 }],
        facts: [{ key: "proposed_building_area_sqft", value: 2000, unit: "sqft", documentId: "external-1", page: 2 }],
      },
    });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      permitType?: { code?: string };
      persisted?: boolean;
      report?: { schemaVersion?: string; outcome?: string; disclaimer?: string; inputsFingerprint?: string };
    };
    expect(body.permitType?.code).toBe("SFR");
    expect(body.persisted).toBe(false);
    expect(body.report?.schemaVersion).toBe("1.0");
    expect(body.report?.outcome).toBe("incomplete");
    expect(body.report?.disclaimer).toContain("Completeness is not compliance");
    expect(body.report?.inputsFingerprint).toMatch(/^fnv1a64:[0-9a-f]{16}$/);
  } finally {
    await api.dispose();
  }
});

test("the standalone evaluator is tenant-scoped and rejects an applicant", async () => {
  const brightwater = await apiLogin(BRIGHTWATER_STAFF);
  try {
    const response = await brightwater.post("/api/v1/completeness/evaluate", {
      headers: { origin: testBaseUrl() },
      data: { permitTypeCode: "COM", answers: {}, documents: [] },
    });
    // Cedarbrook's commercial type does not exist in Brightwater.
    expect(response.status()).toBe(404);
  } finally {
    await brightwater.dispose();
  }

  const applicant = await apiLogin(CEDARBROOK_APPLICANT);
  try {
    const response = await applicant.post("/api/v1/completeness/evaluate", {
      headers: { origin: testBaseUrl() },
      data: { permitTypeCode: "SFR", answers: {}, documents: [] },
    });
    expect(response.status()).toBe(403);
  } finally {
    await applicant.dispose();
  }
});
