# Phase 9 — implementation status

**Snapshot: 2026-12-09. Milestone 1 (consolidation) plus the first vertical slice of Milestone 2 (independent product
offerings).** Phase 9 is **not complete**. This document records only what changed after the Phase 8 baseline and what
was measured. The authoritative capability list remains
[`phase7/CAPABILITY_REGISTRY.json`](../phase7/CAPABILITY_REGISTRY.json).

Starting state: repository at commit `ffb33ce`, clean tree, Phase 8 Milestones 1–2 recorded, no hosted deployment, no
authorised municipal data, `AI_PROVIDER=local`. The changes in this document are committed as `5bc9450` (25 files).

Everything below ran on Windows 11 ARM64 with Node 24.22.3 against this working tree.

---

## 1. What was built

### 1.1 A deterministic application-completeness engine

`packages/rules-engine/src/completeness.ts` (new) evaluates one submission against one administrator-controlled
configuration. It is pure, synchronous, and has no model call, clock, I/O, or code evaluation.

It reports:

- missing required fields;
- missing required documents, with alternatives (`site_plan` or `floor_plan`);
- documents that exist but have not finished processing;
- documents for which only a superseded version is on file;
- answers outside a configured set of accepted values;
- conditional requirements whose controlling answer is absent (undetermined, not silently dropped);
- application-versus-document disagreements, with both values preserved and no automatic winner;
- comparisons that could not run because one side, or a compatible unit, was absent;
- requirements outside their effective window;
- configuration defects (duplicate keys, empty conditions, document requirements with no category);
- every requirement's source and version, plus explicit unsupported checks.

The result carries a deterministic `fnv1a64` fingerprint over the configuration and snapshot. It is explicitly **not** a
security hash and **not** a compliance result. The report always states that a person must confirm document content.

Tests: `packages/rules-engine/src/completeness.test.ts`, 36 tests. They cover complete and incomplete submissions,
optional fields, alternatives, unprocessed, failed, and superseded documents, explicit-false versus unknown
conditions, numeric conditions stored as text, compound conditions, accepted values, effective windows (including the
start date), numeric tolerance, unit normalisation, disagreement, duplicate document facts, non-comparison, empty and
other configuration defects, unsupported checks, source listing, and fingerprint stability.

An independent audit reproduced three paths that could produce a wrong or misleading result. All three are fixed and
covered by tests:

1. Duplicate extracted facts for the same key were resolved by row order. They are now grouped; differing values become
   a recorded disagreement, and identical values are accepted.
2. Numeric `equals` / `not_equals` / `in` conditions compared values as text, so an answer stored as `"2.0"` did not
   match the number `2` and a conditional requirement could be dropped. Numeric conditions now compare numerically.
3. A stored report remained green after an answer or document changed. The stored fingerprint is now compared with a
   fresh evaluation on render; a mismatch marks the report out of date and suppresses the clean badge.

A second audit found three more defects, also fixed and tested: the fingerprint depended on fact and document row order
(now sorted canonically), a failed document appeared as "Processing" in the overview checklist (now a danger state), and
the standalone endpoint's note said nothing was stored although it writes an audit event (now stated precisely). The
panel also shows a recent-check history from the stored summary columns. A third review found that the overview checklist
chose one document per category while the engine accepts any current ready version, and that the fingerprint sort used
host-locale comparison. The checklist now reduces every document in a category with a tested helper, failed documents
show a danger state, and all fingerprint sorting uses code-unit order. The standalone note also now says that identical
results require the same payload and `asOf`.

### 1.2 Stored checks with idempotency

`packages/database/src/schema.ts` adds `completeness_checks` (schema version 5) with a unique `(permit_id, fingerprint)`
constraint. A repeat of unchanged input returns the stored row and does not write a second one. Every new row writes one
audit event, `completeness.checked`, with counts only — never document content.

`apps/web/lib/completeness.ts` assembles the configuration from the tenant's own permit type:

