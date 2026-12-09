import { expect, test } from "@playwright/test";
import { BRIGHTWATER_STAFF, CEDARBROOK_STAFF, apiLogin, useSession } from "./support";

interface DocumentRow {
  id: string;
  category: string;
  processing_status: string | null;
  page_count: number | null;
}

async function firstReadyDrawing(page: import("@playwright/test").Page): Promise<DocumentRow> {
  const response = await page.request.get("/api/v1/permits/permit_011/documents");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { documents: DocumentRow[] };
  const drawing = body.documents.find(
    (document) =>
      document.processing_status === "ready" &&
      (document.page_count ?? 0) > 0 &&
      ["site_plan", "floor_plan", "elevation", "structural_drawing"].includes(document.category),
  );
  expect(drawing, "permit_011 should carry a processed drawing").toBeTruthy();
  return drawing!;
}

/**
 * The drawing model has deterministic unit tests and a real generated-PDF test.
 * This spec checks the parts those cannot: the stored text boxes map into the
 * API, the review workbench renders the sheet, and the route is tenant-scoped.
 */
test("the review workbench shows sheet identity and explicit dimensions", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  const drawing = await firstReadyDrawing(page);

  const modelResponse = await page.request.get(`/api/v1/documents/${drawing.id}/drawing`);
  expect(modelResponse.status()).toBe(200);
  const model = (await modelResponse.json()) as {
    schemaVersion: string;
    documentId: string | null;
    versionId: string | null;
    verificationStatus: string;
    pageCount: number;
    sheets: { pageNo: number; sheetNumber: string | null; title: string | null; measurements: unknown[] }[];
    stats: { measurements: number; sheetsIdentified: number };
    disclaimer: string;
  };
  expect(model.schemaVersion).toBe("1.0");
  expect(model.documentId).toBe(drawing.id);
  expect(model.versionId).toBeTruthy();
  expect(model.verificationStatus).toBe("unverified");
  expect(model.pageCount).toBeGreaterThan(0);
  expect(model.stats.measurements).toBeGreaterThan(0);
  expect(model.sheets.some((sheet) => sheet.sheetNumber !== null)).toBe(true);
  expect(model.disclaimer).toContain("does not scale drawings");

  await page.goto(`/staff/permits/permit_011/review?document=${drawing.id}`);
  await expect(page.getByRole("heading", { name: "Review workbench" })).toBeVisible();
  await expect(page.getByText(/BLD-2026-0011/).first()).toBeVisible();

  await page.getByRole("button", { name: "Drawing", exact: true }).click();
  const panel = page.getByRole("region", { name: "Drawing intelligence" });
  await expect(panel).toBeVisible();
  await expect(panel.getByText("Explicit dimensions", { exact: true })).toBeVisible();
  await expect(panel.getByText("Ratio/slope lines ignored", { exact: true })).toBeVisible();
  await expect(panel.getByText(/Sheet A[0-9.-]+/).first()).toBeVisible();
  await expect(panel.getByText(/A person must verify every value/)).toBeVisible();

  const dimension = panel.getByRole("button", { name: /^Show / }).first();
  await expect(dimension).toBeVisible();
  await dimension.click();
  await expect(panel.getByText(/^Selected dimension .* on page [0-9]+\.$/)).toBeVisible();
});

test("the drawing route does not cross a tenant boundary", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  const drawing = await firstReadyDrawing(page);

  const brightwater = await apiLogin(BRIGHTWATER_STAFF);
  try {
    const denied = await brightwater.get(`/api/v1/documents/${drawing.id}/drawing`);
    expect(denied.status()).toBe(404);
  } finally {
    await brightwater.dispose();
  }
});
