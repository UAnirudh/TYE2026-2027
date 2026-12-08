# Phase 5 — implementation status

**Snapshot: 2026-12-08.** This phase did not restart the application. It repaired a correctness defect,
added the reasoning and uncertainty layer, built the regulatory compiler and the evaluation harness,
and recorded what remains unbuilt. The demo tenant **Cedarbrook** is still fictional and its
regulations are illustrative text, not law.

Verification for this snapshot: `tsc` exit 0, `vitest run` 129 tests in 15 files, benchmark 47/47,
review pipeline exercised against a throwaway copy of the database. Details and gaps are in
[`TEST_RESULTS.md`](TEST_RESULTS.md).

## 1. The six differentiators, classified

| # | Differentiator | Classification | What exists | What does not |
| --- | --- | --- | --- | --- |
| 1 | Regulatory compiler | **Built and tested, not wired to UI** | `packages/regulatory-compiler`: sentence segmentation, requirement extraction, threshold and unit normalisation, ambiguity detection, a bounded typed guard language with three-valued evaluation, draft compilation with generated boundary and out-of-scope tests, self-checks against the rule engine, an approval workbench and a publish gate | No ingestion of a real code corpus, no PDF/HTML law import, no human review screen, no versioned re-compilation when a code is amended, one threshold per provision |
| 2 | Architectural document intelligence | **Partial** | Review planning (`planReview`), per-finding evidence conditions and abstention (`assessDetermination`), evidence verification with page/excerpt/coordinate checks, extracted-field provenance | No drawing or vector-geometry understanding, no CAD/BIM parsing, no OCR, no dimension inference from plans, no cross-sheet coordination |
| 3 | Evidence knowledge graph | **Not built** | Per-finding evidence rows, a serialisable reasoning trace, and citation links from finding to regulation section | No graph store, no entity resolution, no cross-document reference linking, no query surface. This differentiator is a design note, not a capability |
| 4 | AI evaluation infrastructure | **Built for deterministic components only** | `packages/evaluation`: fixtures for four components, per-case expected/observed records, metrics that return null rather than invent a denominator, a regression gate that refuses to judge an undersized benchmark, `scripts/evaluate.ts` writing dated JSON | No model evaluation, no held-out split, no scoring of extraction against a real corpus, no latency or cost benchmarking |
| 5 | Repeatable municipality onboarding | **Not built** | The demo seed and per-tenant configuration that already existed | No import pipeline, no code-extraction wizard, no tenant provisioning runbook executed end to end. Onboarding a second municipality is still a manual engineering task |
| 6 | Government integration infrastructure | **Unchanged from Phase 4, untested against any real system** | Integration connection and sync-job tables, provider abstraction, manual/demo adapters | No live municipal system, no accreditation, no sandbox test. Nothing here is verified against a third party |

Only items 1, 2, and 4 advanced in this phase, and only 1 and 4 have module-level test coverage of the
new code. Items 3 and 5 are honestly absent rather than partially stubbed.

## 2. Defects found and fixed

1. **Applicability was silently dropping checks.** `evaluateRule` treated a missing `appliesWhen` fact
   as a failed condition, so an unknown zoning district made every zoning rule `not_applicable`. It now
   uses the three-valued `assessApplicability`: `not_applicable` only when a condition is definitively
   unmet, otherwise `unable_to_determine` with `requiresHumanReview`.
2. **Scope was checked after merit.** A project outside a rule's scope produced an information request
   for a missing measurement instead of being out of scope. Applicability now precedes the `requires`
   check.
3. **The extractor missed `"shall be 20 feet"`.** Only directional phrases such as "at least" were
   recognised, so a common code formulation produced no threshold and could not be compiled. It is now
   extracted as exact equality and flagged with `exact_equality_assumed` because a person must confirm
   whether the code means a minimum, a maximum, or an exact dimension.
4. **A missing unrelated document blocked every planned check.** Found while testing the new planner;
   readiness is now per-check, and a document gap is reported at plan level.

## 3. What was added to the review pipeline

- `findings.uncertainty_json` (schema version 4, applied by an idempotent `ALTER TABLE` migration).
- `REVIEW_PIPELINE_VERSION` bumped to `2026-12-08.reasoning-v3`, so cached runs cannot serve findings
  produced by the older pipeline.
- `confidence_label` now comes from the determination label (`evidence_verified`, `needs_confirmation`,
  `insufficient_evidence`) instead of a two-way guess.
- `ReviewFinding.uncertainty` carries the conditions, abstention reason, and resolving information.

A review of `permit_011` on a database copy produced 19 findings: 6 `evidence_verified`, 7
`needs_confirmation`, 6 `insufficient_evidence`. The abstentions are findings that cite no document
region, which is correct — they are information requests, not conclusions.

## 4. Deliberate non-goals this phase

- No new application, repository, or deployment.
- No purchase, no external service, no paid API usage.
- No Postgres port: there is no target database to verify it against.
- No claim of accuracy, certification, or production readiness.
