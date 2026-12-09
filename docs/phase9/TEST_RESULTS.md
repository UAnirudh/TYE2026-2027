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

## Not run

- Full seed count comparison after the schema change was not re-recorded; the e2e runner reseeded the isolated database
  successfully, and the seed is exercised by every browser run.
- No load test, concurrency test, accessibility audit, screen-reader pass, visual regression, penetration test, restore
  drill, or hosted deployment check.
- No external model provider test.
