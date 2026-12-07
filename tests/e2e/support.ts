import { expect, request, type APIRequestContext, type Browser, type Page } from "@playwright/test";

export const PASSWORD = process.env.DEMO_PASSWORD ?? "Demo!Passw0rd";
export const CEDARBROOK_STAFF = "dana.whitfield@cedarbrook.gov";
export const CEDARBROOK_APPLICANT = "jordan.reyes@example.com";
export const BRIGHTWATER_STAFF = "maya.chen@brightwater.gov";
export const BRIGHTWATER_APPLICANT = "noah.patel@example.com";

export const BRIGHTWATER_ID = "muni_brightwater";
export const BRIGHTWATER_PERMIT_ID = "permit_bw_001";
export const BRIGHTWATER_PERMIT_NUMBER = "BW-2026-0001";
export const BRIGHTWATER_DOCUMENT_ID = "doc_bw_site_plan";
export const SHARED_CEDAR_PERMIT_ID = "permit_shared_cedar";
export const SHARED_CEDAR_PERMIT_NUMBER = "SHR-2026-0001";

export function testBaseUrl(): string {
  return process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3210}`;
}

/** Sign in through the browser form so the actual login UI is exercised. */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Work email").fill(email);
  await page.locator("input#password").fill(PASSWORD);
  const button = page.getByRole("button", { name: /^Sign in/ });
  // The server-rendered form can paint before React hydration attaches the
  // submit handler. Retry the click only when no login request was observed.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = page
      .waitForResponse(
        (candidate) => candidate.url().endsWith("/api/v1/auth/login") && candidate.request().method() === "POST",
        { timeout: 5_000 },
      )
      .catch(() => null);
    await button.click();
    const result = await response;
    if (result?.status() === 200) break;
    if (attempt === 2) throw new Error(`Sign-in request for ${email} did not succeed.`);
  }
  await page.waitForURL(/\/(staff|portal)\/dashboard/, { timeout: 30_000 });
}

/** Create an authenticated API request context with the same session semantics as a browser. */
export async function apiLogin(email: string): Promise<APIRequestContext> {
  const context = await request.newContext({ baseURL: testBaseUrl() });
  const response = await context.post("/api/v1/auth/login", {
    data: { email, password: PASSWORD },
    headers: { origin: testBaseUrl() },
  });
  expect(response.status(), `login failed for ${email}: ${await response.text()}`).toBe(200);
  return context;
}

export async function browserContextFor(browser: Browser, api: APIRequestContext) {
  const state = await api.storageState();
  return browser.newContext({ baseURL: testBaseUrl(), storageState: state });
}
