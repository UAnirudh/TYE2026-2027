import { expect, test, type Page } from "@playwright/test";
import { CEDARBROOK_APPLICANT, CEDARBROOK_STAFF, testBaseUrl, useSession } from "./support";

/**
 * Autonomous product-quality sweep.
 *
 * It walks the important routes as the demo accounts and records:
 *   - console errors and uncaught page exceptions;
 *   - failed same-origin requests and same-origin responses with status >= 400;
 *   - redirects away from the requested path;
 *   - horizontal overflow of the document at a desktop and a phone width.
 *
 * The sweep is diagnostic: it does not click destructive controls, it changes
 * no records, and it asserts only what a visitor can see. Screenshots of a
 * failure are captured by the Playwright config.
 */

interface Violation {
  route: string;
  kind: "console" | "exception" | "request" | "response" | "redirect" | "overflow";
  detail: string;
}

const BENIGN_CONSOLE = [
  // React reports a hydration mismatch as an error but the product still
  // works; keep it visible instead of hiding it. Only known third-party noise
  // is filtered here.
  /Download the React DevTools/i,
  /Failed to load resource: net::ERR_ABORTED/i,
];

function isSameOrigin(url: string, base: string): boolean {
  try {
    return new URL(url).origin === new URL(base).origin;
  } catch {
    return false;
  }
}

function describeError(error: Error): string {
  return `${error.name}: ${error.message}`;
}

/** Attach diagnostic listeners for one navigation. */
function watch(page: Page, baseUrl: string, route: string, violations: Violation[]): () => void {
  const onConsole = (message: import("@playwright/test").ConsoleMessage) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (BENIGN_CONSOLE.some((pattern) => pattern.test(text))) return;
    violations.push({ route, kind: "console", detail: text });
  };
  const onPageError = (error: Error) => {
    violations.push({ route, kind: "exception", detail: describeError(error) });
  };
  const onRequestFailed = (request: import("@playwright/test").Request) => {
    if (!isSameOrigin(request.url(), baseUrl)) return;
    const failure = request.failure()?.errorText ?? "unknown failure";
    if (failure.includes("ERR_ABORTED")) return;
    violations.push({ route, kind: "request", detail: `${request.method()} ${request.url()} — ${failure}` });
  };
  const onResponse = (response: import("@playwright/test").Response) => {
    if (response.status() < 400) return;
    if (!isSameOrigin(response.url(), baseUrl)) return;
    violations.push({ route, kind: "response", detail: `${response.status()} ${response.url()}` });
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);
  page.on("requestfailed", onRequestFailed);
  page.on("response", onResponse);

  return () => {
    page.off("console", onConsole);
    page.off("pageerror", onPageError);
    page.off("requestfailed", onRequestFailed);
    page.off("response", onResponse);
  };
}

async function visit(page: Page, route: string, violations: Violation[], options: { allowAuthRedirect?: boolean } = {}) {
  const stop = watch(page, testBaseUrl(), route, violations);
  try {
    const response = await page.goto(route, { waitUntil: "load" });
    if (!response) throw new Error(`${route} returned no document response`);
    if (response.status() >= 400) {
      violations.push({ route, kind: "response", detail: `${response.status()} ${route} (document response)` });
    }
    const path = new URL(page.url()).pathname;
    const expected = route.split("?")[0];
    const expectedAuthRedirect =
      options.allowAuthRedirect === true && path === "/login" && (expected.startsWith("/staff") || expected.startsWith("/portal"));
    if (path !== expected && !expectedAuthRedirect) {
      violations.push({ route, kind: "redirect", detail: `ended at ${path}` });
    }
    // Give hydration and client effects time to report errors before reading
    // console and layout state. Do not wait for networkidle: background polling
    // can keep a page busy indefinitely.
    await page.waitForTimeout(300);
    const overflow = await page.evaluate(() => {
      const viewport = document.documentElement.clientWidth;
      const offenders: string[] = [];
      for (const element of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.right <= viewport + 1) continue;
        const parentRect = element.parentElement?.getBoundingClientRect();
        if (parentRect && parentRect.right > viewport + 1) continue;
        const classes = typeof element.className === "string" ? element.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
        offenders.push(`${element.tagName.toLowerCase()}${classes ? `.${classes}` : ""} extends to ${Math.round(rect.right)}px`);
        if (offenders.length === 4) break;
      }
      return {
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: viewport,
        offenders,
      };
    });
    if (overflow.scrollWidth > overflow.clientWidth + 1) {
      const examples = overflow.offenders.length > 0 ? ` (${overflow.offenders.join("; ")})` : "";
      violations.push({
        route,
        kind: "overflow",
        detail: `document is ${overflow.scrollWidth - overflow.clientWidth}px wider than the viewport (${overflow.clientWidth}px)${examples}`,
      });
    }
  } finally {
    stop();
  }
}

function report(violations: Violation[]): string {
  if (violations.length === 0) return "no violations";
  return violations
    .map((violation) => `[${violation.kind}] ${violation.route}: ${violation.detail}`)
    .slice(0, 30)
    .join("\n");
}

