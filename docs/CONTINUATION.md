# Continuation notes

This file is the short handover for the next person or agent. It records what is verified, what is not, and the
commands that reproduce the state. The dated snapshot in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) is the
authority; this file explains how to continue from it.

**Snapshot: 2026-12-11, Phase 20 start.** Working tree after the Golden Dataset and intelligence gate, extended to
sealed-assessment verification and interval reasoning. Latest verified
code commit before this slice: `dc81a9a` (plan-loader tenant and malformed-rule tests). This note describes the benchmark
contract and what it does not measure. Read this with `IMPLEMENTATION_STATUS.md` and `BENCHMARK_SCORECARD.md`; the tree
wins over all of them.

---

## 1. Start here

```bash
bun install
bun run verify:release        # lint, typecheck, unit, build, browser, benchmark, evaluation, static site
```

`verify:release` exits 0 only when every local gate passes. It prints external checks (hosted deployment, external AI,
independent accessibility and security review, load test) as BLOCKED or SKIPPED. Never report those as passed.

The demo runs offline:

```bash
./node_modules/.bin/tsx scripts/seed.ts
bun run dev                    # http://127.0.0.1:3000
```

Demo accounts and passwords are printed by the seed. They are synthetic. Do not commit `data/`.

## 2. What is verified

Recorded on 2026-12-10 on Windows 11 ARM64 with Node 24.22.3:

