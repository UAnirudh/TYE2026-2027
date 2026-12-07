# Phase 2 implementation status

**Snapshot: 2026-12-07, after the pilot-readiness pass.** Every claim below was checked on this tree in this
environment. Where a check was not run, that is stated. The tree wins over this document.

---

## 1. Headline

CivicLayer now has an **implemented permitting lifecycle path**. An applicant can create an application, upload
documents, run an evidence-linked pre-check, submit with a stored declaration, receive and answer a correction notice,
request an inspection, and see staff-confirmed findings. Staff can work the queue, review documents with a PDF viewer and
evidence overlays, record dispositions, send corrections, compare revisions, and act on the permit only through the
human-controlled state machine.

The draft-to-issuance and correction-to-issuance paths are now driven in one browser session by Playwright against a
production build. That run exposed and fixed three production defects (a corrupted source literal, a permit-list
parameter-order bug that returned no rows, and a staff-detail query that selected `title` from `users`); a later export
probe found and fixed a fourth, a permit CSV export capped at 100 rows that silently omitted the rest of a tenant's
permits. A second
fictional tenant, Brightwater, and an automated cross-tenant API/UI suite are also present. The test creates and
submits a new application, takes it through intake to issuance, then exercises corrections on the seeded candidate;
the two are different records. Four failure paths are browser-tested (invalid upload, unsigned declaration,
role-forbidden approval, and approval blocked by pending findings); other failure modes remain unit/HTTP checks.

It remains **pilot-shaped but not pilot-ready**: the AI quality evidence is synthetic, accessibility and security have
not been independently assessed, there is no CI or load test, and business licensing, public records, forecasting,
scenario planning, ROI reporting, the developer platform, and the commercial billing layer are not implemented.

---

## 2. Verified in this pass

| Check | Result |
| --- | --- |
| `tsc -p apps/web/tsconfig.json --noEmit` | **exit 0** |
| `vitest run` | **35 tests in 5 files, all passing** |
| `next build` (production) | **exit 0**, no lockfile-root warning after pinning `outputFileTracingRoot` |
| `playwright test` | **7 tests passing** against a production build and fresh isolated seed |
| Cross-tenant API and UI isolation | **2 Playwright tests passing** in both directions; permits, files, search, CSV, staff pages, portal pages, and cross-tenant write attempts (correction, transition, inspection request) by a shared applicant |
| Browser lifecycle | **1 Playwright test passing**: applicant draft → upload → pre-check → submission → staff intake → approval → issuance, then a seeded candidate through correction → response/resubmission → resolution → re-review → approval → issuance → inspection request |
| Browser failure paths | **4 Playwright tests passing**: invalid upload rejected without a stored document; unsigned declaration blocked in the UI and by the API; a plan reviewer cannot approve; approval is disabled and rejected while findings await a disposition |
| Browser: `/staff/permits/permit_011/review` | PDF.js rendered page 1 (canvas 367×475 device pixels); findings list, citations, and coverage panel present; no console errors |
| Browser: `/staff/permits/permit_011/compare?mode=overlay` | two page canvases rendered, overlay opacity 0.5, **22 changed-text boxes**, 6 added / 27 removed extracted lines, 2 dimension-related text changes, 2 changed pages; no console errors |
| HTTP: document default and pinned version | `/pages` and `/file` without `version` return the **current** v2 (1 page); `?version=<v1>` returns v1 (2 pages); file response carries `x-document-version-id` |
| HTTP: submission declaration | missing declaration → **422 `declaration_required`**, no row; with a complete checklist → **200**, permit moves to `SUBMITTED`, declaration row stores signer and text |
| HTTP: inspection request policy | `INSPECTIONS_IN_PROGRESS` permit → **201 requested**; upload on same issued permit → **409**; wrong-status correction send → **409 before any insert** |
| HTTP: correction response | response → **201**, permit to `RESUBMITTED`, notice `responded`, all open items `response_submitted`; repeat response → **409** |
| HTTP: correction resolution | three item accepts → **200** each; notice `resolved`; then begin review, final review, approval → **200**, permit `APPROVED` |
| HTTP: incomplete resubmit | `INCOMPLETE` resubmit before upload → **422 `no_response`**; after a new upload → **200 `RESUBMITTED`** |
| HTTP: staff intake ownership | staff-created application resolves/creates the **applicant** account and membership; `created_by` stays the staff member |
| HTTP: staff intake invitation | new applicant email → invitation recorded in `data/outbox` with a seven-day claim link |
| HTTP route sweep (31 static internal links) | all 200 except `/docs/limitations`, which was created and rechecked |
| HTTP: applicant opens another applicant's permit API | **404** |
| HTTP: applicant opens another applicant's portal application page | **404** |
| HTTP: unauthenticated permit API | **401** |
| HTTP: login POST from a foreign Origin | **403** |
| Seed | 2 municipalities, 128 permits (127 Cedarbrook / 1 Brightwater), 30 documents / 31 versions, 221 findings (**0 without a regulation section**), 81 dispositions, 2 correction notices / 6 items, 60 inspections, 26 regulations / 30 sections, 16 rules, 2 workflows, 12 evaluation cases, 229 audit events, 45 service requests |

