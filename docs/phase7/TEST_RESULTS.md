# Phase 7 — test results

## Environment

- Windows 11 ARM64, Git Bash, Node v24.22.3, Chromium via Playwright 1.50.
- Baseline commit `1890369`; all commands below ran against the working tree that became the Milestone 1 commit.
- No hosted deployment, external model, or real municipal data was involved.

## Commands and results

| # | Command | Result | Exit |
| --- | --- | --- | --- |
| 1 | `bun run lint` | 0 problems after the fixes in §2 | 0 |
| 2 | `tsc -p apps/web/tsconfig.json --noEmit` | no diagnostics | 0 |
| 3 | `vitest run` | **140 passed in 18 files** | 0 |
| 4 | `bun run build` | production build succeeded | 0 |
| 5 | `playwright test` | **8 passed in 27.3s**, fresh seed + production server on 127.0.0.1:3210 | 0 |
| 6 | `bun run verify` | lint, typecheck, and unit tests together | 0 |
| 7 | `tsx scripts/evaluate.ts` | `2026-12-08.bench-v1`: compliance 11/11, regulatory 13/13, security 14/14, workflow 9/9, **47/47** | 0 |
| 8 | `node scripts/check-site.mjs` | 3 pages, 5 scripts, all local references resolve | 0 |
| 9 | `tsx scripts/seed.ts` with isolated `DATABASE_PATH`/`STORAGE_LOCAL_DIR` | 2 municipalities, 128 permits, 30 documents, 31 versions, 204 findings, 0 without a regulation section; 584ms | 0 |

### What the browser suite covers

`tests/e2e/failure-paths.spec.ts` (4), `permit-lifecycle.spec.ts` (1 long lifecycle), `tenant-isolation.spec.ts` (2),
`review-uncertainty.spec.ts` (1). The lifecycle spec runs two separate applications: a new draft through intake,
department review, human approval with a reason, issuance, and the applicant's inspection request; and a seeded
correction candidate through notice, response, resolution, re-review, approval, and issuance.

### What the new unit test checks

`apps/web/lib/api-mutation-security.test.ts` walks `apps/web/app/api` (35 route files), filters the 28 handlers that
export POST, PATCH, PUT, or DELETE, and asserts each contains `assertSameOrigin(`. It also asserts the walk found at
least 30 route files and 25 mutating handlers, so an empty or broken traversal fails instead of passing.

This is a textual invariant, not a request-level CSRF test: it would be satisfied by a mention in a comment and does not
prove the call is reached on every path. It is recorded here as such.

## 2. Fixes required before the gates passed

| Problem | Evidence | Fix |
| --- | --- | --- |
| Lint could not run at all | `eslint` exited 2: "couldn't find a configuration file", although `eslint` and `eslint-config-next` were installed | Added `.eslintrc.json` (`next/core-web-vitals`); disabled `@next/next/no-html-link-for-pages`, which requires a Pages Router directory |
| 2 unescaped apostrophes | `react/no-unescaped-entities` in the permit detail page and the intake form | Used `&apos;` in the text |
| Missing hook dependency | `react-hooks/exhaustive-deps` in the review workbench's page-fetch effect | Added `activeDocument?.versionId` to the dependency array; no suppression |
| False Postgres claim | Schema header referenced `infrastructure/migrations/postgres/0001_init.sql`, which does not exist | Corrected the header; ADR-002 records the correction |
| Stale published counts | README said 35 unit tests / 5 files, 7 Playwright tests, 221 findings | Measured 140 / 18, 8, and 204 from an isolated fresh seed; corrected |

## 3. Measurements that are explicitly synthetic

The 47/47 benchmark runs deterministic components (compliance outcomes, regulatory compilation, security checks,
workflow validation) against authored fixtures and seed data. It is a regression signal, not evidence of accuracy on
real drawings, real codes, or real applications. No precision, recall, latency, or cost figure for a hosted model is
reported anywhere in Phase 7 Milestone 1 because none was measured.

## 4. Not run

- Accessibility: no axe run, keyboard sweep, or screen-reader pass.
- Security: no penetration test, dependency audit, or request-level CSRF test.
- Performance: no load, soak, or large-archive benchmark.
- Hosted staging: no deployment, so no smoke test against a real origin, TLS, object storage, or worker.
- Real data: no authorised municipal code, drawing, or application.
- Visual regression: the site check validates structure, not rendering.

## 5. Reproduce

```bash
bun run lint
bun run typecheck
bun run test
bun run build
bun run test:e2e          # needs the build from the previous step
./node_modules/.bin/tsx scripts/evaluate.ts
node scripts/check-site.mjs
```

For the seed measurement, use an isolated database and storage directory so the demonstration data is untouched:

```bash
DATABASE_PATH=/absolute/path/seed-check.db \
STORAGE_LOCAL_DIR=/absolute/path/seed-check-storage \
./node_modules/.bin/tsx scripts/seed.ts
```
