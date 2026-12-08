# Phase 5 — technical audit

An audit of what the tree actually contains after this phase, and of the risks that remain. It is
deliberately not a feature list.

## 1. Shape of the repository

- One application: `apps/web` (Next.js 15, App Router).
- Nine packages: `auth`, `contracts`, `database`, `document-intelligence`, `evaluation`,
  `integrations`, `regulatory-compiler`, `rules-engine`, `ui`, plus `workflow-engine`.
- One SQLite database (`data/civiclayer.db`), one fictional tenant (Cedarbrook), synthetic documents.
- The showcase in `site/` is a static, browser-local demonstration published from `gh-pages`.

## 2. New surface added in this phase

| Path | Kind | Wired into the app? |
| --- | --- | --- |
| `packages/rules-engine/src/trace.ts` | Library | No — exported, not rendered |
| `packages/regulatory-compiler/*` | Library | No |
| `packages/document-intelligence/src/review-plan.ts` | Library | No |
| `packages/document-intelligence/src/uncertainty.ts` | Library | Yes — `review.ts` |
| `packages/evaluation/*` | Library + CLI | CLI only (`scripts/evaluate.ts`) |
| `scripts/evaluate.ts` | Script | Yes |

Three of the six new modules are not consumed by a screen. They are tested libraries, not features a
user can reach. This is the main gap between "built" and "shipped" in this phase.

## 3. Invariants checked

- **No automated legal decision.** `runPermitReview` still only writes findings and an `ai_summary`; it
  does not change permit status. No new transition path was added.
- **Citation gate intact.** Findings without an approved, in-force section are recorded in
  `checksSkipped`, not softened. The gate runs before uncertainty is computed.
- **Tenant scoping.** New queries are reads against `compliance_rules`, `document_pages`, and
  `findings`, all reached from a permit loaded by id. No new write path and no new tenant parameter was
  introduced. The evaluation package touches no database.
- **No fabricated metrics.** The benchmark writes `scope` and `limitations` into every result file. The
  review UI numbers still come from stored rows.
- **No `any`, `@ts-ignore`, or non-null assertions** were added; `tsc --noEmit` is clean.
- **Parameterised SQL only.** The migration helper interpolates compile-time literals (`findings`,
  `uncertainty_json`), never request data.

## 4. Migration and schema coupling

`SCHEMA_VERSION` is now 4. Because `SCHEMA_SQL` uses `CREATE TABLE IF NOT EXISTS`, existing databases
never gain columns from it, so `applyColumnMigrations` runs `PRAGMA table_info` and an idempotent
`ALTER TABLE` on every connection open. This was verified against a copy of the version-3 database.

Risk: every future column needs an entry in `applyColumnMigrations`, and nothing enforces that. A
missing entry fails at insert time, not at startup. The verification run in
[`TEST_RESULTS.md`](TEST_RESULTS.md) is the current control.

## 5. Coupling in the findings INSERT

The `findings` INSERT lists 26 columns and 25 placeholders plus one literal. Adding
`uncertainty_json` required editing the column list, the placeholder list, and the parameter array
together. TypeScript cannot check this; only a real insert can. The database-copy run is what caught it
being consistent, and it should be repeated on any change to that statement.

## 6. Test quality

The benchmark fixtures found three problems during this phase, which is evidence they are doing work:

1. Two of my own fixtures encoded a wrong expectation about Kleene logic (`false AND unknown` is
   `false`, not `unknown`). The implementation was right and the fixture was corrected.
2. One fixture expected `missing_information` where the engine deliberately returns
   `unable_to_determine` for an absent fact. The documented behaviour was kept and the fixture corrected.
3. One fixture exposed a real extractor gap: `"shall be 20 feet"` produced no threshold. That was fixed
   in the extractor.

The remaining weakness is that fixtures are written by the same person who wrote the code, so a shared
misunderstanding would pass. There is no held-out split and no independent labelling.

## 7. Residual risks

- `review.ts` has no unit test. It is exercised only by the seed and the database-copy run.
- The UI does not yet show uncertainty conditions, so a reviewer sees `confidence_label` and an
  explanation string but not the named conditions behind them.
- `review-plan.ts` is unused; unused code drifts.
- The compiler handles one threshold per provision. A section with two limits (minimum and maximum)
  compiles only the first, and the ambiguity detector does not yet flag that as blocking.
- `exact_equality_assumed` is a new ambiguity code; the workbench displays it but no workflow forces a
  reviewer to resolve it before approval.
- The regression gate compares case identity across runs; renaming a case looks like a removal and
  fails the gate. That is conservative but noisy.
