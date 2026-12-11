# Phase 6 — engineering backlog

Every task carries an identifier, the problem, acceptance criteria, and how it is verified. Status is
`done`, `open`, `blocked`, or `needs decision`. Priorities: P0 critical defect or security, P1 core
reliability, P2 differentiation, P3 enterprise, P4 research.

Tasks are ordered by priority, not by the order they were discovered.

## P0 — critical

None open. The last P0-class defect (unknown applicability silently dropping zoning checks) was fixed
in Phase 5 and is covered by `packages/rules-engine/src/evaluate.test.ts`.

## P1 — core reliability

### CL6-001 — Make `.test.tsx` files actually run

- **Problem:** `vitest.config.ts` matched only `*.test.ts`, so component tests were silently skipped
  while the suite reported success.
- **Acceptance:** the pattern covers `{ts,tsx}`; `@/` resolves; JSX uses the automatic runtime; the
  panel test executes and passes.
- **Verification:** `vitest run` reports 138 tests in 17 files including the `.tsx` file.
- **Status:** done.

### CL6-002 — Surface recorded uncertainty to reviewers

- **Problem:** the pipeline stored evidence conditions and abstention state, but no screen showed
  them. A reviewer saw a badge and an explanation string with no way to tell a supported finding from
  an abstention.
- **Acceptance:** the review workbench renders the posture, unresolved conditions (blocking first), the
  abstention reason, and what would resolve it, as text rather than colour alone; malformed or legacy
  JSON degrades to "no recorded assessment" instead of crashing.
- **Verification:** `apps/web/lib/finding-uncertainty.test.ts` (6), `finding-uncertainty-panel.test.tsx`
  (3), `packages/document-intelligence/src/uncertainty.test.ts` (9, including the condition filter),
  full e2e suite, production build.
- **Follow-up (2026-12-08):** an abstention now renders in the neutral tone rather than danger, and a
  condition whose verification check never ran is no longer emitted, so the panel stops reporting gaps
  the record does not have. Confirmed in a seeded browser session; see `TEST_RESULTS.md` §8. The panel
  still has no end-to-end assertion — tracked as CL6-013.
- **Status:** done.

### CL6-013 — Assert the uncertainty panel in the end-to-end suite

- **Problem:** the panel is covered only by unit and jsdom tests. A regression in the page's
  `uncertainty_json` selection or in the panel's placement would pass the whole suite, which is how the
  missing `.test.tsx` collection survived a green run.
- **Acceptance:** one Playwright test opens a seeded permit's review page with a `?finding=` deep link,
  asserts the panel heading, the posture text, and the outstanding-condition count, and fails if the
  panel is absent.
- **Verification:** `tests/e2e/review-uncertainty.spec.ts` passes against a fresh seed and production
  build; `playwright test` reports 8 passed.
- **Follow-up (2026-12-11):** the pre-review plan added a second "Floor plan submitted" row, so the
  unscoped record locator matched the plan table and failed. The assertion now scopes to the sealed
  assessment table by its accessible name. Reproduced in the release run, repaired, and re-run green.
- **Status:** done.

### CL6-014 — Show recorded ranges and check every range pointer

- **Problem:** the pipeline stored a range when sheets disagreed, but the reviewer panel showed only
  a fact count. The read model checked only each fact's primary version and page, not the additional
  pointers a range carries.
- **Acceptance:** the panel shows the range, unit, reading count, and every `version:page` pointer as
  text; a pointer to another application, a missing page, or a malformed value fails the record; a
  different-unit pair never forms a range.
- **Verification:** `assessment-integrity-panel.test.tsx` (3), `assessments.test.ts` (6),
  `review.test.ts` (unit-mismatch case); a 504-case `experiment:bounds` with 0 wrong refinements; full
  suite, typecheck, lint, production build.
- **Status:** done.

### CL6-003 — Unit-test the review orchestrator

- **Problem:** `packages/document-intelligence/src/review.ts` is the least-tested, highest-consequence
  file. It is exercised only by the seed and a manual database-copy run.
- **Acceptance:** a test that runs `runPermitReview` against a seeded in-memory database, asserts the
  cache path is idempotent, asserts a superseded pending finding is not resurrected, and asserts a
  confirmed finding survives a re-run.
- **Verification:** `packages/document-intelligence/src/review.test.ts` now covers the cache path, a
  superseded pending finding, a confirmed finding, the citation gate, malformed rules, one mismatch per
  field, and the verified-range cases. The cache key includes the pipeline version.
- **Status:** done.

### CL6-004 — Warn when a provision contains more than one threshold

- **Problem:** `compileProvision` compiles the first threshold only. A section stating both a minimum
  and a maximum silently loses one.
- **Acceptance:** extraction records the threshold count; compilation raises a `blocking_ambiguity`
  when more than one distinct threshold is present.
