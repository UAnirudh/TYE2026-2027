# Phase 2 architecture decisions

Format: context → decision → consequences → status. Phase 1 decisions remain in `docs/DECISIONS.md`; these add or
supersede Phase 2 choices. Dates are 2026-12-07 unless stated.

---

## ADR-016 — Close the Phase 1 lifecycle before expanding

**Context.** Phase 2 asks for regulatory intelligence, onboarding, new services, and commercial infrastructure. At the
start of Phase 2 the permit workspace, review workbench, applicant portal, tests, and corrected seed data were
incomplete.

**Decision.** Treat the Phase 1 acceptance lifecycle and its test evidence as a hard gate. Do not build Phase 2 surface
area that depends on an unverified core.

**Consequences.** Less visible progress in the short term; lower risk of building on a broken foundation. The roadmap
starts with closure, tests, and safety, not new modules.

**Status.** Accepted.

---

## ADR-017 — Keep SQLite for the demonstration; do not pretend it is the production database

**Context.** Phase 2 mentions PostgreSQL relationships. The demo must remain runnable with one command and no database
service. A PostgreSQL port without migrations, backups, or isolation tests would be a label, not an architecture.

**Decision.** Keep `node:sqlite` for the demonstration and pilot-scale synthetic work. Require a real PostgreSQL port
(migration tool, `jsonb`, `timestamptz`, full-text/vector indexes, PostGIS where needed, backups, connection pooling)
before any multi-tenant production deployment. Do not add a graph database.

**Consequences.** Single-writer limits and no row-level security remain. Queries stay SQL-shaped to ease the port. The
schema's false claim of an existing Postgres migration must be removed.

**Status.** Accepted; production path open.

---

## ADR-018 — Represent the regulatory graph relationally

**Context.** The brief asks for a regulation dependency graph and suggests PostgreSQL relationships unless a graph
database shows a demonstrated advantage.

**Decision.** Model jurisdictions, code editions, sections, definitions, requirements, exceptions, applicability,
amendments, references, interpretations, and supersession as relational tables with typed edges. Traverse with recursive
CTEs. Do not add Neo4j or another graph database.

**Consequences.** Adequate for municipal code sizes (thousands to tens of thousands of sections) and keeps one store.
Graph queries are more verbose; deep traversals need indexes and depth limits. A graph database can be revisited only
with measured query needs.

**Status.** Accepted for design; not yet implemented.

---

## ADR-019 — Revision comparison starts with text and structured fields, not pixels

**Context.** The brief asks for side-by-side, overlay, difference, synchronized scroll/zoom, and geometry changes.
Reliable pixel/geometry diffing requires registration, vector extraction, and validation that do not exist.

**Decision.** Implement revision comparison first as a page-aware text and extracted-field diff, linked to prior
findings. Add side-by-side viewing and synchronized navigation. Label geometry/pixel differences as unavailable or
unverified until a validated method exists. Never mark a correction resolved because a diff disappeared.

**Consequences.** Reviewers get useful, auditable change lists without false precision. Visual comparison remains manual
for now. A future geometry pipeline must preserve evidence coordinates and uncertainty.

**Status.** Accepted; not yet implemented.

---

## ADR-020 — Deterministic orchestration, no autonomous agent swarm

**Context.** Phase 2 lists specialized agents. Independent, conversational agents with database and tool access would
undermine auditability and human authority.

**Decision.** Keep a deterministic pipeline with explicit stages and schemas. "Agents" are named processing components
with scoped inputs/outputs, not autonomous actors. Record input references, output, model, prompt version, retrieval
sources, latency, tokens, cost, validation, and errors for each execution. Any action that changes a record requires a
human session.

**Consequences.** Less flexible than free-form agents; reproducible and testable. Agent configuration UI is descriptive
until a real runtime exists; do not imply otherwise.

**Status.** Accepted; core pipeline exists, execution logging is partial.

---

## ADR-021 — Coverage disclosure is a first-class output

**Context.** Buyers and reviewers can misinterpret "no findings" as "compliant". Public failures (for example, a county
suspending a pilot over false positives and incomplete code coverage) show the cost of overclaiming.

