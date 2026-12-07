# Phase 2 product audit

**Captured: 2026-12-07.** This audit is based on the working tree at capture time, a read-only query of the seeded
SQLite database, and a full TypeScript check. No browser session was started for this document because the parent agent
was actively completing the permit and applicant surfaces on the same tree. Where a route is described as "in progress",
it means the file was not present at capture and another agent was assigned to it — not that it is known to work.

The repository's own rules apply to this audit: a file existing is not proof a flow works; an untested integration is
not a working integration; AI cannot make a legal decision.

**Post-capture update (current state):** this document is a historical capture from before the portal, workbench, and
revision comparison were finished. Those surfaces are now present and spot-checked, the seed has 81 dispositions and 2
correction notices, correction item resolution is implemented, a second fictional tenant and Playwright isolation suite
exist, and the test suite has 35 passing unit tests plus 7 Playwright tests. The
authoritative file-by-file status is [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md); where this audit says a route
is absent, in progress, or unseeded, treat that as capture-time context rather than current truth. The classification and
remaining gaps below are still useful, but they must be read alongside the current status document.

---

## 1. Snapshot

| Measure | Value |
| --- | --- |
| Application routes present (pages + API) | 54 at initial capture (31 pages, 23 route handlers); 57+ after 311 landed |
| Database tables | 67 |
| Seeded permits | 126 |
| Seeded documents / versions | 29 / 30 |
| Seeded findings | 214 (193 pending, non-superseded) |
| Findings with a reviewer disposition | 0 |
| Seeded correction notices | 0 |
| Seeded inspections | 61 |
| Regulations / deterministic rules | 25 / 16 |
| Workflow definitions | 2 |
| Evaluation cases | 12 |
| Audit events | 83 |
| Automated test files | 0 |
| Type check | `tsc -p apps/web/tsconfig.json --noEmit` exited 0 at capture |