- required fields from `form_schema_json`, including an administrator-authored `requiredWhen` condition;
- required documents from `required_documents_json`;
- consistency checks only for numeric fields the PDF extractor can produce;
- units normalised so `sq ft`, `sqft`, and `SF` compare, while `ft` and `m` never do;
- a configuration fingerprint used as the version, because the current schema has no administrator version history.

Tests: `apps/web/lib/completeness.test.ts`, 10 tests on a real in-memory SQLite schema. They cover a complete report,
audit recording, cached repeat, a changed answer producing a second report while preserving the first, unprocessed
documents, conditional requirements, latest-report selection, tenant isolation, stale-report detection, the recent
check summary, and the invariant that the permit status and findings are unchanged.

### 1.3 Two HTTP surfaces

| Method | Path | Behaviour |
| --- | --- | --- |
| GET | `/api/v1/permits/:id/completeness` | Session-scoped latest stored report for one permit |
| POST | `/api/v1/permits/:id/completeness` | Evaluates the stored permit, persists idempotently, returns the report |
| POST | `/api/v1/completeness/evaluate` | Standalone synthetic evaluation; no report or permit is stored, one audit event records counts |

Both POST handlers call `assertSameOrigin`, apply a rate limit, and resolve the tenant from the session only. The
standalone endpoint requires `permit.read.all`, accepts no tenant identifier and no requirement set, and returns a
404 for a permit type that is not configured in the caller's municipality. It records one audit event with counts and
no document content, which is basic usage tracking but not a billing meter or per-client quota. It is the reusable
completeness capability for an integration, without requiring a permit to exist in CivicLayer first.

### 1.4 A working staff surface

`/staff/permits/:id?tab=completeness` renders the latest report: outcome, requirements met, missing fields and documents,
invalid values, undetermined requirements, inconsistencies, unperformed comparisons, requirements not in force,
configuration defects, source references, unsupported checks, the human-verification list, and the disclaimer. A
"Run completeness check" client action posts to the route and refreshes the server data. The permit header shows a
completeness badge when the outcome is not clean. Auditors can read a stored result but cannot run a new one.

---

## 2. The ten highest-value improvements identified

| # | Improvement | State after this session | Why it is ranked here |
| --- | --- | --- | --- |
| 1 | Deterministic completeness engine, API, persistence, and staff panel | **Done** | Smallest independently measurable municipal capability; no model dependency |
| 2 | Applicant pre-submission use of the completeness report in the apply wizard | **Partial** — the pre-check step shows a readiness view from the same engine; the Documents step still reads the permit type's list directly | Intake value reaches residents only when the whole wizard uses it |
| 3 | Persist jurisdiction regulatory packages and make them administrator-editable | Not started | Prerequisite for real regulatory coverage and configuration compilation |
| 4 | Wire `evaluateResolvedRequirement` into the review pipeline behind a per-tenant switch, with a full-versus-resolved equivalence test | Not started | Required before inherited requirements can affect any finding |
| 5 | Jurisdiction configuration compiler with cross-reference validation | Not started | Reduces per-customer engineering and prevents invalid activation |
| 6 | Review reproducibility package (document versions, configuration, rule/model versions, dispositions) | Not started | Needed for audit and independent evaluation |
| 7 | Intelligence-overlay import/export with an explicit system of record | Not started | Lets a municipality use CivicLayer without replacing its current system |
| 8 | Role-specific navigation and default views | Not started | Every role currently sees the full administrative surface |
| 9 | Commercial capability registry and website generated from verified capabilities | Not started | Prevents marketing claims that the tree cannot support |
| 10 | Authorisation sweep and permanent regression tests for every mutating endpoint | **Partial** — the new endpoints are session-scoped, tenant-checked, and covered by three browser/API tests; no full sweep exists | Security outranks new capability |

---

## 3. What this does not establish

- No municipality, dataset, customer, partner, or pilot exists. Every permit and regulation remains synthetic.
- No deployment occurred. The two API routes and the panel are verified only on loopback against an isolated seeded
  database.
- No OCR, CAD/IFC, vision model, or hosted model was added. Completeness is a presence and consistency check; it does
  not read drawing geometry.
- The completeness report cannot distinguish a correct document from an irrelevant one, and it says so.
- The configuration has no administrative version history. The fingerprint identifies the exact fields and documents
  used, but a person cannot yet diff two published configurations.
