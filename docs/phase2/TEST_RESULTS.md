# Phase 2 test results

**Run: 2026-12-07** on Windows 11 ARM64, Node 24.22.3, Next.js 15.5.29, Bun 1.2.23. Only executed checks are listed.
Nothing here proves behaviour that was not exercised.

---

## 0. Pilot-readiness checks (latest)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit` | **Pass**, exit 0 |
| Unit tests | `./node_modules/.bin/vitest run` | **Pass**, 5 files / 35 tests |
| Production build | `cd apps/web && ../../node_modules/.bin/next build` | **Pass**, exit 0, no warnings |
| Browser + isolation E2E | `./node_modules/.bin/playwright test --reporter=list` | **Pass**, 7 tests in 25.0s |

The Playwright run used `scripts/e2e-server.mjs`: it deleted `data/e2e/`, seeded a fresh isolated database and storage
directory, then served the production build on `127.0.0.1:3210` with jobs disabled. It did not touch the normal demo
database. All seven tests ran serially in one worker.

```
Running 7 tests using 1 worker
  ok 1 failure-paths.spec.ts › an invalid upload is rejected and the draft cannot continue
  ok 2 failure-paths.spec.ts › an unsigned declaration blocks submission in the UI and on the server
  ok 3 failure-paths.spec.ts › a plan reviewer cannot approve a permit through the UI or the API
  ok 4 failure-paths.spec.ts › approval is blocked while findings await a reviewer disposition
  ok 5 permit-lifecycle.spec.ts › applicant completes a draft-to-issuance application and a correction-to-issuance lifecycle
  ok 6 tenant-isolation.spec.ts › staff cannot read another municipality's permits or documents
  ok 7 tenant-isolation.spec.ts › applicants only see their own municipality and records
  7 passed (25.0s)
```

The failure paths are exercised through the browser, not only through HTTP. The invalid-upload test submits a file whose
bytes are not a PDF and confirms the error, that the wizard will not advance, and that no document row was created. The
declaration test reaches the review step, submits without signing, confirms the UI blocks it, and then sends the same
submit transition from the signed-in browser session to confirm the API returns `declaration_required` and the permit
stays `DRAFT`. The role test signs in as a plan reviewer, confirms "Approve permit" is absent from the flexible-action
menu, and confirms a direct transition returns `forbidden_transition`. The findings test advances a seeded application
to `FINAL_REVIEW`, confirms approval is visibly disabled, and confirms the API rejects it with `findings_pending`.

```
Running 4 tests using 1 worker
  ok 1 failure-paths.spec.ts › an invalid upload is rejected and the draft cannot continue (2.4s)
  ok 2 failure-paths.spec.ts › an unsigned declaration blocks submission in the UI and on the server (1.8s)
  ok 3 failure-paths.spec.ts › a plan reviewer cannot approve a permit through the UI or the API (1.0s)
  ok 4 failure-paths.spec.ts › approval is blocked while findings await a reviewer disposition (1.8s)
  4 passed (11.8s)
```

The lifecycle test drove the applicant wizard from an empty draft: it uploaded the seeded synthetic site plan, ran the
advisory pre-check, signed the declaration, and submitted. Staff then began intake, accepted the application, began
department review, advanced to final review, approved with a reason, and issued it. The same test then exercised the
staff correction composer on the seeded correction candidate, the applicant response and resubmission, staff resolution,
re-review, approval, issuance, and the applicant's inspection request. The isolation tests checked API permit
detail, document file access, permit lists across both pages, search, CSV export, staff permit pages, applicant portal
pages, and cross-tenant 404s in both directions. The staff-notification check is not vacuous: the Brightwater fixture
notification appears in the server-rendered dashboard HTML, the opened notification menu, and the notifications API,
while the Cedar-only fixture for the same dual-membership account appears in none of them. The isolation tests also
attempted cross-tenant corrections, transitions, and an inspection request from a shared applicant who owns permits in
both municipalities; each was rejected with 404. The CSV checks assert that each export's data-row count equals that
tenant's API total, so all 127 Cedarbrook permits appear (the export previously stopped at 100).

The build and E2E run exposed and fixed three production defects: a corrupted literal at the end of
`service-request-catalog.ts`, a parameter-order bug in `listPermits` that made every filtered list return no rows, and a
staff-detail query that selected `title` from `users` instead of `memberships`. A later probe of the export found a
fourth, which was also fixed: a permit CSV export capped at 100 rows that silently omitted the rest of the tenant's
permits.

---

## 1. Summary