The zero disposition / zero correction-notice result is a **material demo gap**, not a UI bug: the seeded review
candidates have pending findings, but the seed's disposition and correction-notice block did not produce rows in this
database. The reviewer workflow can still be exercised manually, but no correction notice is visible in the seeded demo
until a reviewer confirms findings and a notice is created. This must be fixed or the demo narrative ("multiple correction
cycles") is false.

---

## 2. Classification method

Each area is labelled with one of:

- **Verified** — exercised against the running application or a direct, repeatable command during this phase.
- **Functional, incomplete** — real implementation with known missing pieces.
- **Implemented, unverified** — code exists but was not exercised; treat as unproven.
- **Demonstration only** — works on synthetic data with no production-grade guarantees.
- **In progress** — being implemented concurrently; not assessed.
- **Broken** — known defect observed.
- **Not implemented** — no implementation.

No area reaches "production validated". Nothing in this repository has been independently security-tested, accessibility-
tested, or evaluated on real municipal data.

---

## 3. Capability audit

### 3.1 Marketing website — demonstration only (content verified by its author)

Routes present: `/`, `/product`, `/solutions/permitting`, `/solutions/inspections`, `/solutions/licensing`, `/security`,
`/about`, `/demo`, `/contact`.

The site uses original copy, the product's design tokens, and a static staff-dashboard illustration labelled as
illustrative. It avoids fabricated logos, testimonials, certifications, customer counts, and performance claims, and
labels licensing as roadmap. The demo/contact forms are explicitly non-submitting previews; no lead is captured, which is
a commercial gap (a real inquiry path is required before outreach).

**Gaps:** no pricing page, no integration or developer pages, no pilot page, no resources/blog, no analytics, no consent
or privacy notice, no accessible document downloads, no CRM/email capture. The Phase 2 positioning ("intelligence
infrastructure for modern government") is not yet reflected across the site.

### 3.2 Authentication and tenancy — functional, partially verified

Implemented: email/password sign-in, self-service applicant signup API, email-verification and password-reset APIs,
HTTP-only session cookie, scrypt hashes, SHA-256 token hashes, role/permission matrix for eight roles, session
revocation on password reset, origin checks on mutations, rate limits on auth and expensive endpoints.

Verified at capture: TypeScript compiles; the database contains users, memberships, sessions, and audit events; session
resolution joins membership and municipality rather than trusting a cookie payload.

**Gaps:** signup, forgot-password, and reset **pages** were missing at capture (login linked to 404s); no MFA, OIDC,
SAML, SCIM, device/session management UI, invitation flow, or support-access grant. Email delivery is console-only.
No automated cross-tenant test exists.

### 3.3 Staff shell and dashboard — functional, partially verified

Implemented: collapsible sidebar, command palette (`⌘K`), notification menu, assistant drawer, role-filtered navigation,
computed KPIs, submission/decision chart, departmental queue, priority list, recent audit activity, AI attention queue,
correction categories, stage bottlenecks, upcoming inspections, CSV export. Metrics come from SQL, not random numbers.

**Verified earlier in Phase 1:** login and `/staff/dashboard` returned 200 with seeded data. At Phase 2 capture the
development server was not running, so the page was not re-exercised.

**Gaps:** KPI comparison fields for open/awaiting/overdue are not computed against a previous period (only the median is);
no saved dashboard views; chart series colours are literal hex values rather than tokens; date range offers 7/30/90 only;
no per-department scoping for managers.

### 3.4 Permit list, detail, and review workbench — in progress

At capture, `/staff/permits`, `/staff/permits/[id]`, `/staff/permits/new`, and `/staff/permits/[id]/review` were not
present. API routes for list/create/get/assign/transition/export had been added, and a permit query layer existed.

The design requirement — a dense operational table, a ten-tab permit workspace, and a three-panel document review
workbench with PDF rendering, finding-to-coordinate navigation, disposition controls, and correction composition — is
the core of the product. Until it ships and is exercised, CivicLayer cannot be called a working permitting product.

**Must be true before calling this complete:** server-side filters and pagination; saved views; authorised bulk actions;
permit timeline; document versions; evidence highlight at the correct page/box; reviewer disposition with reasoning;
correction notice creation and sending; no fabricated coordinates; accessible text alternative for the drawing.

### 3.5 Document processing — implementation is real, coverage is narrow

Implemented: PDF text extraction with per-page geometry and normalized text boxes; text-layer detection; classification;
evidence-linked field extraction; signatures for PDF/PNG/JPEG; immutable versions and checksums; async processing job;
failure records.

**Not implemented:** OCR, vector geometry extraction, region segmentation, symbol classification, table extraction,
sheet-index reasoning, CAD/BIM, malware scanning, PDF.js viewer, annotations, revision comparison, signed upload/download.
Scanned drawings abstain, correctly, but that means many real plan sets are unsupported.

The extraction is a single TypeScript parser, not PyMuPDF/Tesseract/OpenCV. Any claim of "architectural drawing
intelligence" must be limited to text-layer extraction, simple dimension/field parsing, and evidence location.

### 3.6 AI review and evidence gates — the strongest implemented idea, weakest in evaluation evidence

Implemented: deterministic rules with units and limits; applicable-section retrieval; citation gate; evidence existence
checks; numeric-consistency checks; superseded-pending findings on re-run while preserving confirmed findings; reviewer
dispositions; prompt-injection detection; assistant abstention; evaluation harness with 12 synthetic cases.

**Not implemented / weak:** no agent orchestration or per-agent permissions; no model routing; no enforced cost or token
budgets; no coverage matrix; no reviewer-feedback dataset; no precision/recall reporting on representative data; no
regression gate in CI; no OCR-dependent checks; no drawing geometry analysis. The default local provider is extractive and
cannot reason generatively, so "AI analysis" in the demo is rule-driven plus extractive quoting.

**Critical data issue:** all 214 findings are pending and no correction notices exist in the seeded database. The
dashboard's reviewer-agreement metric therefore has no denominator, and the correction workflow has no seeded example.

### 3.7 Knowledge base and regulations — functional, read-only

Implemented: regulations with versions, sections, authority level, status, source metadata; FTS5 plus lexical-vector
hybrid retrieval; knowledge page with search, filters, sections, sources, and rule library; assistant citations.

**Gaps:** no regulation ingestion UI (upload/import stays in seed), no approval workflow, no structured definitions/
exceptions/relationships, no dependency graph, no code-edition comparison, no local-amendment model beyond free text, no
rule authoring/validation/testing/publishing UI, no rollback, no execution logs. Phase 2's regulatory intelligence engine
is **not started** in substance; the read-only explorer and rules library are a foundation.

### 3.8 Corrections and resubmission — backend partial, UI in progress

Data model and service logic exist for notices, items, responses, resubmission, re-review, and approval preconditions.
At capture, no correction notices had been seeded, and the portal and notice composer were not present. The approval
guard (pending findings must be dispositioned) is implemented in the permit service.

**Gaps:** item-level resolution UI, grouping by department, linking items to document regions, notice PDF/email export,
revision comparison, applicant response package upload, automatic re-check after resubmission, and an end-to-end test.

### 3.9 Inspections — implemented and partially verified by its author

Routes: `/staff/inspections`, `/staff/inspections/[id]`; APIs for request and result. Results are role-gated, tenant-
scoped, audited, append-only, and cannot overwrite a final result without administrator authority. The UI is a desktop
list/detail, not a mobile inspector workspace.

**Gaps:** no calendar, map, offline drafts, photo upload, checklists persisted per template, reinspection workflow,
applicant notifications beyond the DB, voice notes, or route scheduling. AI does not touch inspection results.

### 3.10 Analytics and forecasting — implemented, methodology limited

Implemented: KPIs, stage durations, department queues, reviewer workload, AI reliability, correction categories,
submission series, a 3-month moving-average forecast with a variance-based interval, and CSV export.

**Gaps:** no backtesting or error tracking, no seasonal model, no scenario simulator, no ROI dashboard, no configurable
loaded labour costs, no statistical significance, no forecast data-sufficiency guard beyond an empty window, no
permission-scoped reviewer filters. Forecast is explicitly labelled a baseline, which is correct.

### 3.11 Workflow builder — functional, unverified at capture

Implemented: React Flow canvas, palette, configuration panel, save draft/validate/test/publish APIs, server-side
revalidation, mandatory human-approval node on publish, immutable published versions, dry-run execution logged.

**Gaps:** no parallel branches/dependencies/escalations/deadlines/retries/compensating actions in the executor; no
simulation report of assignments/notifications/deadlocks; no template gallery beyond two seed templates; execution is not
yet triggered by real permit events (the review job is separate). It is a real editor, not a complete BPM engine.

### 3.12 Administration — functional read-only

Departments, permit types, forms (read-only schema), regulations, integrations catalogue, audit log with chain
verification, settings, help. The integrations page distinguishes available, unverified, interface-only, and not
configured, which is the right pattern.

**Gaps:** no editable configuration, user/role management, invitations, onboarding wizard, configuration packages, form
builder, rule editor, AI governance console, security centre, or billing/entitlements.

### 3.13 Applicant portal — in progress

No `/portal/*` routes existed at capture. Phase 1 acceptance requires account creation, application wizard with autosave,
document upload, precheck, submission, status, corrections, resubmission, messages, inspections, and profile. This is the
largest remaining Phase 1 gap and a prerequisite for any pilot.

### 3.14 Additional municipal services — 311 landed, unverified; the rest absent

A 311 module landed after the initial capture: resident page, staff queue and detail, API routes, schema tables, 47 seeded
requests, and 187 events. It was not browser-tested, authorization-tested, duplicate-tested, or accessibility-tested for
this audit. Business licensing, public records, code enforcement, planning, and a GIS property explorer remain absent.
Marketing labels licensing as roadmap, which is honest. Phase 2's "at least one additional service" requirement is
**closer but not verified**; do not call 311 complete until its tests and browser flow exist.

### 3.15 Platform console, developer platform, commercial infrastructure — not implemented

No `/platform` route, tenant provisioning, support grants, API keys, webhooks, OpenAPI document, usage metering,
subscriptions, invoices, or contract records. The `support.access` permission exists without a grant model, so the
platform-operator restriction is enforced only by `ensurePermitAccess`, not by an auditable grant.

### 3.16 Accessibility and internationalisation — intent only

The UI kit uses semantic HTML in places, focus-visible styles, skip links, labelled forms, text status badges, and
reduced-motion CSS. There has been **no axe run, keyboard audit, screen-reader test, contrast measurement, reflow test, or
VPAT**. Several custom interactive surfaces (command palette, assistant drawer, notification popover, React Flow canvas,
PDF viewer when added) carry the highest risk. There is no i18n framework, no Spanish strings, and no locale-aware
formatting beyond `Intl` in formatters. Phase 2 targets (WCAG 2.2 AA intent, English/Spanish) are unmet.

### 3.17 Demonstration environment — functional, with a data defect

Reproducible fictional tenant, 126 permits, 20 applicants, 8 staff, 5 departments, 5 permit types, 25 regulations,
16 rules, generated plan-set PDFs, inspections, workflows, evaluation cases, audit events. Clearly labelled as fictional.
Reset script exists.

**Defect:** no dispositions or correction notices in the current database, despite seed logic intended to create them.
All findings pending means the AI-reliability panel has no measured agreement rate and the correction story is empty.

---

## 4. Top product findings (ordered by risk to a pilot)

1. **Core surfaces are unfinished.** Permit list/detail/workbench and the applicant portal are required for the
   lifecycle and are not present at capture. Without them there is no product to pilot.
2. **No automated tests of any kind.** No unit, integration, authorization, accessibility, or end-to-end evidence. A
   regression could silently break the one invariant that matters (human authority / evidence integrity).
3. **Seeded review data contradicts the demo narrative.** 0 dispositions, 0 correction notices, 193 pending findings.
4. **"AI review" overstates the current capability.** The default provider is extractive; findings are deterministic
   rules. That is defensible, but the interface and marketing must not imply generative plan understanding.
5. **Document coverage is narrow.** Text-layer PDFs only; no OCR or geometry; many real drawings will abstain.
6. **No PDF viewer or revision comparison**, so the flagship workbench cannot be evaluated.
7. **Accessibility is unmeasured.** Government buyers will ask for a VPAT/ACR and may require WCAG 2.1 AA evidence.
8. **Security is unverified.** No CSP, no MFA, no malware scan, no penetration test, no support-access grant, no
   production secret management.
9. **No 311/licensing/records module**, so the "municipal operating system" claim remains a roadmap.
10. **No commercial infrastructure** (contracts, entitlements, metering) or onboarding engine.
11. **No performance measurement.** The single-process job loop and SQLite single writer are known scaling limits.
12. **Login linked to 404 pages** at capture (signup/reset pages), a visible quality defect.
13. **Documentation drift risk.** README and status docs describe some routes as missing that other agents are adding;
    the snapshot must be refreshed before external use.
14. **No licence file**, a blocker for distributing the repository.
15. **No privacy notice, DPA, or subprocessor list**, which a pilot cannot proceed without.

---

## 5. What can be demonstrated truthfully today

- A fictional municipal workspace with a computed operational dashboard.
- A lifecycle state machine with guarded transitions, role checks, audit events, and human-only legal decisions.
- Document upload/processing internals (via scripts/API once wired) and evidence-linked extracted fields on synthetic PDFs.
- Deterministic rules with fictional citations and suppression of unsupported findings.
- A knowledge search that labels sources and abstains when material is insufficient.
- A workflow editor that validates graphs and refuses to publish without a human approval node.
- An audit hash chain that can be verified.
- Marketing pages that avoid fabricated proof.

## 6. What cannot be demonstrated truthfully today

- A complete applicant-to-issuance lifecycle in the browser.
- Evidence navigation on a drawing in a viewer.
- A real correction cycle initiated, sent, responded to, and resolved in the UI.
- Precision/recall of AI findings on representative data.
- OCR of scanned plans, drawing geometry comparison, or structural/fire/electrical analysis.
- Live Accela/OpenGov/ArcGIS/Socrata/SMTP/S3 integrations.
- Tenant isolation proven by tests rather than code reading.
- WCAG conformance, security certification, or production readiness.