| Check | Result |
| --- | --- |
| `tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| ESLint | exit 0 |
| `vitest run` | 389 tests in 44 files, all passing |
| `verify:release` | exit 0 at the 45-case snapshot: 11 gates passed, 0 failed, including 22 browser tests, the assessment experiment, 47/47 deterministic evaluation, 45/45 Golden Dataset, and the static site; 7 external checks reported as not verified. Not rerun after the 71-case extension |
| `bun run experiment:assessment` | 112 synthetic records (20 valid, 92 defective): candidate detected 100% with 0 false alarms; the existing evidence gate detected 32.6%; exit 0 |
| `bun run experiment:intervals` | 648 synthetic interval cases: 504 answered (77.8%), 0 wrong, 0 soundness violations against 41 samples per case; a midpoint point estimate would be unsupported in 144 cases (22.2%); exit 0 |
| `bun run experiment:bounds` | 504 synthetic two-reading cases: 168 disagreements (33.3%); the range abstained on all 168 and kept the point outcome on the other 336; 0 wrong refinements; exit 0 |
| `bun run benchmark:intelligence` | Golden Dataset `2026-12-11.golden-v2`: 71/71 (25 development, 17 validation, 17 regression, 12 held-out); assessment verification 10/10 and interval reasoning 16/16; existing deterministic suites 47/47; gate passed; 0.195 ms mean golden case latency; 78,184,448 bytes resident at end |
| 100-application simulation | 100 permits, 97 completed, 3 withdrawn, 1,927 sealed assessment records with 0 invalid, 0 integrity violations, 12.79/s (latest run; 14.12/s earlier), exit 0 |
| 2,000-application simulation | 2,000 permits, 1,940 completed, 60 withdrawn, 35,421 sealed assessment records with 0 invalid, 41,832 audit events verified, 0 integrity violations, 6.69/s (297 s), exit 0 |

The simulations are synthetic and local. They are not a municipal load test and not part of `verify:release`. The
experiment is not an LLM comparison: no external model is authorised.

Latest slice: sealed rule-based assessments with independent re-execution; a staff-only read route; malformed records
fail closed; strict ISO dates; applicability and dependencies re-derived; a failed record blocks confirmation or
modification but not dismissal; one shared citation-window rule for the review gate, the record, and the experiment.
`apps/web/lib/review-workflow.test.ts` covers that guard through the real review service: a tampered sealed record
returns 409 `assessment_failed` for `confirmed` and `modified`, leaves the finding pending with no decision row, and
dismissal still succeeds.
The 112-case experiment tests the verifier's checks on a corpus from the same rule builder, not extraction accuracy.

Phase 18 slice (wired): `packages/rules-engine/src/intervals.ts` classifies a numeric requirement over a verified
interval as entirely true, entirely false, overlapping, insufficient, or invalid. The review pipeline
(`packages/document-intelligence/src/review.ts`) now builds a bound when the same numeric field is located on more than
one sheet in one unit, records it with one evidence pointer per reading, and evaluates rules through
`evaluateRuleWithIntervals`. The sealed assessment stores the bounds and pointers, and `verifyAssessment` re-executes the
same interval-aware rule. A range that crosses a threshold turns a decided outcome into `unable_to_determine`; a range
wholly on one side leaves the point outcome unchanged. Pipeline tests cover both cases and a different-unit case that
must not form a range. The review panel now lists the recorded range, the reading count, and every evidence pointer; the
read model rejects a pointer to another application or a missing page. `counterexample.ts` remains a pure module with no
product screen. The 648-case interval experiment writes `docs/phase18/EXPERIMENTS.json`; the 504-case refinement
experiment writes `docs/phase19/EXPERIMENTS.json`. Neither module can make or change a legal decision; an unverified bound
only requests a person, and the panel gives no side-by-side image of the two readings.

## 3. Where the important behaviour lives

| Concern | File |
| --- | --- |
| Permit lifecycle transitions and access | `packages/contracts/src/status.ts`, `apps/web/lib/permits.ts` |
| Review pipeline, citation and evidence gates | `packages/document-intelligence/src/review.ts`, `evidence-verification.ts` |
| Document ingestion (shared by HTTP and simulation) | `apps/web/lib/uploads.ts`, `packages/document-intelligence/src/process.ts` |
| Corrections, findings, inspections (shared services) | `apps/web/lib/review-workflow.ts` |
| Sealed assessment records and independent verification | `packages/rules-engine/src/assessment.ts`, `apps/web/lib/assessments.ts` |
| Pre-review plan: readiness, blockers, unsupported areas | `packages/document-intelligence/src/review-plan.ts`, `apps/web/lib/review-plan.ts`, `apps/web/components/review/review-plan-panel.tsx` |
| Temporal applicability, rule equivalence, clarification plans | `packages/rules-engine/src/temporal.ts`, `equivalence.ts`, `clarification.ts` |
| Reviewer integrity panel | `apps/web/components/review/assessment-integrity-panel.tsx` |
| Synthetic population and invariants | `apps/web/lib/simulation/population.ts`, `integrity.ts` |
| Lifecycle driver and CLI | `apps/web/lib/simulation/runner.ts`, `scripts/simulate-municipality.ts` |
| Release gates | `scripts/verify-release.mjs` |

Routes call the shared services. Do not duplicate a workflow inside a route; add it to the service and call it from
both the route and the simulator.

## 4. Invariants that must not be weakened

1. A person makes every legal decision. AI and rules produce findings, never approvals, denials, or issuance.
2. A confirmable finding needs an approved regulation section and an evidence version owned by the permit.
3. The audit chain is append-only. `verifyAuditChain` must stay green.
4. Every query and write is tenant-scoped. Cross-tenant access returns 404, not data.
5. An applicant cannot upload or submit outside the allowed statuses. Withdrawal is allowed during review.
6. `data/civiclayer.db`, storage, and the outbox are user data. Simulations must use their own directory.
7. A sealed assessment that fails verification can be dismissed, but not confirmed or modified. Applicants never read
   assessment records; the route is staff-only.
8. `server-only` guards domain modules. Node scripts import them through `scripts/simulation/patch-server-only.cjs`;
   do not remove the guard from the modules.
9. A sealed assessment verifies inputs and integrity. It is not a compliance result, a legal proof, or a decision. A
   failed record must stay visible as failed; never relabel it or hide it to make a screen look clean.
10. Temporal conflicts, missing dates, and rule-equivalence uncertainty are reported to a person. The system does not
   infer legal precedence or replace an approved rule. Clarification plans are advisory; staff approve requests.

## 5. Traps found the hard way

- Run the simulator through its npm script. It sets the isolated database, storage, and outbox paths before imports:

  ```bash
  bun run simulate:municipality -- --applications 100 --seed 20261210
  ```

- Playwright needs a prior production build and uses port 3210 with a fresh `data/e2e/`. It does not touch the demo
  database. `verify:release` handles both.
- `bun run typecheck` and a direct `tsc -p apps/web/tsconfig.json` can differ. Use the direct command when in doubt.
- The review pipeline caches by an input hash. A second identical run returns the first run, so a test that expects a
  new run must change an input (for example, add a document version).
- Timestamps have millisecond precision. Fast resubmission can tie, so resubmission checks use `>=`, not `>`.
- Schema version 6 adds `assessment_records`. `CREATE TABLE IF NOT EXISTS` runs on every open, so an existing demo
  database gains the table. Findings written before pipeline v6 have no record; reseed rather than backfill a guess.
- The assessment digest uses a pure TypeScript SHA-256 because the applicant wizard imports the rules package. Do not
  replace it with `node:crypto` in that package; keep the Node cross-check in `hash.test.ts`.
- The experiment writes `docs/phase17/EXPERIMENTS.json` by default. Release verification passes a temporary path so it
  never edits the repository.
- A numeric bound is created only when at least two located readings of the same field exist in one unit. Adding a second
  sheet with the same dimension can therefore turn a satisfied or failed check into `unable_to_determine`. This is
  intended, not a flake.
- `REVIEW_PIPELINE_VERSION` is `2026-12-10.reasoning-v7`. The review cache is keyed on it, so an old cached run is not
  reused after this change.
- A range stores one evidence pointer per reading. The read model checks every pointer, so deleting a page or changing a
  version fails the whole record instead of silently keeping the range.
- The review plan marks a check ready when its required facts are stored or derivable. It does not run the rule. Never
  read "Ready" as a passed check.
- The Golden Dataset gate requires every case and every split to pass. A change to an expected value is a product change:
  state why. The held-out split is authored in this repository, so it is not independent evidence.
- `@civiclayer/document-intelligence` exposes `./classify` and `./drawing/dimensions` subpaths so the evaluation package
  can measure those modules without importing the `server-only` review pipeline.

## 6. Next work, in order

1. Run `bun run benchmark:intelligence` before and after any change to classification, dimension parsing, evidence
   location, or a rule. Add a case for every defect found. Never delete a failing case to get a green run.
2. Extend the Golden Dataset to retrieval, so the last unmeasured high-risk component uses the same gate. Assessment
   verification and interval reasoning are covered in `golden-v2`; interval cases start from a verified range, so bound
   extraction accuracy is still unmeasured.
3. Surface temporal conflicts and stale citations in the reviewer panel and an administration view, using the tested pure
   module. Preserve historical assessments; never resolve a conflict automatically.
4. Add a rule-migration view that compares stored rule versions with `compareRuleLogic` and records the result with the
   change. A person still approves the publication.
5. Carry one application from draft through correction to issuance in the browser. The current suite uses two.
6. Add failure paths: expired session, job retry exhaustion, and an integration failure visible to staff.
7. Measure reviewer task time and duplicate clarification requests on a synthetic workload; the current numbers are unit
   counts, not usability measurements.
8. Add an index or query fix only when a measured run shows the cost. The 2,000-application run is a measurement, not a
   benchmark.
9. Obtain authorised municipal data and an authorised model provider before making accuracy or LLM-comparison claims.

## 7. Blocked, not forgotten

- No authorised municipal data, external AI provider, hosted deployment, or independent assessment.
- GitHub Actions minutes are blocked, so Playwright is local only.
- The static showcase is a separate build, not the application. It proves no server capability.