Commands are recorded in `TEST_RESULTS.md`.

---

## 3. What is now implemented

### Applicant portal (`/portal/*`)

- Dashboard with applications, action items, upcoming inspections, and unread updates.
- Application list and detail with plain-language status guidance, staff-confirmed findings, activity timeline, and a
  signature declaration to submit a draft.
- Multi-step apply wizard: location, project type, dynamic project questions, contact, required-document upload with
  progress, advisory pre-check, review and declaration. Drafts persist in the browser.
- Per-application documents (download), corrections (evidence links, response with revised files, and a resubmit form
  for `INCOMPLETE`), messages, and inspections (request when the permit is issued).
- Global inspections and messages indexes, and a profile page.
- Sign-up, forgot-password, and reset-password pages; the development console adapter exposes verification/reset links
  locally.

### Staff permitting workspace

- Permit list with filters, saved views, CSV export, and New application intake form. Staff intake resolves or creates
  the applicant account and queues a claim/invitation email; `created_by` stays the staff member.
- Permit detail with actions, findings, documents, corrections, messages, inspections, and audit history.
- **Review workbench**: three resizable panels, PDF.js viewer with page/zoom/rotate/search, evidence box highlight from
  normalized extracted coordinates, finding list and disposition dialog with a required reason, and a coverage panel
  that names what the pipeline did **not** examine. Document reads default to the current version; opening a finding pins
  the viewer to its recorded evidence version and offers a return to current. Run/disposition controls are hidden for
  roles without those permissions.
- **Revision comparison**: version selection, side-by-side page text, inline additions/removals, a visual PDF overlay
  with opacity and changed-text boxes, dimension-related text changes, sheet changes, and links to findings on changed
  pages. A change never resolves a correction automatically.
- Corrections composer limited to actionable confirmed findings and department-review status; the API rejects
  compliant or unreviewed findings, preflights role/status, and removes the draft if the transition fails. Reviewers can
  accept each response item with a verification note; the notice resolves only when every item is accepted, and approval
  counts only unresolved items on sent/responded notices. Disposition API records reviewer decisions and audit events.

### AI and evidence boundaries

- The review pipeline remains evidence-gated: findings without a resolvable citation and document evidence are skipped
  rather than shown as verified.
- Applicant pre-check uses the same pipeline and returns only advisory findings; it cannot approve, deny, or block
  submission.
- Coverage categories are explicit: checked, potential issue, insufficient information, not applicable, not supported,
  awaiting human verification. Structural, fire, electrical, energy, and geometry checks are labelled not supported.

### 311

- Public `/311` submission and tracking, staff queue and detail, category/department/duplicate assistance, and seeded
  demonstration requests. HTTP-verified; **not browser-verified in this pass**.

### Platform operations

- `/platform` for `platform_operator`: aggregate organizations, municipalities, users, documents, AI runs/cost, job
  queue health, and an explicit statement that contracts are manual and no billing exists.
- Platform operators cannot open tenant records without a support grant.

---

## 4. Capability matrix (conservative)