- **Verification:** unit test with a two-threshold provision; the draft must be invalid.
- **Status:** open.

### CL6-005 — Render the review plan before a review runs

- **Problem:** `review-plan.ts` is tested but unreachable, so a reviewer cannot see what will be
  checked, what will become an information request, and what is unsupported.
- **Acceptance:** a panel on the review page shows ready/blocked checks, missing documents, and the
  unsupported-areas list; it must never say a check passed.
- **Verification:** `apps/web/components/review/review-plan-panel.test.tsx` (3 tests) and
  `tests/e2e/review-plan.spec.ts`, which opens a seeded review as staff and asserts a Ready cell, a
  blocked cell, the summary, and the "not a result" statement. `apps/web/lib/review-plan.test.ts`
  (2 database tests) proves another tenant's permit returns null and that malformed enabled rules are
  reported as unsupported, not ready. Also checked by hand on the isolated seed at 1280px.
- **Status:** done.

### CL6-015 — Golden Dataset and split-aware intelligence gate

- **Problem:** the deterministic benchmark had no split discipline and no document-intelligence cases, so a regression
  in classification, dimension parsing, or evidence location could not be separated from an aggregate pass count.
- **Acceptance:** a versioned synthetic dataset with development, validation, regression, and held-out splits; a runner
  that exercises the shipped components and records versions, sample sizes, per-case latency, and memory; a gate that
  fails on any split or component regression; a test proving a wrong expectation fails the gate.
- **Verification:** `packages/evaluation/src/golden/run.test.ts` (6), `bun run benchmark:intelligence` exits 0 on 71/71
  golden cases (`golden-v2`, including sealed-assessment verification and interval reasoning) and 47/47 deterministic
  fixtures, and `verify:release` runs the benchmark. A sabotaged expected value fails both the split and component
  checks, including a changed sealed-record verdict.
- **Status:** done.

## P2 — differentiation

### CL6-006 — Evidence dependency graph (minimum viable)

- **Problem:** findings link to a document version and page, but there is no way to ask which findings
  depend on an extracted measurement or a regulation section.
- **Acceptance:** a stored edge table (fact, document version, regulation section, finding) supporting
  reverse lookup; a query that lists affected findings when a measurement or section changes.
- **Verification:** unit tests over a synthetic fixture; a migration applied to a database copy.
- **Status:** open.

### CL6-007 — Incremental re-review equivalence

- **Problem:** every review re-runs in full. Incremental processing is only safe if it is proven
  equivalent.
- **Acceptance:** for a supported scenario (one measurement changed), incremental output equals a full
  re-run, compared as a normalised set; otherwise the code falls back to full processing and records
  that it did.
- **Dependency:** CL6-006.
- **Status:** open.

### CL6-008 — Regulatory workbench screen

- **Problem:** the compiler has no interface, so a reviewer cannot compare source text with a draft
  rule or approve one.
- **Acceptance:** three-panel layout with source evidence, structured requirement, and generated tests,
  validation issues, and ambiguities; publish is blocked without a named approver and attestation.
- **Dependency:** an approved-corpus workflow that does not yet exist.
- **Status:** needs decision.

## P3 — enterprise

### CL6-009 — Municipality readiness checklist

- **Problem:** activating a tenant is manual and undocumented.
- **Acceptance:** a checklist of required configuration (departments, roles, permit types, documents,
  approved regulations, validated workflows, security settings) with explicit incomplete items, and no
  single opaque score.
- **Status:** open.

### CL6-010 — Integration dry-run and provenance

- **Problem:** integrations are a demonstration adapter with no dry-run, conflict detection, or
  provenance record.
- **Acceptance:** a dry-run mode that reports would-change counts without writing, plus stored
  provenance per synchronised field.
- **Status:** open.

## P4 — research

### CL6-011 — Synthetic drawing generator

- **Problem:** document intelligence cannot be measured without ground truth.
- **Acceptance:** deterministic generation of site plans with known dimension values and positions,
  plus a documented statement that synthetic accuracy is not real-world accuracy.
- **Status:** open.

### CL6-012 — Calibration study

- **Problem:** uncertainty labels are uncalibrated by design; whether they track error is unknown.
- **Acceptance:** a study design and, only where a probabilistic output exists, reliability diagrams.
  No percentages are displayed until calibration is measured.
- **Status:** open.

## Blocked

| Task | Blocker |
| --- | --- |
| Hosted staging verification | No hosting account or credentials |
| External model evaluation | No provider configured; tenant authorisation required |
| CI enforcement | GitHub Actions billing block |
| Postgres port | No target database |
| Pilot measurement | No authorised municipal partner or data |
| Security and accessibility audit | Requires an independent assessor |
