# Product audit — Phase 3

**Snapshot: 2026-12-07.** This audit separates what was inspected and observed from what is claimed by documentation.
It covers the static showcase and demonstration in depth, and the full-stack application at the level of routes and
prior test evidence.

---

## 1. Repository and runtime

| Item | Observed |
| --- | --- |
| Framework | Next.js 15.5 (App Router), React 19.1, TypeScript 5.7 strict, Tailwind 3.4 |
| Monorepo | `apps/web` plus `packages/{auth,contracts,database,document-intelligence,integrations,rules-engine,ui,workflow-engine}` |
| Database | SQLite via `node:sqlite`, schema created on first use |
| Runtime | Node.js 24.22.3 verified on the audit machine |
| Static site | `site/` — plain HTML/CSS/JS, no build step, no dependencies |
| Remote | `origin` → `https://github.com/UAnirudh/civiclayer.git`, branch `main` |
| Uncommitted work at audit start | `site/.parts/`, `site/assets/`, `site/demo.html` (the demonstration build) |

The static demonstration was previously written but not committed and not linked from the showcase. The showcase page
was a short status note that explicitly said the demo was not available. That is the main gap this pass closed.

## 2. Static demonstration — screen inventory

All of the following are rendered by `site/assets/js/demo.js` against `demo-store.js` and `demo-data.js`. They were
confirmed to exist in code; the role gate, reviewer dashboard, queue, metric row, guided card, and activity list were
observed rendering in a browser.

| Screen | Route (hash) | Data source | Observed |
| --- | --- | --- | --- |
| Role selection | `#/` | Static role metadata | Yes |
| Reviewer overview | `#/reviewer/dashboard` | Derived metrics from stored synthetic permits | Yes |
| Review queue | `#/reviewer/review-queue` | Permits filtered by status | In code |
| All applications | `#/reviewer/permits` | Permits with query/status/department filters | In code |
| Permit workspace | `#/reviewer/permit/:id/:tab` | Permit, documents, findings, corrections, activity | In code |
| Regulations | `#/reviewer/regulations` | Fictional regulation list with citations | In code |
| Analytics | `#/reviewer/analytics` | Computed from demonstration records; filters and scenario simulator | In code |
| Workflow builder | `#/reviewer/workflow` | Workflow graph, templates, validation, simulated run | In code |
| Applicant home | `#/applicant/home` | Applicant's synthetic applications | In code |
| Application wizard | `#/applicant/apply` | Creates a synthetic permit record | In code |
| Applicant corrections | `#/applicant/corrections` | Correction notices and response form | In code |
| 311 requests | `#/*/requests` | Request list and creation | In code |
| Inspections | `#/admin/inspections`, `#/inspector/inspections` | Inspection records, checklist, result | In code |
| Administration | `#/admin/dashboard` | Cross-department metrics and workflow links | In code |

### Demonstration integrity

- All people, addresses, permits, drawings, and regulations are synthetic. `demo-data.js` states this at the top.
- Findings are precomputed and deterministic. The review "run" animates six stages and then reveals the stored
  findings; it does not call a model.
- The AI review cannot approve. `demo-store.js` exposes `canApprove()` and `approve(reason)`, and approval requires a
  `FINAL_REVIEW` status, no pending findings, no open correction items, and a written reason.
- State is browser-local, schema-versioned (`civiclayer.demo.v3`), and resettable. Corrupt storage falls back to a clean
  seed.
- The demonstration is `noindex` and carries a persistent "fictional records and simulated AI analysis" notice.

### Known weaknesses in the demonstration

1. The guided walkthrough and per-screen interactions were not clicked end to end in this pass. Prior development
   evidence exists in `demo.js` but is not a test suite; there is no automated browser test for the demo.
2. There is no test coverage for `demo-store.js` transitions.
3. The `site/.parts/` directory contains four leftover HTML fragments used while building the page. They are dead files
   and are not linked from anywhere; they should be deleted or ignored.
4. The demonstration has no route-level code splitting; all five scripts load on first paint. Total JavaScript is
   approximately 175 KB uncompressed, which is acceptable but not measured.
5. The social image is a generated abstract graphic, not a screenshot of the product.

## 3. Full-stack application — route and capability audit

Taken from the tree and the existing status documents; not re-driven in a browser in this pass.

| Area | State | Notes |
| --- | --- | --- |
| Auth (sign-in, signup, verification, reset) | Implemented | First-party, console email only |
| Staff workspace shell | Implemented | Sidebar, command palette, notifications, assistant drawer |
| Permits (list, detail, intake) | Implemented | Guarded transitions, audit events |
| Review workbench | Implemented | PDF.js viewer, evidence overlays, dispositions, revision comparison |
| Applicant portal and wizard | Implemented | Upload, pre-check, declaration, corrections, inspection request |
| Inspections | Implemented | Scheduling and results; no calendar or offline mode |
| Admin screens | Present, partially verified | Departments, permit types, forms, regulations, integrations, audit, settings |
| Workflow builder | Present, unverified | Validation and deterministic simulation |
| Analytics | Implemented (dashboard, CSV) | No p90, backtesting, or ROI |
| 311 | Implemented | Separate policy module and tests |
| Business licensing, public records, code enforcement | Not implemented | Not shown as available |
| Developer API, webhooks, SSO/MFA, OCR, payments | Not implemented | — |

The full-stack application is unchanged by this pass. Its correctness evidence remains the prior Vitest and Playwright
runs, plus the typecheck and unit run recorded in [`TEST_RESULTS.md`](TEST_RESULTS.md).

## 4. Cross-cutting findings

| Area | Finding | Severity |
| --- | --- | --- |
| Documentation drift | `README.md` described the Pages site as an informational page with no demonstration. Updated. | Medium |
| Dead files | `site/.parts/*.html` are unfinished fragments committed alongside the demo. | Low |
| Duplicate marketing surfaces | The Next.js app has marketing routes and the static site has its own showcase. They are separate by design but will drift. | Low |
| Missing automated demo tests | The demonstration is the highest-value public asset and has no test. | Medium |
| Deployment unverified | No hosted run has been observed at the time of writing. | High |
| Accessibility | Semantic landmarks, skip links, `aria-expanded` on the mobile menu, and focus styles exist. No audit has been run, and keyboard traversal of the demo was not completed. | Medium |
| Performance | No measurement. Scripts are unminified. | Medium |

## 5. Priority order for the next pass

1. Verify the hosted Pages deployment, including direct URLs and console errors.
2. Add a small Playwright suite for the static demo: role entry, guided step progression, finding disposition, reset.
3. Delete or ignore `site/.parts/`.
4. Run an accessibility pass (axe plus keyboard) on the showcase and the demo.
5. Measure actual load size and add deferred loading for the demonstration scripts if needed.
