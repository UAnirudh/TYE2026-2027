# Phase 5 — test results

Windows 11 ARM64, Node v24.22.3, Git Bash. Commands were run from the repository root.

## 1. Type check

```
node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit
```

Result: exit 0, no diagnostics.

## 2. Unit tests

```
node ./node_modules/vitest/vitest.mjs run
```

Result: **129 tests passed in 15 files**, exit 0. Before Phase 5 the suite was 58 tests in 7 files.

Files added or extended in this phase:

| File | Tests | Covers |
| --- | --- | --- |
| `packages/rules-engine/src/trace.test.ts` | 8 | Reasoning-trace construction, evidence status, abstention disposition |
| `packages/regulatory-compiler/src/expression.test.ts` | 12 | Guard parsing, limits, three-valued evaluation |
| `packages/regulatory-compiler/src/extract.test.ts` | 8 | Segmentation, thresholds, definitions, ambiguities |
| `packages/regulatory-compiler/src/compile.test.ts` | 8 | Draft compilation, unit refusal, generated-test self-check |
| `packages/regulatory-compiler/src/workbench.test.ts` | 6 | Approval workbench and publish gate |
| `packages/document-intelligence/src/uncertainty.test.ts` | 9 | Evidence conditions, abstention, no percentages |
| `packages/document-intelligence/src/review-plan.test.ts` | 11 | Pre-review readiness, unreadable scans, unsupported areas |
| `packages/evaluation/src/metrics.test.ts` | 9 | Counts, null denominators, regression gate |

## 3. Deterministic benchmark

```
./node_modules/.bin/tsx scripts/evaluate.ts
```

Result: **47 / 47 cases passed**, exit 0. Written to
`research/results/benchmark-2026-12-08T06-53-37-820Z.json`.

| Suite | Cases | Result | Detection counts |
| --- | --- | --- | --- |
| compliance | 11 | 11 passed | TP 1, FP 0, TN 6, FN 0 |
| regulatory | 13 | 13 passed | — |
| security | 14 | 14 passed | — |
| workflow | 9 | 9 passed | — |

The detection counts are fixture counts. They are not production precision or recall.

## 4. Review pipeline against a database copy

`data/civiclayer.db` was copied to a throwaway file, `DATABASE_PATH` was pointed at the copy, and a
review was run on `permit_011`. The copy was deleted afterwards; the working database was untouched.

```
status=completed cached=false findings=19
checksPerformed=16 skipped=0
labels={"needs_confirmation":7,"insufficient_evidence":6,"evidence_verified":6}
stored-with-uncertainty=19
```

This exercised three things the unit tests cannot: the new `findings` INSERT (column count and
ordering), the `uncertainty_json` persistence path, and the schema migration against a database
created at version 3. The migration added the column, and every finding in the run stored a
structured determination.

## 5. Runtime checks

| Check | Result |
| --- | --- |
| `bun run dev` on 127.0.0.1:3000 | Ready in 1.7 s, `GET /` returned 200 |
| `https://uanirudh.github.io/civiclayer/` | HTTP 200, 35,333 bytes |

## 6. Not run in this phase

- `next build` (production build) — not run after these changes.
- `playwright test` — the seven end-to-end tests were not re-run. The findings table gained a column
  and the review pipeline changed its cache version, so a re-run is required before any release claim.
- `eslint` — not run.
- No accessibility audit, security assessment, load test, or real-model evaluation was performed.
- No test has been run against a real municipal code corpus, real drawings, or a hosted model.

Nothing in this document should be read as evidence that the product is accurate on real applications.
