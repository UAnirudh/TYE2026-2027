# Phase 2 test results

**Run: 2026-12-07** on Windows 11 ARM64, Node 24.22.3, Next.js 15.5.29, Bun 1.2.23, dev server
`127.0.0.1:3100`. Only executed checks are listed. Nothing here proves behaviour that was not exercised.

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
| Seed consistency | `tsx scripts/seed.ts` then read-only SQL | 220 findings / 0 uncited / 80 dispositions / 2 notices |
| Lint | — | Not run; no ESLint configuration |
| Playwright / E2E | — | No config or spec; not run |
| Accessibility audit | — | Not run |
| Load / performance | — | Not run |
| Security scan / pen test | — | Not run |
| Production build | — | Not run in this pass |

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

Not browser-checked: applicant wizard submission, correction response, disposition dialog, 311 submission, staff
intake creation, mobile layouts, keyboard navigation, screen readers.

---

## 6. Seed verification

After a clean database reset and `tsx scripts/seed.ts`:

```
permits 126
documents 29 / versions 30
findings 220 (0 without a regulation section)
dispositions confirmed 61 / modified 18 / dismissed 1 / pending 140
correction_notices 2 (one sent, one responded)
correction_items 6
inspections 60
regulations 25 / sections 29
compliance_rules 16
workflow_definitions 2
evaluation_cases 12
audit_events 227
service_requests 45 / events 182
review_runs 11
users 29
tables 70
```

The disposition gap found earlier was caused by the seed query selecting permit statuses that had no reviewed permits
(only 10 applications have documents, and their statuses were `SUBMITTED`, `INTAKE_REVIEW`, `RESUBMITTED`). The query
was broadened; one permit remains `CORRECTIONS_REQUIRED` with a sent notice, and one has a seeded response whose three
items are all `response_submitted` and whose permit is `RESUBMITTED`.

---

## 7. Still required before a pilot claim

1. Playwright lifecycle: draft → documents → pre-check → submit → review → disposition → correction → response →
   resubmission → approval → issuance, with a trace.
2. Automated cross-tenant tests with a second seeded municipality for lists, search, documents, exports, and IDs.
3. Integration tests for upload signature, storage authorization, job idempotency, and audit-chain verification.
4. axe + manual keyboard/screen-reader pass on workbench, wizard, corrections, and 311.
5. Load test at seed scale and 10× permits; record latency, memory, and job throughput.
6. Backup/restore drill and a production build in CI.

## 8. Reporting rules

1. Passed means the command, environment, and output are recorded.
2. Skipped checks are named with the reason.
3. Synthetic accuracy is labelled synthetic.
4. A green type check is not a functional test.
5. No evidence or human-authority gate is weakened to make a test pass.
