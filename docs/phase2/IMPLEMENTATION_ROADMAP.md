# Phase 2 implementation roadmap

**Captured: 2026-12-07.** The roadmap is ordered by risk to a municipal pilot, not by demo appeal. Estimates are
person-weeks for one experienced full-stack engineer with domain support; they are planning ranges, not commitments.
Every milestone has exit criteria that require evidence, not a page count.

---

## 0. Gate: finish Phase 1 before expanding

**Update after the pilot-readiness pass:** the core screens, two-tenant isolation suite, and draft-to-issuance and
correction-to-issuance Playwright flows, and four failure-path checks now exist. The remaining gate work is broadening
failure-path coverage and putting the suite in CI. The paragraph below records the earlier capture.

Phase 2 assumes a complete, working permitting lifecycle. At the earlier capture it was not complete:

- permit list/detail/new and the review workbench are in progress;
- the applicant portal is in progress;
- 35 unit tests exist; no Playwright or integration suite;
- the seeded database has 0 reviewer dispositions and 0 correction notices;
- signup/forgot-password pages were missing;
- no browser acceptance run has been completed.

**Gate to close Phase 1 (2–4 weeks):**

1. Applicant: signup → apply → upload text-layer PDF → precheck → submit.
2. Staff: queue → permit detail → review workbench → evidence → disposition → correction notice.
3. Applicant: see notice → respond → upload revision → resubmit.
4. Staff: re-review → resolve → approve → issue.
5. Applicant: request inspection; inspector records result; lifecycle completes.
6. Audit events and dashboard metrics reflect the actual actions.
7. Cross-tenant and role tests pass; Playwright spec runs in CI; accessibility smoke pass.
8. Seed contains confirmed findings and at least two correction cycles.

Do not start Phase 2 feature work until 1–7 are true. The only exception is documentation/research already done.

---

## 1. Milestone map

| Phase 2 milestone | Status at capture | Prerequisite |
| --- | --- | --- |
| 1. Foundation verification | **Partial** — audits written, typecheck passes, tests absent | Phase 1 gate |
| 2. Intelligence upgrade | **Not started in substance** — evidence pipeline and rules exist | Phase 1 gate; evaluation data |
| 3. Municipality onboarding | **Not started** — admin screens are read-only | Configuration model; form/rule builders |
| 4. Commercial pilot readiness | **Partial** — marketing, audits, docs; no security centre, demo tour, or pilot evidence | Milestones 1–2 |
| 5. Service expansion | **In progress** — 311 assigned concurrently; licensing/records absent | Phase 1 gate; shared case model |
| 6. Predictive intelligence | **Partial** — analytics and a moving-average forecast exist; no property explorer, simulator, or ROI | Data quality; measured baselines |
| 7. Platform maturity | **Not started** — no developer API, entitlements, billing, load tests, CI | Milestones 1–5 |

---

## 2. Sequenced plan

### Step 1 — Close the lifecycle (2–4 weeks)

**Deliverables**

- Permit table with server-side filters/pagination, saved views, bulk assignment, CSV export.
- Permit workspace with tabs, timeline, documents, findings, corrections, inspections, fees, activity.
- Review workbench: PDF viewer, page navigation, zoom/rotate/fit, evidence highlight, finding list, disposition,
  correction composer, coverage panel.
- Applicant portal: dashboard, wizard with autosave, document upload with progress, precheck, submission, detail,
  corrections, resubmission, messages, inspections, profile.
- Document upload/download API with authorization, size/MIME/signature checks, checksum, job enqueue.
- Seed fix: confirmed/dismissed findings and two correction cycles.
- Fix signup/forgot/reset pages and the `resolve_corrections` contract mismatch.

**Exit criteria:** the eight Phase 1 gate items pass in a recorded browser run; no console errors; no cross-tenant
access in tests; all pages usable at 360 px and 1440 px.

### Step 2 — Test and harden the foundation (2–3 weeks)

