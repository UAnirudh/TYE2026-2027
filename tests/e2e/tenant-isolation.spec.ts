import { expect, test } from "@playwright/test";
import {
  BRIGHTWATER_APPLICANT,
  BRIGHTWATER_DOCUMENT_ID,
  BRIGHTWATER_ID,
  BRIGHTWATER_PERMIT_ID,
  BRIGHTWATER_PERMIT_NUMBER,
  BRIGHTWATER_STAFF,
  CEDARBROOK_APPLICANT,
  CEDARBROOK_STAFF,
  SHARED_CEDAR_PERMIT_ID,
  SHARED_CEDAR_PERMIT_NUMBER,
  apiLogin,
  browserContextFor,
  testBaseUrl,
} from "./support";

test.describe("cross-tenant isolation", () => {
  test("staff cannot read another municipality's permits or documents", async ({ browser }) => {
    const cedar = await apiLogin(CEDARBROOK_STAFF);
    const brightwater = await apiLogin(BRIGHTWATER_STAFF);
    try {
      const crossPermit = await cedar.get(`/api/v1/permits/${BRIGHTWATER_PERMIT_ID}`);
      expect(crossPermit.status()).toBe(404);
      expect((await crossPermit.json()).error.code).toBe("permit_not_found");

      const crossDocument = await cedar.get(`/api/v1/documents/${BRIGHTWATER_DOCUMENT_ID}/file`);
      expect(crossDocument.status()).toBe(404);

      const cedarPermit = await brightwater.get("/api/v1/permits/permit_011");
      expect(cedarPermit.status()).toBe(404);
      expect((await cedarPermit.json()).error.code).toBe("permit_not_found");

      const cedarDocuments = await cedar.get("/api/v1/permits/permit_011/documents");
      expect(cedarDocuments.status()).toBe(200);
      const documents = (await cedarDocuments.json()).documents as { id: string }[];
      expect(documents.length).toBeGreaterThan(0);
      const crossCedarDocument = await brightwater.get(`/api/v1/documents/${documents[0].id}/file`);
      expect(crossCedarDocument.status()).toBe(404);

      const cedarList = await cedar.get("/api/v1/permits?pageSize=100");
      expect(cedarList.status()).toBe(200);
      const cedarData = await cedarList.json();
      const cedarRows = cedarData.rows as { id: string; permit_number: string }[];
      expect(cedarRows.length).toBeGreaterThan(0);
      expect(cedarData.total).toBeGreaterThan(cedarRows.length);
      expect(cedarRows.some((row) => row.permit_number.startsWith("BW-"))).toBe(false);

      const cedarPageTwo = await cedar.get("/api/v1/permits?page=2&pageSize=100");
      expect(cedarPageTwo.status()).toBe(200);
      const cedarPageTwoData = await cedarPageTwo.json();
      const cedarPageTwoRows = cedarPageTwoData.rows as { id: string; permit_number: string }[];
      expect(cedarRows.length + cedarPageTwoRows.length).toBe(cedarData.total);
      expect(cedarPageTwoRows.some((row) => row.permit_number.startsWith("BW-"))).toBe(false);

      const brightwaterList = await brightwater.get("/api/v1/permits?pageSize=100");
      expect(brightwaterList.status()).toBe(200);
      const brightwaterData = await brightwaterList.json();
      // The lifecycle test adds another Brightwater application, so assert
      // tenant membership rather than an exact fixture count.
      const brightwaterRows = brightwaterData.rows as { id: string; permit_number: string }[];
      expect(brightwaterRows.some((row) => row.id === BRIGHTWATER_PERMIT_ID)).toBe(true);
      // Permit numbers are sequenced per municipality, so compare record IDs
      // rather than numbers when proving the lists do not overlap.
      const cedarIds = new Set(cedarRows.concat(cedarPageTwoRows).map((row) => row.id));
      expect(brightwaterRows.every((row) => !cedarIds.has(row.id))).toBe(true);

      const cedarSearch = await cedar.get(`/api/v1/search?q=${encodeURIComponent(BRIGHTWATER_PERMIT_NUMBER)}`);
      expect(cedarSearch.status()).toBe(200);
      expect((await cedarSearch.json()).permits).toHaveLength(0);

      const cedarSearchForShared = await cedar.get(`/api/v1/search?q=${encodeURIComponent(SHARED_CEDAR_PERMIT_NUMBER)}`);
      expect(cedarSearchForShared.status()).toBe(200);
      expect((await cedarSearchForShared.json()).permits).toHaveLength(1);

      const brightwaterSearch = await brightwater.get(`/api/v1/search?q=${encodeURIComponent(BRIGHTWATER_PERMIT_NUMBER)}`);
      expect(brightwaterSearch.status()).toBe(200);
      const brightwaterHits = (await brightwaterSearch.json()).permits as { number: string }[];
      expect(brightwaterHits).toHaveLength(1);
      expect(brightwaterHits[0].number).toBe(BRIGHTWATER_PERMIT_NUMBER);

      const brightwaterSearchForCedar = await brightwater.get(`/api/v1/search?q=${encodeURIComponent(SHARED_CEDAR_PERMIT_NUMBER)}`);
      expect(brightwaterSearchForCedar.status()).toBe(200);
      expect((await brightwaterSearchForCedar.json()).permits).toHaveLength(0);

      const cedarCsv = await cedar.get("/api/v1/permits/export.csv");
      expect(cedarCsv.status()).toBe(200);
      const cedarCsvText = await cedarCsv.text();
      expect(cedarCsvText).not.toContain(BRIGHTWATER_PERMIT_NUMBER);
      // Count distinct permit numbers, not just lines, so a pagination defect
      // that repeats one page while dropping another cannot pass.
      const csvPermitNumbers = (text: string) =>
        text
          .trim()
          .split(/\r?\n/)
          .slice(1)
          .map((line) => (line.startsWith('"') ? line.slice(1, line.indexOf('"', 1)) : line.split(",")[0]));
      const cedarCsvNumbers = csvPermitNumbers(cedarCsvText);
      expect(cedarCsvNumbers).toHaveLength(cedarData.total);
      expect(new Set(cedarCsvNumbers).size).toBe(cedarData.total);

      const brightwaterCsv = await brightwater.get("/api/v1/permits/export.csv");
      expect(brightwaterCsv.status()).toBe(200);
      const brightwaterCsvText = await brightwaterCsv.text();
      expect(brightwaterCsvText).toContain(BRIGHTWATER_PERMIT_NUMBER);
      const brightwaterCsvNumbers = csvPermitNumbers(brightwaterCsvText);
      expect(brightwaterCsvNumbers).toHaveLength(brightwaterData.total);
      expect(new Set(brightwaterCsvNumbers).size).toBe(brightwaterData.total);
      expect(brightwaterCsvText).not.toContain(SHARED_CEDAR_PERMIT_NUMBER);

      // A Cedar staff session cannot send a correction into Brightwater even
      // when the transition would otherwise be allowed.
      const crossCorrection = await cedar.post(`/api/v1/permits/${BRIGHTWATER_PERMIT_ID}/corrections`, {
        data: { findingIds: ["find_bw_side_setback"], summary: "Cross-tenant write attempt should be rejected." },
        headers: { origin: testBaseUrl() },
      });
      expect(crossCorrection.status()).toBe(404);

      const crossTransition = await cedar.post(`/api/v1/permits/${BRIGHTWATER_PERMIT_ID}/transition`, {
        data: { trigger: "staff.final_review" },
        headers: { origin: testBaseUrl() },
      });
      expect(crossTransition.status()).toBe(404);

      const cedarPageContext = await browserContextFor(browser, cedar);
      const brightwaterPageContext = await browserContextFor(browser, brightwater);
      try {
        const cedarPage = await cedarPageContext.newPage();
        const cedarCrossPage = await cedarPage.goto(`/staff/permits/${BRIGHTWATER_PERMIT_ID}`);
        expect(cedarCrossPage?.status()).toBe(404);
        await expect(cedarPage.getByText(/could not find that page/i)).toBeVisible();

        await cedarPage.goto("/staff/permits");
        await expect(cedarPage.getByText(BRIGHTWATER_PERMIT_NUMBER)).toHaveCount(0);

        const brightwaterPage = await brightwaterPageContext.newPage();
        // Server-rendered staff shell notifications must be tenant-scoped even
        // though the staff fixture has memberships in both municipalities.
        await brightwaterPage.goto("/staff/dashboard");
        const dashboardHtml = await brightwaterPage.content();
        expect(dashboardHtml).toContain("Brightwater-only staff fixture");
        expect(dashboardHtml).not.toContain("Cedarbrook-only staff fixture");
        const notificationRefresh = brightwaterPage.waitForResponse(
          (response) => response.url().includes("/api/v1/notifications") && response.request().method() === "GET",
        );
        await brightwaterPage.getByRole("button", { name: /Notifications/ }).click();
        await notificationRefresh;
        await expect(brightwaterPage.getByText("Brightwater-only staff fixture")).toBeVisible();
        await expect(brightwaterPage.getByText("Cedarbrook-only staff fixture")).toHaveCount(0);

        const brightwaterCrossPage = await brightwaterPage.goto("/staff/permits/permit_011");
        expect(brightwaterCrossPage?.status()).toBe(404);
        await expect(brightwaterPage.getByText(/could not find that page/i)).toBeVisible();

        await brightwaterPage.goto("/staff/permits");
        await expect(brightwaterPage.getByText(BRIGHTWATER_PERMIT_NUMBER).first()).toBeVisible();
        await expect(brightwaterPage.getByText(SHARED_CEDAR_PERMIT_NUMBER)).toHaveCount(0);
      } finally {
        await cedarPageContext.close();
        await brightwaterPageContext.close();
      }
    } finally {
      await cedar.dispose();
      await brightwater.dispose();
    }
  });

  test("applicants only see their own municipality and records", async ({ browser }) => {
    const cedar = await apiLogin(CEDARBROOK_APPLICANT);
    const brightwater = await apiLogin(BRIGHTWATER_APPLICANT);
    try {
      const crossPermit = await brightwater.get("/api/v1/permits/permit_020");
      expect(crossPermit.status()).toBe(404);
      expect((await crossPermit.json()).error.code).toBe("permit_not_found");

      const crossFromCedar = await cedar.get(`/api/v1/permits/${BRIGHTWATER_PERMIT_ID}`);
      expect(crossFromCedar.status()).toBe(404);

      const ownPermit = await brightwater.get(`/api/v1/permits/${BRIGHTWATER_PERMIT_ID}`);
      expect(ownPermit.status()).toBe(200);
      expect((await ownPermit.json()).permit).toMatchObject({
        id: BRIGHTWATER_PERMIT_ID,
        municipality_id: BRIGHTWATER_ID,
      });

      const cedarList = await cedar.get("/api/v1/permits?pageSize=100");
      const cedarData = await cedarList.json();
      expect(cedarData.rows.every((row: { permit_number: string }) => !row.permit_number.startsWith("BW-"))).toBe(true);

      const brightwaterList = await brightwater.get("/api/v1/permits?pageSize=100");
      const brightwaterData = await brightwaterList.json();
      const brightwaterRows = brightwaterData.rows as { id: string; permit_number: string }[];
      expect(brightwaterRows.some((row) => row.id === BRIGHTWATER_PERMIT_ID)).toBe(true);

      // The shared applicant belongs to both municipalities. The active
      // Brightwater session must not expose the Cedar permit or allow writes to
      // it through the inspection endpoint.
      const sharedCedarInspection = await brightwater.post(`/api/v1/permits/${SHARED_CEDAR_PERMIT_ID}/inspection-requests`, {
        data: { inspectionType: "final" },
        headers: { origin: testBaseUrl() },
      });
      expect(sharedCedarInspection.status()).toBe(404);

      const sharedCedarDetail = await brightwater.get(`/api/v1/permits/${SHARED_CEDAR_PERMIT_ID}`);
      expect(sharedCedarDetail.status()).toBe(404);

      const sharedCedarSearch = await brightwater.get(`/api/v1/search?q=${encodeURIComponent(SHARED_CEDAR_PERMIT_NUMBER)}`);
      expect((await sharedCedarSearch.json()).permits).toHaveLength(0);

      const cedarPageContext = await browserContextFor(browser, cedar);
      const brightwaterPageContext = await browserContextFor(browser, brightwater);
      try {
        const cedarPage = await cedarPageContext.newPage();
        const cedarCrossPage = await cedarPage.goto(`/portal/applications/${BRIGHTWATER_PERMIT_ID}`);
        expect(cedarCrossPage?.status()).toBe(404);
        await expect(cedarPage.getByText(/could not find that page/i)).toBeVisible();

        const brightwaterPage = await brightwaterPageContext.newPage();
        const brightwaterCrossPage = await brightwaterPage.goto("/portal/applications/permit_020");
        expect(brightwaterCrossPage?.status()).toBe(404);
        await expect(brightwaterPage.getByText(/could not find that page/i)).toBeVisible();

        await brightwaterPage.goto("/portal/applications");
        await expect(brightwaterPage.getByText(BRIGHTWATER_PERMIT_NUMBER).first()).toBeVisible();
        await expect(brightwaterPage.getByText(SHARED_CEDAR_PERMIT_NUMBER)).toHaveCount(0);
      } finally {
        await cedarPageContext.close();
        await brightwaterPageContext.close();
      }
    } finally {
      await cedar.dispose();
      await brightwater.dispose();
    }
  });
});
