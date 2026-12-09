# Phase 9 — test results

All commands ran on 2026-12-09 on Windows 11 ARM64 with Node 24.22.3, in this working tree, after the changes recorded in
[`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md).

| Check | Command | Result | Exit |
| --- | --- | --- | --- |
| Lint | `bun run lint` | No errors, no warnings (`--max-warnings=0`) | 0 |
| Typecheck | `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | No diagnostics | 0 |
| Unit and component | `node ./node_modules/vitest/vitest.mjs run` | **218 passed in 23 files** | 0 |
| Production build | `bun run build` | Compiled; `/staff/permits/[permitId]` is dynamic at 4.82 kB / 178 kB first load | 0 |
| Browser and API | `./node_modules/.bin/playwright test` | **11 passed in 26.5 s** | 0 |

## New unit coverage

`packages/rules-engine/src/completeness.test.ts` — **36 tests**:

- complete submission, missing field, optional field absent;
- missing document, category alternatives, unprocessed document, superseded-only document;
- conditional requirement explicitly false versus controlling answer absent;
- `all` / `any` / `not` with three-valued logic;
- accepted values, effective window exclusion, inclusive start date;
- numeric disagreement with both values preserved, tolerance, unit normalisation, non-comparison;
- duplicate keys, empty document categories, empty compound condition, empty configuration;
- duplicate document facts with conflicting and identical values;
- numeric condition against a numeric answer stored as text;
- unsupported checks, source listing, canonical JSON, fingerprint stability and change, and identical fingerprints
  for reordered documents and facts.

`apps/web/lib/completeness.test.ts` — **10 tests** on `useInMemoryDb()`:

- stored report and audit event for a complete submission;
- cached repeat with one row and one audit event;
- changed answer creates a second report and preserves the first;
- unprocessed document is not available;
- administrator-authored conditional requirement applies;
- latest report selection;
- another municipality cannot read the report;
- a changed answer marks the stored report stale until a re-run;
- recent checks are listed newest first from the summary columns;
- permit status and findings are unchanged.

`apps/web/lib/document-progress.test.ts` — **5 tests**: a ready sibling wins over a failed or queued document; failed
without a ready version; processing; no current version is missing, not processing; categories stay separate and
versions are summed.

## New browser and API coverage

`tests/e2e/application-completeness.spec.ts` — **3 tests**:

1. The panel runs against seeded permit `permit_011`, returns 200 with the specific `needs_human_review` outcome and a
   reason, both required documents present, the GET route returns the same stored check, and a re-run returns
   `cached: true`.
2. The standalone endpoint accepts a synthetic SFR snapshot, returns `persisted: false`, `usageRecorded: true`, schema
   `1.0`, outcome `incomplete`, and a valid fingerprint.
3. The standalone endpoint returns 404 for Cedarbrook's commercial type when called by Brightwater staff, and 403 for
   an applicant.

The complete browser suite still passes: cross-tenant isolation (2), draft-to-issuance and correction-to-issuance (1),
failure paths (4), uncertainty deep link (1), completeness (3).

## Phase 12 continuation (2026-12-09)

This addendum covers the applicant-readiness slice. The Phase 9 counts above describe that slice only.

| Check | Command | Result | Exit |
| --- | --- | --- | --- |
| Lint | `bun run lint` | No errors, no warnings | 0 |
| Typecheck | `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | No diagnostics | 0 |
| Unit and component | `node ./node_modules/vitest/vitest.mjs run` | **229 passed in 25 files** | 0 |
| Production build | `bun run build` | Compiled; `/portal/apply` 9.16 kB / 179 kB first load | 0 |
| Browser and API | `./node_modules/.bin/playwright test` | **13 passed in 29.4 s** | 0 |

New unit coverage:

- `packages/rules-engine/src/readiness.test.ts` — 8 tests: ready without a compliance claim, missing field and document
  actions, an unprocessed document, a value disagreement, a missing controlling answer, an unsupported check that does
  not block, a configuration defect, and an unreadable configuration.
- `packages/rules-engine/src/completeness-benchmark.test.ts` — 1 benchmark over 20 synthetic cases with 16 labelled
  gaps. Detection precision 1.00 and recall 1.00. The labels are hand-written; this is not real-world accuracy.
- `apps/web/lib/completeness.test.ts` — 2 new tests for the server wrapper: a malformed form configuration and a
  malformed document configuration each return a configuration-problem readiness view instead of an error.

New browser and API coverage: `tests/e2e/application-completeness.spec.ts` now has 5 tests. One creates a draft as the
demo applicant, calls the pre-check with no uploaded document, receives four missing-document items and a
`missing_information` overall state, confirms that the readiness-only GET returns the same state, confirms that no
completeness report was stored, and confirms that a Brightwater applicant receives 404. Another drives the wizard to
the Documents step with no upload, sees the four missing documents before the required-document gate, and uses “Skip
for now” to reach the pre-check. The lifecycle test now opens the wizard, uploads a plan, runs the pre-check, and sees
the readiness panel report “Ready to submit” with the disclaimer that it is not an approval.

## Not run

- Full seed count comparison after the schema change was not re-recorded; the e2e runner reseeded the isolated database
  successfully, and the seed is exercised by every browser run.
- No load test, concurrency test, accessibility audit, screen-reader pass, visual regression, penetration test, restore
  drill, or hosted deployment check.
- No external model provider test.

## Phase 13 continuation (2026-12-09)

This addendum covers the explicit architectural drawing model. The counts above describe earlier slices only.

| Check | Command | Result | Exit |
| --- | --- | --- | --- |
| Lint | `bun run lint` | No errors, no warnings (`--max-warnings=0`) | 0 |
| Typecheck | `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | No diagnostics | 0 |
| Unit and component | `node ./node_modules/vitest/vitest.mjs run` | **259 passed in 28 files** | 0 |
| Drawing benchmark | `./node_modules/.bin/tsx scripts/drawing-benchmark.ts` | 8 synthetic pages; 21/21 length dimensions, 6/6 references, 8/8 sheet-identity labels (7 sheets identified), 9/9 ratio/slope lines ignored, 1 inferred title; precision and recall 1.00 | 0 |
| Production build | `bun run build` | Compiled; `/staff/permits/[permitId]/review` 12 kB / 185 kB first load | 0 |
| Browser and API | `./node_modules/.bin/playwright test` | **15 passed in 28.4 s** | 0 |

New unit coverage:

- `packages/document-intelligence/src/drawing/dimensions.test.ts` — 19 tests for feet/inches and fractions, decimal
  feet, inches, metric values, dual units, OCR quote variants, labels, boundary values, invalid formats, ambiguous
  annotations, ratios, slopes, pitches, per-foot rates, bearings, areas, and rejection reasons.
- `packages/document-intelligence/src/drawing/model.test.ts` — 8 tests for sheet identity, index-inferred titles,
  measurements, rejected values, explicit references, unresolved targets, relationships, warnings, determinism, and the
  8-page synthetic benchmark.
- `apps/web/lib/drawing.test.ts` — 3 tests over generated PDFs through `extractPdf` and `normalizeBoxes`.

New browser and API coverage: `tests/e2e/drawing-intelligence.spec.ts` — 2 tests. The first opens the review workbench
for seeded permit `BLD-2026-0011`, selects the Drawing tab, sees the sheet identity and an explicit dimension, selects
the dimension, and confirms the panel announces its page and label. The seeded plan is one page, so a page change and
reference navigation are not exercised. The second requests the drawing model as Cedarbrook staff and confirms a
Brightwater document returns 404.

**Limitation:** all benchmark pages are synthetic. No real drawing set, OCR path, vector geometry, scale calibration,
keyboard/screen-reader pass, or visual review of the highlight overlay was tested. The benchmark's 21 length dimensions
exclude the roof pitch and per-foot slope by design; both are counted in the 9 ignored ratio/slope lines. The 1.00
figures are not real-world accuracy.

## Not run in this continuation

- Full load, concurrency, accessibility, security, restore, or hosted deployment checks.
- Any external model provider or OCR service.
- A real municipal drawing set or an authorised pilot evaluation.