- The standalone endpoint is session-cookie authenticated. There is still no API key, OAuth client, developer sandbox
  account, or usage meter.
- No commercial website, pilot proposal generator, product tour, visual regression test, accessibility audit, load
  test, security assessment, or competitive research was completed.
- Phase 9 Milestones 2–8 remain largely unstarted: Review product onboarding, overlay, configuration compiler and
  laboratory, regulatory impact analysis, evidence ledger, reproducibility, processing strategy selection, selective
  reasoning, fact verification service, requirement-to-evidence matching, clarification workflows, cross-document
  checks, incremental review, model routing and experimentation, regression corpus, feedback learning, unified tasks,
  workflow simulator, process optimisation, service levels, management assistant, forecasting, integration studio and
  SDK, repeatable onboarding, role experiences, reviewer/applicant polish, product tour, demonstrations, commercial
  site, pilot materials, readiness checks, security and data-lifecycle work, deployment reliability, cost model, scale
  testing, and the innovation programme.

## 4. Exact verification

| Check | Command | Result |
| --- | --- | --- |
| Lint | `bun run lint` | exit 0, no warnings |
| Typecheck | `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| Unit and component | `node ./node_modules/vitest/vitest.mjs run` | **218 passed in 23 files** |
| Production build | `bun run build` | exit 0; `/staff/permits/[permitId]` 4.82 kB, 178 kB first load |
| Browser and API | `./node_modules/.bin/playwright test` | **11 passed in 26.5 s** against a fresh isolated seed and a production build |

The browser suite includes three new checks: the panel runs, returns a specific non-clean outcome with a reason, serves
the stored report through GET, and a repeat is cached; the standalone endpoint accepts a synthetic snapshot and
persists nothing; and the endpoint returns 404 for another tenant's permit type and 403 for an applicant. The permit
overview checklist now treats only a current, processed version as ready, matching the engine.

## 5. Highest-priority next work

1. Use the completeness report in the applicant wizard before submission, with a plain-language explanation and a
   manual path that is never blocked by uncertain output. **Partially done in Phase 12:** the Documents step and the
   pre-check show the readiness view, and the Documents step's hard gate still uses the separate checklist.
2. Persist jurisdiction packages and expose an administrator editor, preserving the illustrative label.
3. Wire inherited requirements into the review pipeline behind a per-tenant switch, using the full-versus-resolved
   equivalence test as the gate.
4. Add configuration version history and a diff so a published change can be reviewed before activation.
5. Add a developer sandbox identity and a documented, rate-limited API-key path for the standalone capability.

---

## 6. Phase 12 continuation — applicant submission readiness

Added on 2026-12-09 after the Phase 9 slice. This section records only the delta.

### 6.1 What changed

- `packages/rules-engine/src/readiness.ts` maps one completeness report to an applicant view with six states: ready,
  missing information, needs clarification, manual verification, unsupported check, and configuration problem. The
  mapping adds no rule and calls no model. It cannot change the completeness outcome.
- `apps/web/lib/readiness.ts` evaluates the stored permit with the existing configuration and snapshot. It writes no
  report and no audit event. A configuration that cannot be parsed returns a configuration-problem view instead of an
  error page.
- `GET /api/v1/permits/:id/precheck` returns only `readiness`. It does not drain jobs, run the regulatory review, store
  a report, or write an audit event. It lets the Documents step show the view before its required-document gate.
- `POST /api/v1/permits/:id/precheck` now returns `readiness` in both response paths: the early "no processed document"
  path and the full regulatory path. The applicant sees missing fields and documents before any file has processed.
- The apply wizard renders the readiness panel on the Documents step and above the regulatory findings. It lists the
  source configuration for each item and states that the check is not an approval. The panel never disables Continue,
  Skip for now, or Submit.
- A 20-case synthetic benchmark in `packages/rules-engine/src/completeness-benchmark.test.ts` labels 16 gaps in advance
  and reports detection precision and recall. The measured result is 1.00 / 1.00. This measures the implementation
  against hand-written labels, not municipal accuracy.

### 6.2 Verified and unverified

Verified by tests: the mapping states, the readiness-only read, the pre-check payload, the configuration-problem
fallback for both malformed configuration fields, four missing documents with no processed file, zero persistence from
the applicant check, and a 404 for another tenant's applicant. A browser test
creates a Cedarbrook draft, reaches the Documents step with no upload, sees the four missing documents before the
required-document gate, and uses “Skip for now” to reach the pre-check. The lifecycle browser test opens the wizard,
uploads a plan, runs the pre-check, and sees the readiness panel report “Ready to submit” without calling it an approval.

Not verified: no applicant has used the flow. Keyboard and screen-reader behaviour of the panel was not tested. The
benchmark is synthetic and small. The Documents step's hard gate still reads `required_documents_json` separately,
although the readiness view now appears there. There is still no configuration version history, machine identity, or
real municipal checklist.

### 6.3 Tests at the end of this continuation

| Check | Result |
| --- | --- |
| Lint | exit 0 |
| Typecheck | exit 0 |
| Unit and component | **229 passed in 25 files** |
| Production build | exit 0; `/portal/apply` 9.16 kB, 179 kB first load |
| Browser and API | **13 passed in 29.4 s** |

---

## 7. Phase 13 continuation — explicit architectural drawing model

Added on 2026-12-09. This section records only the delta. It is a text-layer model, not OCR or geometry extraction.

### 7.1 What changed

- `packages/document-intelligence/src/drawing/dimensions.ts` parses explicit architectural dimensions: feet and inches
  with fractions, decimal feet, inches with OCR quote variants, metric values, and dual-unit annotations. It normalises
  the canonical value to millimetres and preserves the raw text, label, system, alternates, and page box. It rejects bare
  numbers, scale ratios, bearings, areas, and unlabelled pairs, and exposes the rejection reason.
- `packages/document-intelligence/src/drawing/model.ts` builds a deterministic sheet model from page text and boxes:
  title-block identity, drawing-index entries, measurements, rejected values, explicit sheet/detail/section/elevation
  references, relationships, warnings, and stats. A missing sheet title can come from a unique index entry and is marked
  `index_inferred`; unresolved references stay unresolved. The model echoes the stored document and version IDs and
  marks every object `verificationStatus: "unverified"`.
- `packages/document-intelligence/src/drawing/benchmark.ts` and `benchmark-fixtures.ts` measure the parser against eight
  hand-labelled synthetic pages. `scripts/drawing-benchmark.ts` and the `benchmark:drawing` package script expose it.
- `GET /api/v1/documents/:id/drawing` returns the model for one stored version, with `documentId` and `versionId` in
  the response. A page without a native text layer contributes no text or boxes, so stored text cannot be relabelled as
  native. It is session-scoped, checks permit access, and is read-only: no model call, no write, no audit event, no
  status change.
- `apps/web/components/review/drawing-intelligence-panel.tsx` adds a Drawing tab to the review workbench. It shows sheet
  identity, statistics, measurements, references, index entries, rejected values, and warnings. Selecting a measurement
  asks the viewer to open its source page and highlight its stored box; selecting a resolved reference asks the viewer
  to open the target sheet. At the time of this slice the browser fixture was one page with no references; Phase 14
  replaced it with a two-page revision and proved the page change and reference navigation (section 8).
- Automated coverage: 19 dimension-parser tests, 8 drawing-model tests including the benchmark, 3 generated-PDF tests
  through the real extractor, and 2 Playwright tests for the panel and a cross-tenant 404.

### 7.2 Measured result

```json
{"dataset":"synthetic-hand-labelled-v1","pages":8,"measurements":{"expected":21,"extracted":21,"matched":21,"precision":1,"recall":1},"references":{"expected":6,"extracted":6,"matched":6,"precision":1,"recall":1,"unresolved":0},"sheets":{"expected":8,"matched":8,"accuracy":1},"titlesFromIndex":{"expected":1,"matched":1},"ocrTextMeasurements":{"expected":2,"matched":2},"rejectedMeasurements":0,"ignoredRatioLines":{"expected":9,"actual":9,"matched":true},"contradictions":0,"indexEntries":6,"limitations":"Eight synthetic pages written by the repository authors. It measures this parser against its own labels and is not evidence of real-world drawing accuracy."}
```

The benchmark measures the parser against labels written by the same authors. It is regression evidence, not municipal
accuracy. `ocrTextMeasurements` means dimension strings with OCR-like quote variants in the text layer; no OCR was run.
The `sheets` figure counts page labels, including one page that is correctly unnumbered; `stats.sheetsIdentified` is 7 of
8. The 9 ignored ratio/slope lines are scale notes, the roof pitch, and the per-foot slope; none became a length.

### 7.3 Verified and unverified

Verified: every dimension format above, boundary and invalid formats, dual-unit disagreement preservation, rejection
reasons, slope/pitch/per-foot exclusion counted as ignored, sheet identity from a title block and from the index,
explicit references, unresolved targets, deterministic output, the generated-PDF path, the API's tenant boundary, and
the panel's sheet/dimension rendering and selection announcement in Chromium.

Not verified: no authorised or real drawing set was parsed. Scanned sheets are not read. No vector geometry, symbol or
room recognition, scale calibration, or revision-aware drawing comparison exists. Keyboard and screen-reader behaviour
of the panel was not tested, and the highlight overlay was not visually reviewed. At the time of this slice the browser
fixture was one page with no references; Phase 14 added the two-page transition and rotation coverage in section 8. The
benchmark is eight synthetic pages. No professional engineering or code-compliance conclusion is made or implied.

### 7.4 Next work

- Measure the parser on an authorised plan set and record precision and recall per drawing type.
- Add OCR and vector extraction with per-object provenance, keeping native text as the preferred source.

## 8. Phase 14 continuation — browser quality and drawing navigation

The Phase 13 slice left the drawing panel's page transition and reference navigation unproven, and most routes had no
browser test. This continuation adds:

- A two-page seeded site-plan revision for `permit_011`: page 1 is the revised plan (A1.0) and page 2 is the revision
  log (A1.1). Each page states an explicit `SEE SHEET` reference to the other, so the model resolves both directions.
- `apps/web/lib/evidence-box.ts` rotates an evidence box for 0/90/180/270 degrees. The PDF viewer applies it only at
  render time, so the stored box is unchanged. Six unit tests cover the transform and a browser test checks the layout.
- Three drawing browser tests now cover: the panel and dimension announcement; the forward and back reference
  transition with the stored highlight box checked against the canvas before and after a quarter turn; and a
  cross-tenant 404.
- `tests/e2e/product-quality.spec.ts` sweeps the staff workspace (including one workflow, inspection, and service-request
  detail), the applicant portal (including every application sub-page), and the public pages. It records console errors,
  uncaught exceptions, same-origin 4xx/5xx responses, unexpected redirects, and horizontal overflow. A second pass checks
  applicant pages and key staff pages at 390×844.
- The sweep found a sidebar link to a missing `/portal/help` page on every portal route, and a staff-dashboard card that
  made the document 125px wider than a 390px viewport. The help page now exists and `Card` sets `min-w-0`.
- `scripts/verify-release.mjs` and `bun run verify:release` run the environment check, lint, typecheck, unit tests,
  production build, browser tests, drawing benchmark, the local deterministic evaluation (47 cases), and the static
  showcase. Checks that cannot run are printed as BLOCKED or SKIPPED and never counted as passes.

Updated counts: 265 unit tests in 29 files; 20 Playwright tests. The release command exited 0 with 9 gates passed,
0 failed, and 7 checks reported as unavailable.

Still not verified: an authorised plan set, OCR or vector extraction, keyboard and screen-reader operation, an
independent visual or accessibility audit, other browsers, a hosted deployment, external model evaluation, load testing,
and CI enforcement of the browser suite. The sweep observes the synthetic demo; it does not prove the absence of defects.
- Use the drawing model in revision comparison and fact reconciliation before extending its scope.
- Complete the regulatory applicability and exception work that Phase 13's Milestone 3 still requires.