| Check | Command / method | Result |
| --- | --- | --- |
| TypeScript | `./node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit` | **Pass**, exit 0 |
| Unit tests | `./node_modules/.bin/vitest run` | **Pass**, 5 files / 35 tests |
| HTTP route sweep | 31 static internal `href` values, staff session, curl | All 200 after `/docs/limitations` was added |
| Applicant record isolation | Applicant session requests another applicant's permit (API and page) | **404 / 404** |
| Unauthenticated API | `GET /api/v1/permits` without cookie | **401** |
| Foreign-origin mutation | Login POST with `Origin: http://evil.example` | **403** |
| Browser: review workbench | Chromium, admin session, PDF.js | Rendered canvas 367×475; no console errors |
| Browser: revision overlay | Chromium, `?mode=overlay` | Two canvases, opacity 0.5, diff summary, **22 changed-text boxes**; no console errors |
| Document version pinning | `/pages` and `/file` default vs `?version=<v1>` | Default returns current v2 (1 page); pin returns v1 (2 pages) |
| Submission declaration | Submit without declaration; then complete checklist with declaration | **422** no row; then **200** with stored declaration |
| Inspection request policy | Applicant POST on `INSPECTIONS_IN_PROGRESS`; upload on same permit | **201 requested**; **409** |
| Correction send guard | Technician sends from `CORRECTIONS_REQUIRED` | **409 before insert**; notice count unchanged |
| Correction response state | Applicant responds to sent notice; repeats | **201**, items `response_submitted`; repeat **409** |
| Staff intake ownership | Admin creates application for a new email | Applicant account + membership created; invitation email queued to outbox; `created_by` admin |
| Correction resolution | Reviewer accepts all response items, then begins review, advances to final review, and approves | **200** each; notice `resolved`; permit `APPROVED` |
| Incomplete resubmit | Applicant on `INCOMPLETE` resubmits before/after uploading | **422** before upload; **200 → RESUBMITTED** after upload |
| Login redirect guard | Login with `redirectTo: "//evil.example/phish"` and a safe path | **`/staff/dashboard`** for the hostile path; requested safe path preserved |
| Seed citations | SQL over all findings and correction items | **0 uncited findings**, **0 uncited notice items** |
| Seed consistency | `tsx scripts/seed.ts` then read-only SQL | 2 municipalities; 128 permits; 221 findings; 0 without a regulation section; 81 dispositions; 2 notices |
| Lint | — | Not run; no ESLint configuration |
| Playwright / E2E | `./node_modules/.bin/playwright test` | **Pass**, 7 tests against a production build and isolated seed |
| Accessibility audit | — | Not run |
| Load / performance | — | Not run |
| Security scan / pen test | — | Not run |
| Production build | `next build` in `apps/web` | **Pass**, exit 0 |

---

## 2. Unit tests

```
$ ./node_modules/.bin/vitest run
 ✓ apps/web/lib/service-request-catalog.test.ts (6 tests)
 ✓ packages/contracts/src/lifecycle.test.ts (9 tests)
 ✓ packages/rules-engine/src/evaluate.test.ts (6 tests)
 ✓ packages/workflow-engine/src/validate.test.ts (5 tests)
 ✓ packages/document-intelligence/src/evidence.test.ts (9 tests)
 Test Files  5 passed (5)
      Tests  35 passed (35)
```

Coverage of the tests:

- **Lifecycle**: every status has a label/tone; no transition targets an unknown status; approval/denial/issuance are
  restricted to municipal human roles; applicants cannot dispose findings or run reviews; auditors are read-only;
  denial requires a reason; completed is terminal; inspection requests are limited to issued/inspection statuses.
- **Rules**: numeric pass/fail, abstention on missing facts, applicability scope, any-of conditions, unit conversion,
  measurement parsing, blocking-outcome classification.
- **Workflow validation**: shipped templates valid; missing human approval warns; dangling edges/dead ends/end missing
  rejected; unbounded loop rejected; approval node requires configuration.
- **Evidence and uploads**: normalized boxes are inside the page; missing phrases return null rather than fabricated
  coordinates; excerpts require the phrase; prompt-injection phrases detected; fake PDF signatures rejected.
- **311**: category suggestion, resident-choice preservation, safety priority, status policy, unique categories.

**Not covered by unit tests:** HTTP handlers, database access, tenant isolation, PDF extraction end-to-end, audit chain
verification, evaluation metrics, UI components.

---

## 3. Test runner note

Vitest initially failed with `Cannot find module '@rollup/rollup-win32-arm64-msvc'`. The correct native package was
installed into `node_modules` outside the lockfile for this environment (`npm install` in a temp folder, then copied).
The repository still does not guarantee this optional dependency on a clean Windows ARM64 install; see
`IMPLEMENTATION_STATUS.md` defect 11.

---

## 4. HTTP checks

Authenticated with seeded demo accounts; requests included the required same-origin `Origin` header.

