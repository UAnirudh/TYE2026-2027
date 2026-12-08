# Phase 8 — test results

All runs on 2026-12-08, Windows 11 ARM64, Node 24.22.3, against this working tree.

## Gates

| Command | Exit | Detail |
| --- | --- | --- |
| `bun run lint` | 0 | `eslint "apps/web/**/*.{ts,tsx}" "packages/**/*.ts" --max-warnings=0` |
| `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | 0 | no output |
| `node ./node_modules/vitest/vitest.mjs run` | 0 | 167 tests in 20 files |
| `bun run build` | 0 | `/staff/jurisdictions` present in the route table, 150 kB first load |

Not run this milestone: `playwright test` (needs a prior production build and the isolated runner on port 3210) and the
seeded benchmark (`tsx scripts/evaluate.ts`). The last recorded browser run remains 8 passed in 27.3 s from Phase 7; it
predates the new route and the resolver, so it says nothing about them.

## New tests

### `packages/document-intelligence/src/review.test.ts` — 9 tests

Fixture: in-memory SQLite via `useInMemoryDb()`, one organisation, municipality, property, permit type, permit,
approved regulation + section, one failing energy-documentation rule, one processed site plan.

| Test | Assertion |
| --- | --- |
| first run | `status: completed`, `cached: false`, 1 check, 1 finding, outcome `missing_information`, verification `unverified` |
| identical re-run | `cached: true`, same `runId`, same finding ids, still 1 run row and 1 finding row |
| changed document | `cached: false`, new `runId`, 2 run rows, old finding superseded, one active finding from the new run |
| confirmed finding | after `reviewer_disposition = 'confirmed'` and a re-run, `superseded_at` stays null |
| unapproved regulation | 0 findings; skip reason matches `/not approved/` |
| future effective date | 0 findings; skip reason matches `/takes effect after/` |
| invalid `logic_json` | 0 findings; skip reason matches `/not valid JSON/` |
| `{}` logic | 0 findings; skip reason matches `/pass\/fail messages/` |
| missing permit | rejects with `/Permit not found/` |

Observed run duration for the file: ~75 ms.

### `packages/rules-engine/src/inheritance.test.ts` — 18 tests

| Test | Assertion |
| --- | --- |
| local override | side setback resolves to 7.5 ft from the municipal layer, contribution `override`, reason retained, model provision kept in `replaced` |
| untouched requirement | height resolves to 30 ft with only the model layer in provenance |
| no precedence policy | `blocked: true`, 0 requirements, first diagnostic `no_precedence_policy` |
| unapproved layer | draft amendment absent from `appliedLayers`, setback still 7.5 |
| effective date | on 2026-05-01 the amendment is absent and the model code governs (5 ft); on 2026-06-01 it applies (7.5 ft) |
| end date | a 2025-12-31 end date removes the amendment; setback returns to 5 ft |
| local amendment rank | a municipal height amendment outranks the model code: 28 ft, model provision in `replaced` |
| equal-rank conflict | two municipal amendments (28 and 26) produce `conflict`, `value: null`, both candidates listed, evaluator `unable_to_determine` and `citable: false` |
| version pin | a state layer pinned to model v2018 is dropped, and its municipal descendant is orphaned |
| cycle | a state layer parenting back to the municipal layer yields `cycle_detected` and is not applied |
| requirement window | a requirement effective 2027-01-01 is absent from a 2026 resolution |
| permit applicability | a `RES-ALT`-only requirement is absent for `COM-TI`, with `requirement_not_applicable` |
| contribution summary | model contributed > 0, state contributes 0, result carries `illustrative` |
| missing measurement | `unable_to_determine` |
| differing measurement | `potential_noncompliance` naming 34 |
| registry disclosure | 9 records, 0 operational, statement matches `/research only/` |
| registry honesty | sourced records have a date and `public_sources_identified`; unsourced records have no date and `research_started` |
| registry filter | `atLeast: public_sources_identified` returns Bellevue, Renton, Seattle, Spokane; `query: "seat"` returns Seattle |

## Suite totals

Before this milestone: 140 tests in 18 files. After: 167 tests in 20 files. The increase is exactly the 27 new tests;
no existing test was modified or removed.

## What these tests do not show

- No test exercises the resolver against a real municipal code, and the only package is fictional.
- The review pipeline tests call `runPermitReview` directly; they do not go through the HTTP route, so authorisation and
  rate limiting for review runs remain covered only by the browser suite.
- The new page is compiled and present in the build output; it was not opened in a browser this milestone.