| Capability | Status | Evidence / gap |
| --- | --- | --- |
| Marketing site | Demonstration-ready | Home, product, solutions, security, about, demo, contact, limitations; no pricing or developer pages |
| Auth (password, sessions, roles) | Functional, HTTP-verified | No MFA, SSO, SAML/OIDC, or email delivery |
| Tenant isolation | Automated API + UI proof | Brightwater second tenant; permits, documents, search, CSV, staff pages, and portal pages checked in both directions |
| Applicant portal | Demonstration-ready | Browser-checked dashboard/detail, wizard submission, document upload, pre-check, correction response, and inspection request |
| Staff permit workspace | Demonstration-ready | List/detail/workbench/compare HTTP 200; workbench and overlay browser-checked |
| Document upload/processing | Functional | PDF text extraction; no OCR, no malware scan |
| Evidence-linked findings | Functional with synthetic documents | Citation and page gates; quality not measured on real data |
| Reviewer dispositions | Functional; 81 seeded | Workbench dialog not exercised in browser in this pass |
| Corrections | Functional; browser-verified cycle | Playwright drives notice → response → resubmission → resolution → approval → issuance → inspection request; 2 notices also seeded |
| Inspections | Functional (desktop) | No calendar, map, offline mode, photos, or voice notes |
| Regulations-as-code | Seeded rules only | No visual rule authoring, test cases, publishing, rollback |
| Regulatory dependency graph | **Not implemented** | Knowledge base and sections exist; relationships beyond references are absent |
| Revision comparison | Functional text + raster overlay | No geometry scaling or vector diff; uncertain differences labelled |
| AI evaluations | Partial | Synthetic 12 cases and evaluation page; no measured precision/recall on labelled holdout |
| Onboarding wizard | **Not implemented** | Admin CRUD only |
| Form builder | Implemented, unverified | `/staff/forms` exists; no published-form versioning proof |
| Workflow builder | Implemented, unverified | Graph validate/publish/test APIs and 2 templates; no parallel/escalation/simulation |
| 311 | Implemented, HTTP-verified | Not browser-verified; no map view |
| Business licensing | **Not implemented** | Marketing page labels it as available; see limitations page |
| Public records / redaction | **Not implemented** | — |
| Property intelligence / map | **Not implemented** | — |
| Forecasting / scenario / ROI | **Not implemented** | Analytics exist without forecast intervals, backtests, simulator, or ROI |
| Integrations | Catalogue + filesystem storage only | Accela, OpenGov, ArcGIS, Socrata, M365, SharePoint, Google, SMTP unverified |
| Developer API / webhooks | **Not implemented** | — |
| Commercial entitlements/billing | **Not implemented** | `/platform` aggregate console only |
| Security center / AI governance console | **Not implemented** | Settings/integrations pages only |
| Accessibility | Unverified | Semantic HTML and focus styles; no axe/manual/AT audit |
| i18n / Spanish | **Not implemented** | English strings inline |
| Dark theme | **Not implemented** | Light theme only |
| Automated tests | 35 unit tests + 7 Playwright tests | No CI, accessibility, load, or exhaustive endpoint integration tests |
| CI / deployment | **Not implemented** | Local loopback only |
| Performance evidence | **Not measured** | SQLite single writer; in-process jobs |

---

## 5. Routes

**55 pages:**

- Marketing/auth: `/`, `/product`, `/solutions/{permitting,inspections,licensing}`, `/security`, `/about`, `/demo`,
  `/contact`, `/docs/limitations`, `/login`, `/signup`, `/forgot-password`, `/reset-password`.
- Applicant: `/portal/{dashboard,apply,applications,inspections,messages,profile}` and application detail plus
  documents/corrections/messages/inspections.
- Staff: `/staff/{dashboard,my-work,permits,permits/new,permits/[id],permits/[id]/review,permits/[id]/compare,review,
  inspections,inspections/[id],requests,requests/[id],applicants,inbox,knowledge,workflows,workflows/[id],analytics,
  agents,evaluations,departments,permit-types,forms,regulations,integrations,audit,settings,help}`.
- Public service and platform: `/311`, `/platform`.