- Fix the broken Vitest install (`@rollup/rollup-win32-arm64-msvc` missing) and add config.
- Unit suites: status transitions and role gates; rules evaluator and units; workflow validation/execution; evidence
  gates; job idempotency; formatters.
- Integration suites: auth, tenant isolation matrix, document pipeline with fixtures, correction cycle, inspection
  result immutability.
- Playwright acceptance lifecycle, including an applicant account created through the UI.
- ESLint config; CI workflow running typecheck, unit, integration, Playwright, and build.
- CSP/HSTS, secret validation, upload limits, structured logging, health endpoint.

**Exit criteria:** CI is green from a clean checkout; a deliberate cross-tenant regression fails a test; CSP report-only
shows no violations on core pages.

### Step 3 — Evidence, coverage, and evaluation (4–6 weeks)

This is the actual Phase 2 differentiator.

- **Coverage matrix** per permit and in exported reports: category, status (checked / potential issue / insufficient
  information / not applicable / not supported / awaiting human verification), checks not performed, reason.
- **Reviewer feedback capture**: original finding, disposition, correction, reason, evidence, rule version, model version.
- **Evaluation dashboard**: precision, recall, F1, citation validity, extraction accuracy, abstention, reviewer
  agreement, false negatives, cost, latency, per document category; sample sizes and intervals; holdout split.
- **Regression harness**: fixed synthetic dataset, prompt/model/rule version comparison, pass/fail thresholds.
- **Revision comparison**: text/field diff first, side-by-side viewer, change list linked to page and prior findings;
  geometry/pixel diff only after text diff is reliable.
- **AI execution log**: prompt version, retrieval sources, model, tokens, cost, validation result, actor.

**Exit criteria:** a reviewer can see what was and was not checked for any permit; the evaluation dashboard reports
precision/recall on a labelled holdout with sample size; a rule/model change is rejected if it regresses below the
baseline; no finding without a citation and evidence can be persisted.

### Step 4 — Regulatory intelligence and rules-as-code (6–10 weeks)

- Relational model for definitions, requirements, exceptions, applicability, amendments, references, supersession,
  interpretations (edges, not a graph database — see ADR-018).
- Three-column explorer with hierarchy, text, versions, effective dates, related requirements, applicable permits, and
  rules; click-through navigation.
- Rule authoring: draft, validate, test cases, human approval, publish, version, rollback, execution log; no AI
  auto-publish.
- Local amendment import with a draft state and source verification.
- At least one real jurisdiction's public code imported with permission and reviewed by counsel before any claim of
  coverage.

**Exit criteria:** a non-programmer can draft and test a rule with a citation; publishing requires approval; a superseded
section cannot be cited by a new review; the explorer distinguishes official text, staff interpretation, and AI
explanation.

### Step 5 — Onboarding and configuration (4–6 weeks)

- Onboarding wizard: organisation, jurisdiction, departments, invitations, permit types, forms, regulations, workflow,
  GIS, integrations, AI governance, test application, activation.
- Configuration packages (export/import JSON with schema version), templates, validation errors, progress.
- Form builder: field palette, canvas, conditional visibility, validation, versioning, publish, preview, accessibility
  checks, test submission; published versions immutable for in-flight applications.
- Advanced workflow: parallel reviews, dependencies, escalations, deadlines, retries, simulation report.
- Rule editor shares the same validation/publish pattern.

**Exit criteria:** a new fictional tenant can be configured without SQL; a published form version does not change an
in-flight application; a workflow simulation reports path, assignments, notifications, and deadlocks; configuration
export/import round-trips.

### Step 6 — One additional service, done properly (4–6 weeks)

Preferred: **311**, because it exercises intake, classification, routing, duplication, status, notifications, analytics,
and public communication without the legal weight of licensing or records.

- Resident submission with emergency notice, location, photo, contact, tracking ID.
- AI-assisted classification/routing/duplicate detection, clearly advisory; staff can override.
- Staff queue, map/area view (if MapLibre is wired), assignment, status, internal notes, resident updates, resolution,
  response-time analytics.