**Decision.** Every review must produce a coverage matrix with per-category status and a list of checks not performed.
This appears in the workbench and in exported reports. Absence of a finding is never described as compliance.

**Consequences.** The UI must be designed around uncertainty; some demos will look less impressive. Findings must carry
a reason when a check is unsupported. Coverage itself must be tested.

**Status.** Accepted; not yet implemented.

---

## ADR-022 — Evaluate on synthetic or explicitly authorized data only; never auto-train

**Context.** Reviewer dispositions are valuable training data, but municipal documents are sensitive. The brief forbids
using tenant data for training without authorization.

**Decision.** Build evaluation datasets from synthetic fixtures and, later, from historical data with written
authorization and a data-processing agreement. Capture reviewer feedback for evaluation with tenant permission. Do not
automatically fine-tune or train on tenant data. Publish metrics with sample size, split, and limitations.

**Consequences.** Early metrics are synthetic and must be labelled. Real accuracy claims wait for authorized data.
Feedback capture needs consent and retention rules.

**Status.** Accepted; synthetic harness exists, feedback loop does not.

---

## ADR-023 — New municipal services reuse the core case model

**Context.** 311, licensing, and records share intake, documents, routing, notifications, audit, and analytics with
permitting, but have different legal semantics.

**Decision.** Implement 311 as a case type on the shared platform (users, departments, documents, notifications, audit,
jobs, storage), not a second backend. Licensing and records must reuse the same infrastructure but may need additional
tables for licences, renewals, requests, exemptions, and redactions. Official decisions remain human-only.

**Consequences.** Faster delivery and consistent UX. Risk of over-generalizing the permit model; use explicit case types
and avoid forcing permit statuses onto 311.

**Status.** Accepted; 311 in progress.

---

## ADR-024 — Do not build licensing or public records until 311 meets its exit criteria

**Context.** The brief asks for at least one additional service; licensing and records are in scope. Public records
requires redaction that removes underlying content, legal review, and retention design. Licensing requires renewals,
fees, and expiration semantics.

**Decision.** Ship 311 end-to-end first. Treat licensing and records as roadmap until the shared case model, tests, and
legal review are ready.

**Consequences.** The platform is narrower than the marketing vision, but every shipped module is real. Avoids shallow
placeholder modules that the brief explicitly warns against.

**Status.** Accepted.

---

## ADR-025 — No commercial claims without evidence

**Context.** Phase 2 asks for pilot readiness and commercial infrastructure. The repository has no external security
assessment, accessibility audit, representative accuracy data, or live integration.

**Decision.** Do not claim SOC 2, FedRAMP, WCAG conformance, production accuracy, or customer outcomes. The readiness
matrix classifies capabilities as demonstration-ready, pilot-ready, or production-validated, and defaults to the lower
category. Sales material must repeat the limitations.

**Consequences.** Some deals are unavailable now. Trust is preserved, and procurement answers remain defensible.

**Status.** Accepted; hard rule.

---

## ADR-026 — English-only UI until strings are externalized

**Context.** Phase 2 asks for English and Spanish with translation files, and warns that legal notices need professional
verification.

**Decision.** Do not add a half-translated UI. Extract user-facing strings into a catalogue and add a locale layer when
the core screens are stable; machine-translated guidance must be labelled, and legal/regulatory text must not be
presented as officially translated without review.

**Consequences.** Spanish support is deferred; the architecture must avoid new hard-coded strings in the meantime.

**Status.** Accepted; not implemented.

---

## ADR-027 — Documentation is split by phase and dated

**Context.** Phase 1 docs describe a snapshot and already drift as agents add routes. Phase 2 needs audits, a roadmap,
blockers, test results, and readiness claims that can be reviewed independently.

**Decision.** Keep `docs/phase2/*` as dated Phase 2 artifacts. Do not rewrite Phase 1 research to match new claims.
Refresh status and readiness at each milestone and state the capture time.

**Consequences.** Some duplication and occasional inconsistency; reviewers can see what was believed when. The tree
remains authoritative.

**Status.** Accepted.

---

