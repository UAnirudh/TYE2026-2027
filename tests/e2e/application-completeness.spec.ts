import { expect, test } from "@playwright/test";
import {
  BRIGHTWATER_APPLICANT,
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

test("an applicant sees deterministic submission readiness before uploading", async () => {
  const api = await apiLogin(CEDARBROOK_APPLICANT);
  try {
    const created = await api.post("/api/v1/permits", {
      headers: { origin: testBaseUrl() },
      data: {
        permitTypeId: "ptype_sfr",
        property: {
          addressLine1: "901 Test Readiness Lane",
          city: "Cedarbrook",
          state: "WA",
          postalCode: "98052",
          parcelId: "042-999-9001",
          zoning: "R-1",
        },
        applicant: {
          name: "Jordan Reyes",
          email: CEDARBROOK_APPLICANT,
          relationship: "owner",
        },
        description: "A synthetic single-family application used to check applicant readiness.",
        valuationCents: 25_000_000,
        answers: [
          { fieldKey: "relationship", value: "owner" },
          { fieldKey: "proposed_use", value: "Single-family dwelling" },
          { fieldKey: "stories", value: 2 },
          { fieldKey: "bedrooms", value: 3 },
          { fieldKey: "proposed_building_area_sqft", value: 2400 },
          { fieldKey: "building_height_ft", value: 28 },
          { fieldKey: "front_setback_ft", value: 18 },
          { fieldKey: "lot_area_sqft", value: 7000 },
        ],
      },
    });
    expect(created.status()).toBe(201);
    const { permitId } = (await created.json()) as { permitId: string };

    // With no uploaded document, the regulatory pre-check cannot run. The
    // readiness check must still explain the four missing required documents.
    const response = await api.post(`/api/v1/permits/${permitId}/precheck`, {
      headers: { origin: testBaseUrl() },
    });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      ready: boolean;
      readiness?: {
        overall?: string;
        counts?: { missingInformation?: number };
        items?: { key: string; status: string; action: string | null }[];
        disclaimer?: string;
        inputsFingerprint?: string | null;
      };
    };
    expect(body.ready).toBe(false);
    expect(body.readiness?.overall).toBe("missing_information");
    expect(body.readiness?.counts?.missingInformation).toBe(4);
    expect(body.readiness?.items?.map((item) => item.key)).toEqual(
      expect.arrayContaining([
        "document:site_plan",
        "document:floor_plan",
        "document:energy_documentation",
        "document:structural_drawing",
      ]),
    );
    expect(body.readiness?.items?.every((item) => item.status !== "ready")).toBe(true);
    expect(body.readiness?.disclaimer).toContain("not an approval");
    expect(body.readiness?.inputsFingerprint).toMatch(/^fnv1a64:/);

    // The readiness-only read computes the same view without running the
    // regulatory review, so the Documents step can show it before upload.
    const readOnly = await api.get(`/api/v1/permits/${permitId}/precheck`);
    expect(readOnly.status()).toBe(200);
    const readOnlyBody = (await readOnly.json()) as { readiness?: { overall?: string } };
    expect(readOnlyBody.readiness?.overall).toBe("missing_information");

    // The advisory readiness check must not persist a completeness report.
    const stored = await api.get(`/api/v1/permits/${permitId}/completeness`);
    expect(stored.status()).toBe(200);
    expect(((await stored.json()) as { latest?: unknown }).latest).toBeNull();

    // A different municipality's applicant cannot read this draft.
    const other = await apiLogin(BRIGHTWATER_APPLICANT);
    try {
      const denied = await other.post(`/api/v1/permits/${permitId}/precheck`, {
        headers: { origin: testBaseUrl() },
      });
      expect(denied.status()).toBe(404);
    } finally {
      await other.dispose();
    }
  } finally {
    await api.dispose();
  }
});

test("the Documents step names missing documents before the required-document gate", async ({ page }) => {
  await useSession(page, CEDARBROOK_APPLICANT);
  await page.goto("/portal/apply");

  await page.getByLabel("Street address").fill("905 Test Readiness Lane");
  await page.getByLabel("Postal code").fill("98052");
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByRole("radio", { name: /Residential new construction/ }).check();
  await page.getByRole("button", { name: "Continue" }).click();

  await page
    .getByLabel("Project description")
    .fill("Synthetic two-storey house used to check the readiness panel before upload.");
  await page.getByLabel("Your relationship to the property").selectOption("owner");
  await page.getByLabel("Proposed use").selectOption("Single-family dwelling");
  await page.getByLabel("Number of stories (stories)").fill("2");
  await page.getByLabel("Bedrooms (rooms)").fill("3");
  await page.getByLabel("Proposed building area (sq ft)").fill("2400");
  await page.getByLabel("Overall building height (ft)").fill("28");
  await page.getByLabel("Front setback (ft)").fill("18");
  await page.getByLabel("Lot area (sq ft)").fill("7000");
  await page.getByRole("button", { name: "Continue" }).click();

  // The contact step reuses the relationship answer from the project step.
  await expect(page.getByRole("heading", { name: "Who should we contact?" })).toBeVisible();
  await page.getByRole("button", { name: "Save and continue" }).click();

  // The draft now exists. The readiness-only read must show all four missing
  // documents on the Documents step, before the required-document gate.
  await expect(page.getByRole("heading", { name: "Upload your documents" })).toBeVisible();
  const readiness = page.getByRole("region", { name: "Submission readiness" });
  await expect(readiness).toBeVisible({ timeout: 15_000 });
  await expect(readiness.getByText("Missing information", { exact: true })).toBeVisible();
  await expect(readiness.getByText("Missing", { exact: true })).toHaveCount(4);
  await expect(readiness.getByText(/not an approval/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip for now" })).toBeEnabled();

  // The advisory check does not trap the applicant. Skipping starts the
  // pre-check, which still reports that no document has processed.
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Check your application" })).toBeVisible();
  await expect(page.getByText(/No document has finished processing yet/)).toBeVisible({ timeout: 30_000 });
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
