# Phase 3 — Test results

**Executed: 2026-12-07.** Windows 11 ARM64, Node 24.22.3, Bun 1.2.23, Git Bash. Every command below was run in this
pass unless it appears in section 4, which lists what was deliberately **not** run.

This file records observations, not intentions. If a check is not in section 2 or 3, it did not happen.

---

## 1. Commands

```bash
# Static showcase validation (dependency-free, runs in the Pages workflow)
node scripts/check-site.mjs

# Local static server for manual inspection
node scripts/serve-site.mjs 4173

# Full-stack type check (unchanged code, regression check only)
node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit

# Unit tests
node ./node_modules/vitest/vitest.mjs run
```

The application is always run with Node rather than Bun, per `AGENTS.md`.

## 2. Results

| Check | Command | Result |
| --- | --- | --- |
| Static site validation | `node scripts/check-site.mjs` | **Pass** — "Site check passed: 3 pages, 5 scripts, all local references resolve." |
| Static server | `node scripts/serve-site.mjs 4173` | Served `site/` at `http://127.0.0.1:4173/`; homepage, `demo.html`, CSS, JS, favicon, and social image returned 200 |
| TypeScript (full-stack) | `tsc -p apps/web/tsconfig.json --noEmit` | **Pass**, exit 0, no diagnostics |
| Unit tests | `vitest run` | **Pass** — 35 tests in 5 files |
| Browser: role gate | `http://127.0.0.1:4173/demo.html` | Four role cards and the guided-walkthrough entry rendered |
| Browser: reviewer workspace | `http://127.0.0.1:4173/demo.html#/reviewer/dashboard` | Dashboard rendered with metrics, review queue, guided card, and activity feed |
| Browser console | Both pages above | No console errors, no failed requests |

### What the static-site check enforces

`scripts/check-site.mjs` is a small, dependency-free Node script so the Pages workflow does not need an install step. It
fails the build when:

- a required page or asset is missing (`index.html`, `demo.html`, `404.html`, the five demo scripts, stylesheet);
- a JavaScript file under `site/assets/js/` does not parse;
- a local `href`/`src` reference does not resolve to a file in `site/`;
- a reference is root-relative (`/demo.html`), which breaks on a project Pages subpath;
- required metadata is missing (title, description, canonical, Open Graph);
- the showcase stops linking to the demonstration, or `demo.html` loses `noindex`.

That covers broken links and syntax, not rendering or behaviour.

## 3. Manual browser observations

Recorded because they were seen, not inferred:

- The showcase renders as a full marketing page at desktop width and at 390 px: the hero stacks, the product frame
  scales, the capability grid collapses to one column, and the mobile menu opens and closes.
- The demonstration's role gate lists Reviewer, Applicant, Administrator, and Inspector.
- The reviewer dashboard loads stored state from `localStorage` and, on a first visit, seeds the synthetic fixture.
- Direct navigation to a hash route works; clicking a role card immediately after a cold page load occasionally did not
  navigate, which is consistent with the click landing before the script binds. Not reproduced as a defect.

## 4. Not run in this pass

These are gaps, not passes:

| Not run | Why it matters |
| --- | --- |
| Playwright end-to-end suite (7 tests) | Requires a prior production build and the E2E runner; unchanged by this pass, but not re-executed |
| Lighthouse / Core Web Vitals | No performance measurement exists for the showcase |
| axe or any accessibility audit | Nothing here is an accessibility conformance claim; the mobile menu and focus order were not systematically tested |
| Keyboard-only traversal | Not performed |
| Cross-browser testing | Only the bundled Chromium was used; Safari and Firefox are untested |
| A deployed-site check | Run after publishing; see section 6. The Actions path remains unverified because account billing blocks workflow runs |
| Load or concurrency testing | Out of scope for a static page with synthetic client-side state |

The full-stack application's own coverage (lifecycle, tenant isolation, failure paths) is recorded in
[`../IMPLEMENTATION_STATUS.md`](../IMPLEMENTATION_STATUS.md) and was not extended in this pass.

## 5. Reproduction

For a reviewer repeating this:

1. `node scripts/check-site.mjs` — must print `Site check passed`.
2. `node scripts/serve-site.mjs 4173`, then open `http://127.0.0.1:4173/` and `http://127.0.0.1:4173/demo.html`.
3. For the full-stack checks, install with Bun and run the commands in section 1 with Node.

## 6. Hosted verification (2026-12-08)

Pages builds `site/` from the `gh-pages` branch. After the first successful branch build (`status: built`, build
`1442706739`), the following was observed against `https://uanirudh.github.io/civiclayer/`:

| Check | Result |
| --- | --- |
| Status and content types | `/` and `/demo.html` → 200 `text/html`; CSS → `text/css`; JS → `application/javascript`; SVG → `image/svg+xml`; JPEG → `image/jpeg`; `robots.txt` → `text/plain`; `sitemap.xml` → `application/xml` |
| Unknown path | `/this-page-does-not-exist` → **404** with the custom page |
| Byte identity | All 14 published files matched the local `site/` tree by SHA-256, including `.nojekyll` |
| Showcase render | Title, hero, canonical link, 10 sections, no broken images; only the stylesheet and `showcase.js` requested, both 200 |
| Demonstration render | Role gate renders with its role cards; `#/reviewer/dashboard` renders the workspace with review-queue counts; all four scripts return 200; `meta robots` is `noindex,nofollow` |
| Console | No errors and no failed requests on any hosted page |

Not covered by this verification: a second browser engine, real mobile hardware, keyboard-only operation, and any
behaviour after the first load that depends on stored state. The page was not exercised beyond the reviewer dashboard.