**35 API route files** under `/api/v1`: auth, permits (list/create/get/assign/transition/export, documents, findings,
review runs, pre-check, corrections, messages, inspection requests), documents (file/pages), corrections respond, search,
assistant, notifications, analytics, inspections, workflows, evaluations, service requests.

**Still missing:** developer API keys/webhooks/OpenAPI, business licensing, public records, property explorer,
forecasting/simulation/ROI, onboarding wizard, security/AI-governance centers, support grants.

---

## 6. Data status

| Table | Rows |
| --- | --- |
| municipalities / organisations | 2 / 2 |
| permits | 128 (127 Cedarbrook / 1 Brightwater) |
| documents / versions | 30 / 31 |
| findings | 221 (140 pending, 62 confirmed, 18 modified, 1 dismissed; every row has a regulation citation) |
| correction_notices / items | 2 / 6 |
| inspections | 60 |
| regulations / sections | 26 / 30 |
| compliance_rules | 16 |
| workflow_definitions | 2 |
| evaluation_cases | 12 |
| audit_events | 229 |
| service_requests / events | 45 / 182 |
| review_runs | 11 |
| users / memberships | 31 / 33 (8 Cedarbrook staff, 20 Cedarbrook applicants, 2 Brightwater demo users, 1 platform operator; the Brightwater applicant and administrator also hold Cedarbrook memberships for isolation tests) |
| tables | 70 |

The seed now produces a coherent demo: reviewed applications receive dispositions, one permit remains
`CORRECTIONS_REQUIRED` with a sent notice, one has a seeded response with all items marked `response_submitted` and is
`RESUBMITTED`, and the rest remain pending for queue work.

---

## 7. Known defects and risks

1. **The E2E suite is not in CI**: it requires a prior production build and a manually started isolated runner, and
   nothing prevents a red suite from merging.
2. **The browser lifecycle is split across two applications**: a new draft runs through intake to issuance, while
   corrections use a seeded candidate. Failure paths are not part of the browser flow.
3. **PDF viewer depends on a static worker copy** at `apps/web/public/vendor/pdf.worker.min.mjs`. It is not generated by
   the install; a clean clone must copy it or switch to a bundler-safe worker import.
4. **Review workbench evidence box** relies on extracted text coordinates; scanned pages without a text layer have no
   box and are flagged, not guessed. Evidence versions are now pinned, but a finding recorded on a superseded version is
   intentionally shown on that older copy.
5. **Revision comparison is text-first**: raster overlay does not measure geometry, detect erased vector content, or
   validate dimensions. Changed-text boxes align to extracted line boxes and can overlap or miss when the PDF has no
   useful text positions.
6. **Seed correction history is synthetic**: the seeded notice and response were written by the seed, not produced
   through the composer; the Playwright flow exercises a separately created notice end to end.
7. **Business licensing and public records remain absent** despite marketing navigation to a licensing solution page.
   The limitations page states this explicitly.
8. **No CSP/HSTS, MFA, malware scanning, or retention enforcement**; rate limits are in-memory.
9. **No lint configuration, migration tool, backup/restore drill, or load test.**
10. **Spanish localization and dark theme** are not implemented.
11. **Rollup native dependency** for Vitest was installed manually into `node_modules` on this Windows ARM64 machine;
    it is not represented in the lockfile. CI must install the correct optional dependency.
12. **Marketing claims** must continue to be checked against the limitations page; no logos, testimonials,
    certifications, or savings figures are used.

---

## 8. Recommended next sequence

1. Put typecheck, unit tests, the production build, and Playwright in CI with the E2E runner.
2. Broaden browser failure-path coverage beyond the four covered paths (upload size limits, expired sessions, broader
   forbidden staff transitions) and add a single application carried from draft through correction and issuance.
3. Build business licensing using the shared permit/workflow/document infrastructure, then public records with a real
   redaction pipeline; only then advertise them.
4. Add evaluation measurement on a labelled, authorized holdout and publish sample sizes.
5. Implement the rule authoring/publishing loop and the onboarding wizard.
6. Security hardening and independent accessibility/penetration assessment before any pilot.
