# Implementation status

**Vercel preview, 2026-12-17.** The Hobby team built commit `eecfa3a` as a protected preview of `apps/web`. A deployment-specific share link opened the home and sign-in pages in a fresh session. Synthetic account sign-in returned HTTP 500, and the preview logs recorded a read-only filesystem error. The hosted permitting lifecycle remains unverified. The [browser-local synthetic demo](https://uanirudh.github.io/civiclayer/demo.html) is available separately. [Preview dashboard](https://vercel.com/uanirudh0811-5968s-projects/tye-2026-2027/64RHz1eR9ZmZPTr2KouEfBF23MK5)

The repository has [FRAIM project configuration](../fraim/config.json), [project context](../fraim/personalized-employee/context/project_context.md), and [standing rules](../fraim/personalized-employee/rules/project_rules.md) for agent-assisted development. FRAIM runs in conversation mode with local validation commands and manual Git delivery. The smoke command checks the static showcase.

**Snapshot: 2026-12-11, after extending the Golden Dataset to sealed-assessment verification and interval reasoning.** Phase 9 is not complete; its record is
[`phase9/IMPLEMENTATION_STATUS.md`](phase9/IMPLEMENTATION_STATUS.md). This is the short, current tracker. The detailed Phase 2
record is in [`phase2/IMPLEMENTATION_STATUS.md`](phase2/IMPLEMENTATION_STATUS.md); test commands are in
[`phase2/TEST_RESULTS.md`](phase2/TEST_RESULTS.md). Phase 3 — the public GitHub Pages showcase, its browser-local
synthetic demonstration, and the deployment/launch planning documents — is recorded in
[`phase3/IMPLEMENTATION_STATUS.md`](phase3/IMPLEMENTATION_STATUS.md); it adds no server capability and changes nothing
below. Phase 4 (evidence verification, applicability reasoning, defect repair, and the audit of what is actually
built) is recorded in [`phase4/IMPLEMENTATION_STATUS.md`](phase4/IMPLEMENTATION_STATUS.md); it does not deploy anything
or change the hosted infrastructure. Phase 5 (applicability repair, reasoning traces, the regulatory compiler, review planning and uncertainty, and the deterministic evaluation harness) is recorded in
[`phase5/IMPLEMENTATION_STATUS.md`](phase5/IMPLEMENTATION_STATUS.md); it adds libraries and one schema column, does
not deploy anything, and leaves three of the six differentiators unbuilt. Phase 6 (verification before expansion: the
production build and blocked end-to-end suite were run, two test-harness defects were fixed, and recorded uncertainty
is now shown to reviewers) is recorded in [`phase6/IMPLEMENTATION_STATUS.md`](phase6/IMPLEMENTATION_STATUS.md); its
capability inventory and backlog are the current authoritative list. Phase 7 Milestone 1 (product verification: a
46-entry machine-readable capability registry, a restored lint gate, corrected schema and published counts, and a
same-origin regression test) is recorded in [`phase7/IMPLEMENTATION_STATUS.md`](phase7/IMPLEMENTATION_STATUS.md);
[`phase7/CAPABILITY_REGISTRY.json`](phase7/CAPABILITY_REGISTRY.json) is the authoritative capability list from this
point. Phase 8 (nine Washington jurisdiction profiles, a tested regulatory inheritance resolver, orchestrator tests for
the review pipeline, and the `/staff/jurisdictions` screen) is recorded in
[`phase8/IMPLEMENTATION_STATUS.md`](phase8/IMPLEMENTATION_STATUS.md). Phase 9 adds a deterministic application-completeness
engine, a stored-report API, a standalone evaluation API, and a permit-screen panel; the registry now holds 55 entries
(three of the additions are verification tooling, not product features).
Phase 12 adds an applicant readiness view to the Documents step and the pre-check, derived from the same deterministic
report without a second rule set, and a 20-case synthetic labelled benchmark. Phase 13 starts with a deterministic
architectural drawing model: sheet identity from title blocks, drawing-index entries, explicit dimensions normalised to
millimetres with the original text preserved, and stated cross-sheet references, shown in a read-only review panel. It
reads stored text layers only; it does not run OCR, measure geometry, or decide compliance. Its synthetic benchmark is
8 pages / 21 explicit length dimensions / 6 references / 8 sheet-identity labels (7 sheets identified; one page is
correctly unnumbered), and its 1.00 precision and recall are against hand-written labels, not real drawings. Slope,
pitch, and per-foot rates are counted as ignored, not parsed as lengths. Phase 14 adds a browser quality sweep over the
staff, applicant, and public routes, a two-page seeded site-plan revision with resolved references in both directions
and a tested page transition, a rotation-aware evidence highlight, a missing applicant help page, and one release
verification command. Phase 16 adds a deterministic synthetic municipal population generator, a lifecycle runner that
calls the real services in an isolated database, stored-invariant checks after every application, and a CLI. Runs of
100 and 2,000 applications completed with 0 integrity violations. They exposed and fixed six defects: review tasks left
open on a decision and on reassignment, a truncated energy-code edition, an energy rule that applied to the wrong
permit types, duplicate mismatch findings, a zero-page PDF marked ready, and applicant withdrawal blocked during review.
Phase 17 starts the neuro-symbolic reasoning layer. Every rule-based finding now stores a sealed assessment record: the
frozen rule and version, typed facts with provenance, applicability, citation snapshot and text hash, evidence pointer,
unresolved dependencies, and a pending disposition. An independent verifier re-executes the rule and checks the record;
the read model rechecks the permit, tenant, current section text, document version, and page. A reviewer panel shows
`Verified` or `Failed` and a minimal clarification plan. Three pure modules support the layer: temporal applicability and
conflict detection, bounded rule equivalence (undecidable cases reported), and minimal clarification planning. The
100-application run stored 1,927 records with 0 invalid; the 2,000-application run stored 35,421 with 0 invalid and 0
integrity violations. The reproducible 112-case experiment detected 100% of labelled defects with 0 false alarms, against
32.6% for the existing citation-and-evidence gate. It compares against that gate, not an LLM: no external model is
authorised. A verified record is not a compliance result, a legal decision, or a formal proof.
If this file and the tree disagree, the tree wins.

Phase 18 adds bounded reasoning over verified measurements. The review pipeline records a range when the same numeric
field is read on more than one sheet in one unit, with one evidence pointer per reading, and marks it `verified` only
when every reading has a document version and a page. Rules are evaluated with `evaluateRuleWithIntervals`: a range that
crosses a numeric threshold turns a decided outcome into `unable_to_determine`, while a range wholly on one side leaves
the point outcome unchanged. The sealed assessment stores the bounds and pointers and re-executes the same logic. The
bound is never invented from a tolerance, a scale, or drawing geometry. The reviewer panel now lists each recorded
range, the number of readings, and every evidence pointer, and the read model rejects a pointer to another application or
a missing page. The counterexample module remains a pure synthetic aid with no product screen. Pipeline tests cover a
straddling range, a wholly-below range, and different units that must not form a range. No measured frequency of
conflicting real drawings exists.

Phase 19 adds a pre-review plan to the review page (CL6-005). Every enabled rule is listed as ready, blocked on a
missing fact or citation, or blocked because no readable document exists, with the missing required documents and the
areas the product does not assess. The plan never reports a check as passed, and readiness comes from stored uploads and
facts only. A component test and a browser test cover it.

Phase 20 starts with the Golden Dataset and an intelligence gate. The versioned synthetic dataset (71 cases) is split into
development (25), validation (17), regression (17), and held-out (12) sets. It runs the shipped classifier, the
explicit-dimension parser, evidence-box location, two deterministic rules, sealed-assessment verification, and interval
reasoning. Assessment cases seal a record, apply one labelled defect (edited fact, unapproved or out-of-force citation,
reviewer disposition, hash tamper, missing required fact, removed evidence region, or unresolved scope), and assert the
verifier's failure code. Interval cases assert each comparison decision and the rule-level abstention on a crossing
range. `bun run benchmark:intelligence` also runs the four existing deterministic suites, records versions, per-case
latency, and end-of-run memory, and fails if any split or component is below its threshold. Tests with a deliberately
wrong expected value prove the gate fails. The result is a regression signal on hand-authored cases, not accuracy on
municipal documents. The extension run wrote
`research/results/intelligence-2026-12-11T15-16-54-841Z.json`; `verify:release` was not rerun after the extension.
Scorecard: [`BENCHMARK_SCORECARD.md`](BENCHMARK_SCORECARD.md).

Verification for this snapshot was executed on Windows 11 ARM64 with Node 24.22.3:

| Check | Result |
| --- | --- |
| `tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| `vitest run` | 391 tests in 44 files, all passing (385 before the Golden Dataset, plus 4 for it and 2 for the v2 extension) |
| `playwright test` | 20 tests passing against a fresh isolated seed and a production build (1.3 min), including the assessment-panel assertion on a deep-linked finding |
| `node scripts/verify-release.mjs` (`bun run verify:release`) | exit 0 at the 45-case snapshot: 11 executed gates passed, 0 failed, including 22 browser tests, the assessment experiment, the local deterministic evaluation (47/47), and the intelligence benchmark (45/45 golden + 47/47 deterministic); 7 checks reported as blocked or unavailable, not passed. Not rerun after the 71-case extension |
| `bun run simulate:municipality -- --applications 100 --seed 20261210` | 100 permits, 97 completed, 3 withdrawn, 24 correction notices, 367 document versions, 5 recovered processing failures, 22 expected rejections, 1,927 sealed assessment records (0 invalid), 0 integrity violations, 2,301 audit events verified, 12.79 applications/s (14.12 in an earlier run), exit 0 |
| `bun run simulate:municipality -- --applications 2000 --seed 20261210` | 2,000 permits, 1,940 completed, 60 withdrawn, 480 correction notices, 7,340 document versions, 100 recovered processing failures, 440 expected rejections, 35,421 sealed assessment records (0 invalid), 0 integrity violations, 41,832 audit events verified, 6.69 applications/s (297 s), exit 0 |
| `bun run experiment:assessment` | 112 synthetic assessment records (20 valid, 92 defective across 10 classes): candidate detected every labelled defect (100%) with 0 false alarms; the existing citation-and-evidence gate detected 32.6% (62 missed); verifier latency 0.0057 ms/record in one local process. Not an LLM comparison and not a capacity figure |
| `bun run experiment:bounds` | 504 synthetic two-reading cases: the readings disagreed in 168 (33.3%); the range abstained on all 168 and kept the point outcome on the other 336; 0 wrong refinements, 0 abstentions when readings agreed, exit 0. A wiring measurement, not extraction accuracy |
| `bun run benchmark:drawing` | 8 synthetic pages: 21/21 length dimensions, 6/6 references, 8/8 sheet-identity labels (7 sheets identified), 9/9 ratio/slope lines ignored, 1 inferred title; precision and recall 1.00 against hand-written labels |
| `bun run benchmark:intelligence` | exit 0: Golden Dataset `2026-12-11.golden-v2` 71/71 (25 development, 17 validation, 17 regression, 12 held-out) and 47/47 deterministic fixtures; classification 16/16 at 0.16 ms, dimension parsing 12/12 at 0.15 ms, evidence location 6/6 at 0.50 ms, rule outcomes 11/11 at 0.12 ms, assessment verification 10/10 at 0.49 ms, interval reasoning 16/16 at 0.02 ms; 0.195 ms mean per golden case; 78,184,448 bytes resident at end (not peak); gate passed. Synthetic cases, not real-world accuracy |
| `next build` (production) | exit 0, no warnings; `/staff/permits/[permitId]/review` 12 kB / 185 kB first load; `/portal/help` 1.87 kB / 153 kB |
| Seed | 2 fictional municipalities, 128 permits, 32 documents / 33 versions, 194 findings, 0 findings without a regulation section |

The review-uncertainty browser test now also asserts the assessment panel, a positive verified count, and a `Verified` row for
the deep-linked finding. The experiment is a release gate because it is deterministic and takes under a second; the
2,000-application simulation is not.

The Playwright lifecycle begins with an empty draft in the applicant wizard: it uploads a real PDF, runs the pre-check,
submits, and takes that application through staff intake, acceptance, department review, human approval with a reason,
and issuance as a separate human decision. A seeded candidate separately exercises correction and re-review. A second
lifecycle test follows one synthetic Brightwater permit from the draft wizard through a staff-issued cited correction,
an applicant response with a revised plan, staff resolution, approval and issuance, a passed final inspection, and
authorized closure. It verifies the closure and inspection result in the applicant portal. Four failure-path tests
cover an invalid upload, an unsigned declaration in both the UI and the API, a
role-forbidden approval, and approval blocked by pending findings; other failure paths are not covered. The review-panel
test follows the findings tab's own deep link and asserts an abstention's neutral posture, its one outstanding condition,
and the matching resolving item. The isolation
suite covers permit lists, permit detail, document files, search, CSV export, and both staff and portal pages; it is
not an exhaustive audit of every endpoint.

---

## 1. Milestones

| Milestone | Status | What exists | What is missing |
| --- | --- | --- | --- |
| **0. Research and planning** | Complete for the demo | Market, competitor, workflow, regulatory, and source-registry research; PRD; architecture; ADRs; this tracker; `AGENTS.md`; README; API, security, operations, limitations docs | Continuous refresh as the product changes |
| **1. Foundation** | Implemented for the demo | Strict TS monorepo; SQLite schema (70 tables); design tokens and UI kit; first-party auth (scrypt, hashed sessions, signup, verification, reset); roles/permissions; seed/reset scripts | Production database, queue, object storage, MFA/SSO, CI |
| **2. Core permitting** | Implemented for the demo | Full lifecycle state machine; permit list/detail/intake; assignment; staff queue; applicant portal; guarded human transitions; audit events | Bulk actions, external integrations, production-scale operations |
| **3. Document intelligence** | Functional | Private local storage; immutable versions; checksums; PDF text and bounding-box extraction; processing jobs; PDF.js viewer; revision comparison; explicit text-layer drawing model (sheets, dimensions, indexes, stated references) in the review workbench | OCR, vector geometry, vision, scale calibration, revision-aware drawing comparison, malware scanning, S3 verification |
| **4. AI and regulations** | Functional with synthetic data | Knowledge schema/FTS; 26 regulations; 16 deterministic rules; citation and evidence gates; idempotent review runs; dispositions; assistant; evaluation harness | Measured accuracy on authorised data; external-provider verification; rule authoring/publishing UI |
| **5. Review cycle** | Browser-verified for a single permit from draft through closure, plus four failure paths | Applicant wizard, upload, pre-check and submission; staff intake through approval and issuance; correction notices, applicant response with revised plans, staff resolution and re-review; final inspection request and recorded result; authorized closure visible to the applicant; drawing panel with explicit-dimension selection and announcement; a pre-review plan of ready and blocked checks; invalid upload, unsigned declaration, forbidden approval, and pending-findings block in the browser | Broader failure-path coverage; mobile/AT review |
| **6. Operations** | Partial | Dashboard KPIs/charts/queues/activity/CSV; notifications; inspections; admin settings/audit | Forecasting and ROI scenario simulation, support grants, production monitoring |
| **7. Advanced** | Partial | Workflow engine, builder, templates; agent/evaluation screens; adapter interfaces | Live integrations, webhooks, developer API, platform billing |
| **8. Quality and demo** | Partial | Reproducible fictional seed with two municipalities; 361 unit tests; 21 Playwright tests including a route-wide quality sweep; a deterministic 2,000-application lifecycle simulation with stored-invariant checks; a synthetic drawing benchmark; one release verification command; production build | Independent accessibility and security assessment, load test, public deployment of the application (Pages hosts the static showcase and the browser-local demonstration only) |
| **9. Phase 17 reasoning** | Partial | Sealed assessment records with independent re-execution for rule-based findings, a reviewer integrity panel, a minimal clarification plan, and pure temporal, equivalence, and clarification modules; a 112-case reproducible experiment | No temporal or equivalence UI, no rule-migration workflow, no external-model comparison, no authorised data; contradiction findings have no record |
| **10. Phase 18 reasoning** | Partial | Bounded-interval reasoning over verified measurements (entirely true, entirely false, overlap, insufficient, invalid) wired into the review pipeline and sealed-assessment verification; a bound comes only from located readings of the same numeric field on more than one sheet in one unit; a rule-change counterexample generator; a 648-case reproducible experiment with a 41-point soundness sample | No side-by-side page image or excerpt for the two readings, no bound-extraction accuracy or real-conflict frequency measurement, four numeric operators only, no municipal data; the counterexample module is not exposed |

---

## 2. Demonstration tenants

- **Cedarbrook** is the primary fictional tenant: 127 permits spanning the lifecycle (including one shared-applicant
  fixture), 20 applicants, 8 staff, five departments, documents, findings, dispositions, correction notices, inspections,
  and audit history.
- **Brightwater** is a deliberately small second fictional tenant: one administrator, one applicant, one
  `DEPARTMENT_REVIEW` permit, one processed site-plan PDF, one cited confirmed finding, and synthetic regulation
  `BW-DEMO-14.20`. Its seed notice says it exists only for isolation and lifecycle testing.

The Brightwater applicant also belongs to Cedarbrook and owns an issued Cedarbrook fixture permit. That shared account is
not a normal demo persona; it exists so the isolation suite can prove that an active session in one municipality cannot
read, list, search, or write into the other, even when the same user owns records in both.

The Brightwater administrator similarly holds a Cedarbrook staff membership with a Cedar-only fixture notification and
a Brightwater-only fixture notification. That pair proves the staff shell renders the active municipality's
notification, including in the server payload, while excluding the inactive one.

Both tenants are marked `is_demo = 1`, and the staff and portal layouts show the demo badge from that stored flag.
Nothing in either tenant represents a real jurisdiction, person, property, document, or law.

---

## 3. Automated tests

| Suite | Location | What it proves |
| --- | --- | --- |
| Unit (Vitest) | `apps/**/*.test.ts`, `packages/**/*.test.ts` | Lifecycle/role gates, rule evaluation, workflow validation, evidence and upload safety, 311 policy |
| Cross-tenant API/UI (Playwright) | `tests/e2e/tenant-isolation.spec.ts` | A Cedarbrook staff session cannot read or write Brightwater permits, files, search hits, or CSV rows, and vice versa; each CSV contains exactly the tenant's API total; a shared applicant with permits in both tenants cannot inspect, read, or search the inactive tenant's permit; a staff fixture with memberships in both tenants sees its active municipality's notification, including in the server HTML, and not the inactive one's; cross-tenant browser pages are 404 |
| Lifecycle (Playwright) | `tests/e2e/permit-lifecycle.spec.ts` | The existing test covers draft-to-issuance and a separate seeded correction path. The single-permit test uses a rule in the isolated test database linked to Brightwater's synthetic setback section. The browser verifies the same draft ID through submission and follows it through a reviewed finding, notice, revised attachment, resolution, issuance, final inspection, and closure. |
| Failure paths (Playwright) | `tests/e2e/failure-paths.spec.ts` | Invalid upload is rejected without a stored document; an unsigned declaration is blocked in the UI and by the API; a plan reviewer cannot approve a permit through the UI or a direct transition; approval is disabled and rejected while findings await a reviewer disposition |
| Uncertainty panel (Playwright) | `tests/e2e/review-uncertainty.spec.ts` | A finding's own deep link opens the review page with `?finding=`, and the evidence-conditions panel renders the recorded abstention, its single outstanding condition and what would resolve it |
| Drawing model (Playwright) | `tests/e2e/drawing-intelligence.spec.ts` | The review workbench opens the Drawing tab on the two-page seeded site-plan revision, shows sheet identity and an explicit dimension, selects the dimension and sees its page and label announcement, follows a stated reference to page 2 and back, checks the highlight against the stored box on the canvas, rotates the page and checks the highlight stays inside the canvas. The drawing route returns 404 across a tenant boundary. A scanned sheet and an unresolved reference are not in the browser fixture |
| Lifecycle simulation (CLI) | `scripts/simulate-municipality.ts` | A deterministic synthetic population of 100 or 2,000 applications runs through the real application, document, review, correction, inspection, and workflow services in an isolated database. After each application it checks status history, timestamps, citation and evidence ownership, review-run links, corrections, document versions and checksums, task and assignment state, workflow links, and the tenant audit chain. Both recorded runs had 0 integrity violations and 0 unexpected failures. It is synthetic, in-process, and single-writer; it is not a load test and is not part of `verify:release` |
| Product quality (Playwright) | `tests/e2e/product-quality.spec.ts` | A read-only sweep of the staff workspace (including one workflow, inspection, and service-request detail), the applicant portal (including each application sub-page), and the public pages. It fails on console errors, uncaught exceptions, same-origin 4xx/5xx assets or requests, an unexpected redirect, or document overflow at desktop width. A second pass checks applicant pages and key staff pages at 390×844. A link on every portal page pointed at a missing `/portal/help`; the page now exists. The sweep found the staff dashboard card overflow and `Card` now sets `min-w-0`. This is not a visual, screen-reader, or cross-browser review |

The E2E runner (`scripts/e2e-server.mjs`) deletes `data/e2e/`, reseeds a fresh SQLite database, and serves a
production `next start` build on loopback port 3210. Tests do not touch the normal demo database.

Not covered: every API endpoint, other upload failures (size limits, unsupported extensions), expired sessions, job
retries, screen-reader and keyboard operation, visual comparison, concurrency, and load. The lifecycle simulation now
verifies the audit chain and cross-record state on synthetic data. The
quality sweep uses Chromium only and does not click destructive or mutating controls. `.github/workflows/ci.yml` now runs
typecheck, unit tests, and the static-site check on every change; Playwright is not wired into it, so the browser suites
remain reproducible locally but are not enforced. `bun run verify:release` runs the same gates locally and prints the
external checks it cannot perform.

---

## 4. Route and capability summary

The application has the public marketing pages, auth pages, full staff workspace under `/staff`, applicant portal
under `/portal`, public 311 intake and tracking, and a platform-operator console. Route details and the conservative
capability matrix are maintained in [`phase2/IMPLEMENTATION_STATUS.md`](phase2/IMPLEMENTATION_STATUS.md).

Do not infer a capability from navigation alone. Business licensing, public records, forecasting and ROI scenario
simulation (the lifecycle simulator is test tooling), property explorer, developer API keys/webhooks, MFA/SSO, malware
scanning, retention enforcement, and formal accessibility/security certification remain absent or unverified.

---

## 5. Known limitations that still block a pilot claim

1. No authorised municipal data or measured accuracy; all documents and regulations are synthetic. The completeness
   benchmark and the 8-page drawing benchmark are hand-labelled and synthetic, so their 1.00 precision and recall are
   not real-world accuracy. The drawing benchmark has 21 dimensions and 9 ignored ratio/slope lines.
2. No independent penetration test, accessibility audit, or certification.
3. No migration tool, backup/restore drill, load test, MFA, CSP/HSTS, malware scan, or retention enforcement. CI covers
   typecheck, unit tests, and the static site, not Playwright.
4. SQLite and the in-process job runner are single-node choices; concurrency and large-document behaviour are unmeasured.
5. The browser lifecycle is split across two applications: a new draft is taken through intake to issuance, while
   correction handling uses a seeded candidate. Failure paths are not part of the browser flow.
6. Playwright requires a prior production build and a manually started runner; it is not wired into CI. The release
   verification command runs it locally but cannot enforce it on a remote pipeline.
7. PDF.js depends on the static worker asset in `apps/web/public/vendor/`; a deployment must carry it.
8. Spanish localization and a dark theme are not implemented.
9. The drawing model reads only stored text layers. It does not OCR scanned sheets, extract vector geometry, calibrate
   scale, compare drawing revisions, or measure a dimension from geometry. A page transition, a resolved reference in
   both directions, and the stored highlight box before and after rotation are browser-tested on a two-page synthetic
   revision. Keyboard, screen-reader, and independent visual review of the drawing panel were not performed, and the
   fixture does not include a scanned sheet or an unresolved reference. The rotation transform is coordinate geometry,
   not image registration; it assumes the extraction boxes belong to the unrotated page.
10. The browser quality sweep asserts observable defects on the demo data and desktop Chromium. It does not prove the
    absence of defects, cover every control or mutation, run other browsers, or replace an accessibility or security
    assessment. Release verification is a local gate, not a deployment check or a production certification.
11. The lifecycle simulation is synthetic and in-process. It constructs sessions from membership rows, so it bypasses
    HTTP cookies, origin checks, and rate limits; it uses one SQLite writer and no concurrency. Its throughput numbers
    (12.79/s at 100 applications in the latest run, 14.12/s earlier; 6.69/s at 2,000 on one local process) are developer measurements, not municipal
    capacity, and a 2,000-application run is too slow for the release gate.
12. Sealed assessment records cover rule-based findings only. Cross-document contradiction findings have no record
    because there is no rule to re-execute. A verified record is an integrity statement, not a compliance result, a legal
    decision, or a formal proof; the hash is not a signature. The experiment uses 112 synthetic records and compares
    against the repository's existing evidence gate, not an external LLM. Temporal conflict detection, rule equivalence,
    and clarification planning are pure, unit-tested modules; the first two have no API or admin screen yet, and none
    may replace, publish, or request anything without a person.

**What can truthfully be said today:** CivicLayer is a working demonstration of an evidence-first review architecture
with two isolated synthetic tenants, guarded human decisions, traceable findings, draft-to-issuance and
correction-to-issuance lifecycles that run in a browser, an explicit drawing model with a measured synthetic parsing
benchmark, a browser quality sweep over the main routes, one local release verification command, and reproducible unit
and end-to-end checks. It is not pilot-ready for real municipal decisions.