## ADR-028 — PDF.js worker is served as a static asset

**Context.** Next/webpack rejects a `new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url)` reference as an
ESM external. Without a worker, the review workbench cannot render plans.

**Decision.** Copy the worker from `pdfjs-dist` to `apps/web/public/vendor/pdf.worker.min.mjs` and set
`GlobalWorkerOptions.workerSrc` to that path. The viewer loads PDF.js lazily so unrelated pages do not pay the bundle
cost.

**Consequences.** The viewer works and the worker is content-addressed by the installed package. A clean clone must
run the copy step or check the worker in; this is recorded as a blocker, and a postinstall check is required before
pilot packaging.

**Status.** Accepted; implemented.

---

## ADR-029 — Revision comparison is deterministic text plus a raster overlay

**Context.** Phase 2 asks for revision comparison including geometry differences. The repository has no CAD parser and
no validated vector-drawing extraction. Fabricating geometry or scaling dimensions would violate the evidence rule.

**Decision.** Compare extracted text and text positions across versions: added/removed lines, paired dimension-related
text, sheet changes, page changes, and a two-canvas visual overlay with opacity. Label the overlay as a page-render
comparison and state that geometry is not measured. Link changed pages to active findings without resolving them.

**Consequences.** Reviewers get reliable, page-anchored change evidence. True drawing-geometry comparison remains future
work and must not be claimed.

**Status.** Accepted; implemented.

---

## ADR-030 — Applicant pre-check shares the staff pipeline, with an advisory payload

**Context.** Applicants need feedback before submission, but AI must not block submission or act as a decision.

**Decision.** Expose `POST /api/v1/permits/[id]/precheck` only to the owning applicant on a draft/incomplete
application. It drains queued document jobs, runs the same `runPermitReview` pipeline, and returns findings, coverage,
and not-examined categories with an explicit advisory disclaimer. It cannot transition status. Only staff-confirmed
findings are shown on the application overview.

**Consequences.** One review implementation, no divergent applicant logic. Pre-check output is still synthetic-quality
and must not be described as an approval likelihood.

**Status.** Accepted; implemented.

---

## ADR-031 — Seed dispositions target reviewed permits, not every pending status

**Context.** The seed queried pending findings on statuses such as `DEPARTMENT_REVIEW` and `ISSUED`, but only ten seeded
applications have documents, and their statuses were `SUBMITTED`, `INTAKE_REVIEW`, or `RESUBMITTED`. The query therefore
matched zero permits and the demo had no dispositions or correction notices.

**Decision.** Broaden the disposition query to reviewed statuses and promote two reviewed applications to
`CORRECTIONS_REQUIRED` with a status-history row, notice, items, and one applicant response. Keep the rest pending so the
queue is not empty.

**Consequences.** The demo now exercises reviewer agreement, correction drafting, and response states. The history is
synthetic and labelled.

**Status.** Accepted; implemented.

---

## ADR-032 — Staff intake and applicant wizard share the same creation API

**Context.** Staff need to create an application on behalf of a caller without a second backend or divergent validation.

**Decision.** `/staff/permits/new` posts to the same `POST /api/v1/permits` used by the applicant wizard, then routes to
the permit detail. The staff form collects applicant identity and property data but no declaration; submission remains a
separate lifecycle action.

**Consequences.** One creation path, one audit trail. Staff intake cannot submit on the applicant's behalf without an
explicit authorized transition.

**Status.** Accepted; implemented.

---

## ADR-033 — Platform operators see aggregates, not tenant records

**Context.** Phase 2 asks for an internal console for municipalities, pilots, and costs, while tenant isolation must
remain strict.

**Decision.** `/platform` is restricted to `platform_operator` and shows organizations, municipalities, counts, AI cost
aggregates, and job health. `ensurePermitAccess` rejects platform operators on tenant records; support access requires a
time-limited grant that is not implemented. Commercial tables (subscriptions, invoices) are not invented; the console
states contracts are manual and billing is absent.

**Consequences.** Operators can monitor the platform without reading applicant documents. Support workflows will need a
proper grant mechanism before production.

**Status.** Accepted; implemented.

---