| Request | Expected | Observed |
| --- | --- | --- |
| `/login` | 200 | 200 |
| `/staff/dashboard` after admin login | 200 | 200 |
| `/portal/dashboard` after applicant login | 200 | 200 |
| `/portal/applications/permit_013` | 200 | 200 |
| `/portal/applications/permit_013/{documents,corrections,messages,inspections}` | 200 | 200 |
| `/portal/{applications,apply,profile,inspections,messages}` | 200 | 200 |
| `/staff/permits`, `/staff/permits/new` | 200 | 200 |
| `/staff/permits/permit_013` and `/review` | 200 | 200 |
| `/staff/permits/permit_011/compare` (`side`, `inline`, `overlay`) | 200 | 200 |
| `/staff/{requests,inspections,workflows,evaluations,regulations,forms,integrations,audit,settings}` | 200 | 200 |
| `/platform` as admin | redirect to staff | redirect (not followed in sweep) |
| `GET /api/v1/permits/permit_001` as applicant Jordan | 404 | 404 |
| `/portal/applications/permit_001` as applicant Jordan | 404 | 404 |
| `GET /api/v1/permits` unauthenticated | 401 | 401 |
| `POST /api/v1/auth/login` foreign Origin | 403 | 403 |
| `POST /api/v1/auth/login` with `redirectTo: "//evil.example/phish"` | same-origin fallback | `/staff/dashboard` |
| `GET /api/v1/documents/{id}/pages` no version | current version | current v2, 1 page |
| `GET /api/v1/documents/{id}/pages?version=<v1>` | v1 | v1, 2 pages |
| `POST /api/v1/permits/permit_100/inspection-requests` (issued, applicant) | 201 | 201 requested |
| `POST /api/v1/permits/permit_019/corrections` (wrong status) | 409, no insert | 409 `invalid_status`; notices 2 → 2 |
| `POST /api/v1/corrections/{responded}/respond` | 409 | 409 |
| Transition without declaration | 422 | 422 `declaration_required`; 0 declaration rows |
| Transition with declaration + complete checklist | 200 | 200 `SUBMITTED`; declaration stored |
| Staff intake for a new applicant email | applicant owns draft | applicant user/membership; creator admin |

The route sweep covered 31 unique static `href` values extracted from the app. Dynamic links were spot-checked through
the routes above. It did not crawl every rendered page.

---

## 5. Browser checks

Using the Local Chromium browser against the running dev server:

1. **Review workbench** (`/staff/permits/permit_011/review`): title and header rendered, 21 findings, PDF.js chunk and
   document file fetched with 200, one canvas rendered at 367×475 device pixels, no console errors. Evidence
   highlighting was not visually confirmed; the finding click path was not exercised.
2. **Revision overlay** (`/staff/permits/permit_011/compare?mode=overlay`): two canvases 489×633, overlay opacity 0.5,
   summary “6 line(s) added · 27 line(s) removed · 2 dimension-related text change(s) · −1 page(s) · 2 page(s)
   changed”, two changed pages, and **22 changed-text highlight boxes** counted in the DOM. No console errors.
3. **Evidence version pinning** (`/staff/permits/permit_011/review`): the viewer requests the same version recorded on a
   finding; the page footer names it as the evidence version and offers a return to the current version. Verified by
   HTTP headers and page markup, not clicked through.

The four failure paths in section 0 are browser-checked. Not browser-checked: finding disposition dialog, other failure
modes (upload size limits, expired sessions, broader forbidden staff transitions), 311 submission, mobile layouts,
keyboard navigation, screen readers. Wizard submission, document upload, staff intake, correction response, approval,
issuance, and the applicant's inspection request are covered by the Playwright lifecycle. Intake and corrections are
exercised on different applications rather than one continuous record.

---

## 6. Seed verification

After the pilot-readiness seed and `tsx scripts/seed.ts`:

```
municipalities 2
permits 128 (127 Cedarbrook / 1 Brightwater)
documents 30 / versions 31
findings 221 (0 without a regulation section)
dispositions confirmed 62 / modified 18 / dismissed 1 / pending 140
correction_notices 2 (one sent, one responded)
correction_items 6
inspections 60
regulations 26 / sections 30
compliance_rules 16
workflow_definitions 2
evaluation_cases 12
audit_events 229
service_requests 45 / events 182
review_runs 11
users 31 / memberships 33 (including 2 Brightwater demo users; the Brightwater applicant and administrator also belong to Cedarbrook for isolation tests)
tables 70
```

The disposition gap found earlier was caused by the seed query selecting permit statuses that had no reviewed permits
(only 10 applications have documents, and their statuses were `SUBMITTED`, `INTAKE_REVIEW`, `RESUBMITTED`). The query
was broadened; one permit remains `CORRECTIONS_REQUIRED` with a sent notice, and one has a seeded response whose three
items are all `response_submitted` and whose permit is `RESUBMITTED`.

---

## 7. Still required before a pilot claim

1. Broaden browser failure-path coverage beyond the four covered paths (upload size limits, expired sessions, broader
   forbidden staff transitions) and add a single application carried from draft through correction and issuance.
2. Integration tests for upload signature rejection, job idempotency, and audit-chain verification.
3. axe + manual keyboard/screen-reader pass on workbench, wizard, corrections, and 311.
4. Load test at seed scale and 10× permits; record latency, memory, and job throughput.
5. Backup/restore drill and a CI pipeline that runs typecheck, unit, build, and Playwright.

## 8. Reporting rules

1. Passed means the command, environment, and output are recorded.
2. Skipped checks are named with the reason.
3. Synthetic accuracy is labelled synthetic.
4. A green type check is not a functional test.
5. No evidence or human-authority gate is weakened to make a test pass.