- Reuse users, notifications, audit, jobs, storage, and design system; no second backend.
- Tests for authorization, duplicate detection, and public/private fields.

**Exit criteria:** a resident submits, receives a tracking ID, staff routes and resolves, the resident sees status, and
analytics count it — all in a recorded test. Confidential notes never appear in the resident view.

Licensing and public records follow only after 311 meets its exit criteria. Public records requires redaction that
actually removes content, legal review, and a records-retention design; it is not a two-week module.

### Step 7 — Predictive and commercial (4–8 weeks)

- Property intelligence: parcel profile, historical permits, inspections, service requests, regulations, provenance,
  access controls; map with filters and text alternative.
- Forecast backtesting and error reporting; scenario simulator with transparent queueing assumptions; ROI dashboard
  separating observed metrics from modelled estimates; CSV/PDF export.
- Security centre: sessions, roles, integration permissions, AI activity, retention, audit; session revocation; access
  review export.
- AI governance console: features, providers, data restrictions, budgets, human-review requirements, logs, export.
- Developer platform: scoped API keys, rate limits, webhooks with signatures/retries/replay protection, OpenAPI, usage
  logs, sandbox.
- Commercial records: subscriptions/contracts, entitlements, usage, pilot periods, invoices (manual; no charging).

**Exit criteria:** forecasts refuse when data is insufficient and report backtest error; ROI labels modelled values;
API keys are scoped/revocable and webhooks verify signatures; no customer is charged automatically.

---

## 3. Twelve-week pilot-readiness plan (conservative)

| Weeks | Focus | Output |
| --- | --- | --- |
| 1–3 | Phase 1 closure: permits, workbench, portal, seed, auth pages | Recorded lifecycle; Playwright spec |
| 4–5 | Test foundation and CI; security headers; upload hardening | Green CI; cross-tenant suite; CSP report-only |
| 6–7 | Coverage matrix; feedback capture; evaluation dashboard | Precision/recall with sample size; coverage export |
| 8 | Revision comparison (text/field diff) | Side-by-side diff linked to findings |
| 9 | Security/accessibility pass; VPAT-style draft; pen-test prep | Findings list; fixes for high/medium |
| 10 | Pilot package, procurement Q&A, demo tour | Documents; guided demo |
| 11 | Shadow-mode dry run on synthetic cases; calibration | Measured reviewer time and false negatives |
| 12 | Readiness review; fix blockers; decide go/no-go | Signed checklist; conservative matrix |

This plan assumes no external blockers (sandbox credentials, legal review, design partner data). If those are absent,
the date moves; do not compress testing.

---

## 4. Dependencies and risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Core surfaces slip | Everything else is premature | Freeze new scope; finish lifecycle first |
| Test runner broken | No regression signal | Fix optional dependency in Step 2 before claiming tests |
| No representative data | Evaluation is synthetic only | Label clearly; seek authorized historical sets |
| No sandbox integrations | Integration claims unverified | Keep adapters labelled; pursue one sandbox |
| Accessibility/security evidence absent | Procurement disqualification | Budget independent audit before pilot |
| Incumbent bundling | Commercial pressure | Integrate; emphasize evidence/coverage/audit |
| Rule maintenance burden | Margin erosion | Rule authoring, templates, versioning, tests |
| Single-writer SQLite | Pilot concurrency limits | Measure; plan Postgres before multi-tenant scale |
| Documentation drift | Loss of trust | Refresh status at each milestone; one source of truth |

---

## 5. Explicitly out of scope for Phase 2

- Autonomous permit decisions.
- OCR/geometry-based structural, fire, electrical, or accessibility certification.
- A production PostgreSQL/Redis/FastAPI deployment within this environment.
- Public hosting, real municipal data, contracts, or bids.
- Full 311/licensing/records/code-enforcement suites.
- Multilingual legal notices without professional translation and review.

These are deliberate exclusions, not forgotten features.