test.describe("staff workspace quality sweep", () => {
  test("important staff routes render without console errors, failed requests, or overflow", async ({ page }) => {
    test.setTimeout(180_000);
    await useSession(page, CEDARBROOK_STAFF);
    const violations: Violation[] = [];

    const routes = [
      "/staff/dashboard",
      "/staff/permits",
      "/staff/permits/permit_011",
      "/staff/permits/permit_011/review",
      "/staff/permits/permit_011/compare",
      "/staff/permits/new",
      "/staff/review",
      "/staff/inbox",
      "/staff/my-work",
      "/staff/inspections",
      "/staff/requests",
      "/staff/applicants",
      "/staff/regulations",
      "/staff/knowledge",
      "/staff/workflows",
      "/staff/jurisdictions",
      "/staff/departments",
      "/staff/permit-types",
      "/staff/forms",
      "/staff/settings",
      "/staff/audit",
      "/staff/analytics",
      "/staff/evaluations",
      "/staff/agents",
      "/staff/integrations",
      "/staff/help",
    ];

    for (const route of routes) {
      await visit(page, route, violations);
    }

    // Detail pages use generated identifiers, so follow the first link the list
    // page renders rather than hard-coding fixture ids.
    for (const [listRoute, prefix] of [
      ["/staff/workflows", "/staff/workflows/"],
      ["/staff/inspections", "/staff/inspections/"],
      ["/staff/requests", "/staff/requests/"],
    ] as const) {
      await visit(page, listRoute, violations);
      const href = await page.locator(`a[href^="${prefix}"]`).first().getAttribute("href");
      if (!href) throw new Error(`${listRoute} should link to at least one detail page`);
      await visit(page, href, violations);
    }

    expect(violations, report(violations)).toEqual([]);
  });
});

test.describe("applicant portal quality sweep", () => {
  test("important applicant routes render without console errors or failed requests", async ({ page }) => {
    test.setTimeout(180_000);
    await useSession(page, CEDARBROOK_APPLICANT);
    const violations: Violation[] = [];

    for (const route of [
      "/portal/dashboard",
      "/portal/applications",
      "/portal/apply",
      "/portal/inspections",
      "/portal/messages",
      "/portal/profile",
      "/portal/help",
    ]) {
      await visit(page, route, violations);
    }

    await visit(page, "/portal/applications", violations);
    const applicationHref = await page.locator('a[href^="/portal/applications/"]').first().getAttribute("href");
    if (!applicationHref) throw new Error("the applicant should have at least one application");
    await visit(page, applicationHref, violations);
    for (const suffix of ["/documents", "/corrections", "/inspections", "/messages"]) {
      await visit(page, `${applicationHref}${suffix}`, violations);
    }

    expect(violations, report(violations)).toEqual([]);
  });
});

test.describe("public pages quality sweep", () => {
  test("public routes render without console errors, failed requests, or broken assets", async ({ page }) => {
    test.setTimeout(180_000);
    const violations: Violation[] = [];

    for (const route of [
      "/",
      "/product",
      "/solutions/permitting",
      "/solutions/licensing",
      "/solutions/inspections",
      "/security",
      "/about",
      "/contact",
      "/docs/limitations",
      "/demo",
      "/311",
      "/login",
      "/signup",
      "/forgot-password",
    ]) {
      await visit(page, route, violations);
    }

    // Follow every internal link on the homepage once. External targets are not
    // contacted; a broken fragment is caught by the response status.
    await visit(page, "/", violations);
    const links = await page.locator('a[href^="/"]').evaluateAll((elements) =>
      Array.from(new Set(elements.map((element) => element.getAttribute("href")))).filter(
        (href): href is string => typeof href === "string" && !href.startsWith("/#"),
      ),
    );
    expect(links.length, "the homepage should link to internal pages").toBeGreaterThan(5);
    for (const href of links.slice(0, 24)) {
      // Visitors who are not signed in are correctly sent to /login from the
      // protected links in the public header.
      await visit(page, href.split("#")[0], violations, { allowAuthRedirect: true });
    }

    expect(violations, report(violations)).toEqual([]);
  });
});

test.describe("phone layout quality sweep", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("applicant pages and key staff pages do not overflow a phone viewport", async ({ page }) => {
    test.setTimeout(180_000);
    await useSession(page, CEDARBROOK_APPLICANT);
    const violations: Violation[] = [];

    const routes = [
      "/portal/dashboard",
      "/portal/applications",
      "/portal/apply",
      "/portal/inspections",
      "/portal/messages",
      "/portal/profile",
      "/portal/help",
      "/311",
    ];
    for (const route of routes) {
      await visit(page, route, violations);
    }

    await visit(page, "/portal/applications", violations);
    const applicationHref = await page.locator('a[href^="/portal/applications/"]').first().getAttribute("href");
    if (!applicationHref) throw new Error("the applicant should have at least one application");
    await visit(page, applicationHref, violations);

    await useSession(page, CEDARBROOK_STAFF);
    for (const route of ["/staff/dashboard", "/staff/permits", "/staff/inbox"]) {
      await visit(page, route, violations);
    }

    expect(violations, report(violations)).toEqual([]);
  });
});
