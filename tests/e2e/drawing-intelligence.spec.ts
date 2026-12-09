import { expect, test } from "@playwright/test";
import { rotateEvidenceBox } from "../../apps/web/lib/evidence-box";
import { BRIGHTWATER_STAFF, CEDARBROOK_STAFF, apiLogin, useSession } from "./support";

interface DocumentRow {
  id: string;
  category: string;
  processing_status: string | null;
  page_count: number | null;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DrawingModel {
  schemaVersion: string;
  documentId: string | null;
  versionId: string | null;
  verificationStatus: string;
  pageCount: number;
  sheets: {
    pageNo: number;
    sheetNumber: string | null;
    title: string | null;
    measurements: { id: string; pageNo: number; display: string; label: string | null; box: Box | null }[];
    references: {
      id: string;
      targetSheetNumber: string;
      targetPageNo: number | null;
      resolved: boolean;
    }[];
  }[];
  stats: { measurements: number; sheetsIdentified: number; references: number };
  disclaimer: string;
}

async function firstReadyDrawing(page: import("@playwright/test").Page): Promise<DocumentRow> {
  const response = await page.request.get("/api/v1/permits/permit_011/documents");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { documents: DocumentRow[] };
  // The correction story lives on the site plan. Select it explicitly so the
  // two-page assertion does not depend on the order of the document list.
  const drawing = body.documents.find(
    (document) =>
      document.category === "site_plan" &&
      document.processing_status === "ready" &&
      (document.page_count ?? 0) > 0,
  );
  if (!drawing) throw new Error("permit_011 should carry a processed site plan");
  return drawing;
}

async function loadModel(page: import("@playwright/test").Page, documentId: string): Promise<DrawingModel> {
  const response = await page.request.get(`/api/v1/documents/${documentId}/drawing`);
  expect(response.status()).toBe(200);
  return (await response.json()) as DrawingModel;
}

function ratioInside(part: number, whole: number): number {
  expect(whole).toBeGreaterThan(0);
  return part / whole;
}

/**
 * The drawing model has deterministic unit tests and a real generated-PDF test.
 * This spec checks the parts those cannot: the stored text boxes map into the
 * API, the review workbench renders the sheet, and the route is tenant-scoped.
 */
test("the review workbench shows sheet identity and explicit dimensions", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  const drawing = await firstReadyDrawing(page);

  const model = await loadModel(page, drawing.id);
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

/**
 * The correction fixture carries a two-page site-plan revision with an explicit
 * cross-sheet reference in both directions. This test covers the page change,
 * the reference navigation, the stored highlight geometry, and the same highlight
 * after the viewer rotates the page.
 */
test("the drawing panel moves to a referenced sheet and places the highlight on the text box", async ({ page }) => {
  await useSession(page, CEDARBROOK_STAFF);
  const drawing = await firstReadyDrawing(page);
  expect(drawing.page_count, "the corrected site plan should have two pages").toBe(2);

  await page.goto(`/staff/permits/permit_011/review?document=${drawing.id}`);
  await page.getByRole("button", { name: "Drawing", exact: true }).click();
  const panel = page.getByRole("region", { name: "Drawing intelligence" });
  await expect(panel).toBeVisible();
  const canvas = page.getByRole("img", { name: /Site plan version 2, page 1/ });
  await expect(canvas).toBeVisible();

  // Page 1 states a reference to the revision log on page 2.
  const forward = panel.getByRole("button", { name: "Open referenced sheet A1.1 on page 2" });
  await expect(forward).toBeVisible();
  await forward.click();
  await expect(panel.getByRole("heading", { name: "Current sheet · page 2" })).toBeVisible();
  await expect(panel.getByText("Sheet A1.1", { exact: true })).toBeVisible();
  await expect(page.getByRole("img", { name: /Site plan version 2, page 2/ })).toBeVisible();
  await expect(panel.getByRole("status").filter({ hasText: "Selected referenced sheet A1.1 on page 2." })).toBeVisible();

  // Page 2 states the reference back to the plan geometry.
  await panel.getByRole("button", { name: "Open referenced sheet A1.0 on page 1" }).click();
  await expect(panel.getByRole("heading", { name: "Current sheet · page 1" })).toBeVisible();

  // Selecting a dimension must highlight the stored box, not a guessed region.
  const sheet = (await loadModel(page, drawing.id)).sheets.find((candidate) => candidate.pageNo === 1);
  if (!sheet) throw new Error("page 1 should have a sheet");
  const dimensionButton = panel.getByRole("button", { name: /^Show / }).first();
  await expect(dimensionButton).toBeVisible();
  const accessibleName = await dimensionButton.getAttribute("aria-label");
  const expected = sheet.measurements.find(
    (measurement) => measurement.box && accessibleName?.includes(`Show ${measurement.display} on page 1`),
  );
  const expectedBox = expected?.box;
  if (!expectedBox) throw new Error("the selected dimension should have a stored box");
  await dimensionButton.click();

  const highlight = page.locator('[data-evidence-highlight="true"]');
  await expect(highlight).toBeVisible();
  const canvasBox = await canvas.boundingBox();
  const highlightBox = await highlight.boundingBox();
  if (!canvasBox || !highlightBox) throw new Error("the canvas and highlight should have a layout box");
  expect(highlightBox.width).toBeGreaterThan(1);
  expect(highlightBox.height).toBeGreaterThan(1);
  const tolerance = 0.015;
  expect(Math.abs(ratioInside(highlightBox.x - canvasBox.x, canvasBox.width) - expectedBox.x)).toBeLessThan(tolerance);
  expect(Math.abs(ratioInside(highlightBox.y - canvasBox.y, canvasBox.height) - expectedBox.y)).toBeLessThan(tolerance);
  expect(Math.abs(ratioInside(highlightBox.width, canvasBox.width) - expectedBox.width)).toBeLessThan(tolerance);
  expect(Math.abs(ratioInside(highlightBox.height, canvasBox.height) - expectedBox.height)).toBeLessThan(tolerance);

  // Rotating the page must keep the same text covered. The stored box is
  // unrotated, so the overlay must be rotated with it and the rendered canvas
  // must have the rotated dimensions before the positions are compared.
  await page.getByRole("button", { name: "Rotate page" }).click();
  await expect(highlight).toHaveAttribute("data-page-rotation", "90");
  await expect
    .poll(async () => {
      const nextCanvas = await canvas.boundingBox();
      return nextCanvas ? Math.round(nextCanvas.height) : 0;
    })
    .not.toBe(Math.round(canvasBox.height));
  const rotatedCanvas = await canvas.boundingBox();
  const rotatedHighlight = await highlight.boundingBox();
  if (!rotatedCanvas || !rotatedHighlight) throw new Error("the rotated canvas and highlight should have a layout box");
  const rotatedExpected = rotateEvidenceBox(expectedBox, 90);
  expect(Math.abs(ratioInside(rotatedHighlight.x - rotatedCanvas.x, rotatedCanvas.width) - rotatedExpected.x)).toBeLessThan(
    tolerance,
  );
  expect(Math.abs(ratioInside(rotatedHighlight.y - rotatedCanvas.y, rotatedCanvas.height) - rotatedExpected.y)).toBeLessThan(
    tolerance,
  );
  expect(Math.abs(ratioInside(rotatedHighlight.width, rotatedCanvas.width) - rotatedExpected.width)).toBeLessThan(
    tolerance,
  );
  expect(Math.abs(ratioInside(rotatedHighlight.height, rotatedCanvas.height) - rotatedExpected.height)).toBeLessThan(
    tolerance,
  );
  expect(rotatedHighlight.x).toBeGreaterThanOrEqual(rotatedCanvas.x - 1);
  expect(rotatedHighlight.y).toBeGreaterThanOrEqual(rotatedCanvas.y - 1);
  expect(rotatedHighlight.x + rotatedHighlight.width).toBeLessThanOrEqual(rotatedCanvas.x + rotatedCanvas.width + 1);
  expect(rotatedHighlight.y + rotatedHighlight.height).toBeLessThanOrEqual(rotatedCanvas.y + rotatedCanvas.height + 1);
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
