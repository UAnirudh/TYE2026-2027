import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { expect, request, type APIRequestContext, type Browser, type Page } from "@playwright/test";

export const PASSWORD = process.env.DEMO_PASSWORD ?? "Demo!Passw0rd";
export const CEDARBROOK_STAFF = "dana.whitfield@cedarbrook.gov";
export const CEDARBROOK_APPLICANT = "jordan.reyes@example.com";
export const CEDARBROOK_MANAGER = "marcus.lee@cedarbrook.gov";
export const CEDARBROOK_REVIEWER = "priya.raman@cedarbrook.gov";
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
  const state = await page.context().storageState();
  sessionCache.set(email, state);
  await writeCachedSession(email, state);
}

type StorageState = Awaited<ReturnType<APIRequestContext["storageState"]>>;

/**
 * Sign-in is rate limited to 10 requests a minute. Cache each demo account's
 * session so a larger suite does not trip that limit, and so every test still
 * exercises the pages as that account.
 */
const sessionCache = new Map<string, StorageState>();
const SESSION_DIR = path.join(process.cwd(), "test-results", ".sessions");

function sessionFile(email: string): string {
  return path.join(SESSION_DIR, `${email.replace(/[^a-z0-9@._-]/gi, "_")}.json`);
}

/**
 * Playwright starts a new worker for each test file, but the login endpoint is
 * rate limited to ten requests a minute. Cache each account's storage state on
 * disk so the suite does not sign in again from every file.
 */
async function readCachedSession(email: string): Promise<StorageState | null> {
  try {
    const info = await stat(sessionFile(email));
    if (Date.now() - info.mtimeMs > 6 * 24 * 60 * 60 * 1000) return null;
    return JSON.parse(await readFile(sessionFile(email), "utf8")) as StorageState;
  } catch {
    return null;
  }
}

async function writeCachedSession(email: string, state: StorageState): Promise<void> {
  try {
    await mkdir(SESSION_DIR, { recursive: true });
    await writeFile(sessionFile(email), JSON.stringify(state), "utf8");
  } catch {
    // A cache write failure must not fail the test.
  }
}

async function sessionFor(email: string): Promise<StorageState> {
  const cached = sessionCache.get(email);
  if (cached) return cached;
  const disk = await readCachedSession(email);
  if (disk) {
    sessionCache.set(email, disk);
    return disk;
  }
  const context = await request.newContext({ baseURL: testBaseUrl() });
  try {
    const response = await context.post("/api/v1/auth/login", {
      data: { email, password: PASSWORD },
      headers: { origin: testBaseUrl() },
    });
    expect(response.status(), `login failed for ${email}: ${await response.text()}`).toBe(200);
    const state = await context.storageState();
    sessionCache.set(email, state);
    await writeCachedSession(email, state);
    return state;
  } finally {
    await context.dispose();
  }
}

/** Attach a cached demo session to an existing page without another login. */
export async function useSession(page: Page, email: string): Promise<void> {
  const state = await sessionFor(email);
  await page.context().addCookies(state.cookies);
}

/** Create an authenticated API request context with the same session semantics as a browser. */
export async function apiLogin(email: string): Promise<APIRequestContext> {
  return request.newContext({ baseURL: testBaseUrl(), storageState: await sessionFor(email) });
}

export async function browserContextFor(browser: Browser, api: APIRequestContext) {
  const state = await api.storageState();
  return browser.newContext({ baseURL: testBaseUrl(), storageState: state });
}
