# Phase 7 — implementation status

**Milestone 1: product verification — 2026-12-08.** Baseline commit `1890369`. Environment: Windows 11 ARM64, Node
24.22.3, local Chromium through Playwright. No hosted deployment, external model, or authorised municipal data was
used.

Phase 7 changes the objective from feature count to verified reliability. This milestone establishes what exists, what
is actually exercised, what is only a screen, and what cannot truthfully be claimed. The authoritative feature list is
[`CAPABILITY_REGISTRY.json`](CAPABILITY_REGISTRY.json), not prose in this file.

## 1. What actually ran

| Check | Command | Result |
| --- | --- | --- |
| Lint | `bun run lint` | exit 0 after restoring the missing config; 2 errors and 1 warning fixed |
| Type check | `tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| Unit and component tests | `vitest run` | 140 passed in 18 files |
| Production build | `bun run build` | exit 0 |
| End-to-end | `playwright test` | 8 passed in 27.3s against a fresh seed and production build |
| Seed | isolated `DATABASE_PATH` + `tsx scripts/seed.ts` | 2 municipalities, 128 permits, 30 documents / 31 versions, 204 findings, 0 without a regulation section; 584ms |
| Deterministic benchmark | `tsx scripts/evaluate.ts` | 47/47 passed (`2026-12-08.bench-v1`): compliance 11/11, regulatory 13/13, security 14/14, workflow 9/9 |
| Showcase validation | `node scripts/check-site.mjs` | passed: 3 pages, 5 scripts, all local references resolve |
| Release script | `bun run verify` | exit 0 (now lint + typecheck + unit tests) |

The browser suite drives two complete lifecycles on separate applications (draft-to-issuance, correction-to-issuance),
four failure paths, two cross-tenant isolation cases, and the review page's evidence-conditions deep link. It does not
cover inspections, assignment, the audit chain, rate limits, or the assistant.

## 2. Capability baseline

46 capabilities are registered. Each entry records source files, automated coverage, the last successful verification,
external dependencies, known defects, security implications, customer value, and remaining work.

| Status | Count | Meaning |
| --- | --- | --- |
| Verified | 15 | exercised by a test or scripted check that ran on 2026-12-08 |
| Partially verified | 14 | some paths tested, others not |
| Implemented but untested | 6 | code compiles; nothing exercises it |
| Demonstration only | 1 | synthetic adapter, no external system |
| Missing | 6 | no implementation (OCR/CAD, incremental review, budgets, shadow mode, licensing, independent audits) |
| Externally blocked | 4 | needs a host, CI minutes, a model provider, or authorised data |

Verified capabilities: authentication, role permissions, tenant isolation, same-origin mutation checks, the lifecycle
state machine, staff intake and detail, the applicant wizard, corrections and re-review, the deterministic rules
engine, evidence verification, determination uncertainty and its panel, upload validation and private storage, the
Pages showcase, the build/typecheck/browser gates, and the lint gate.

The largest gaps between a screen and a capability are the staff queue and assignment, inspections scheduling and
results, administration surfaces, the assistant, and the workflow builder: all render, none is exercised.

## 3. Defects and debt removed

1. **The lint gate could not run.** `package.json` ran ESLint, `eslint` and `eslint-config-next` were installed, but no
   configuration file existed, so the command failed before reading a file. Restored `.eslintrc.json` with the Next
   core-web-vitals rules, fixed two unescaped apostrophes in JSX and one real `react-hooks/exhaustive-deps` warning
   (added the missing `activeDocument?.versionId` dependency rather than suppressing it), and added lint to
   `bun run verify`.
2. **The database schema claimed something false.** Its header said a Postgres translation with pgvector/PostGIS lived in
   `infrastructure/migrations/postgres/0001_init.sql`; that directory has never existed. The header now states that
   SQLite is the only implementation. ADR-002 records the correction.
3. **Customer-facing counts were stale.** README claimed 35 tests in 5 files, 7 Playwright tests, and 221 findings.
   Measured: 140 in 18 files, 8 Playwright tests, and 204 findings from an isolated fresh seed. The README, the status
   tracker, and the Phase 6 inventory language were corrected.
4. **Same-origin enforcement had no regression guard.** An audit found 28 mutating handlers, all calling
   `assertSameOrigin`. That is now a test (`apps/web/lib/api-mutation-security.test.ts`) that walks the route tree, so a
   new POST/PATCH/PUT/DELETE handler fails the suite until it checks the origin.

## 4. Audit findings deliberately left open

These are real and prioritised, but larger than a verification pass or dependent on a feature decision:

- `packages/document-intelligence/src/review.ts` has no unit test of its own (CL6-003): cache idempotency,
  supersession, and confirmed-finding survival are unproven.
- No browser coverage of inspections, staff assignment, the audit chain, rate limits, or the assistant.
- `review-plan.ts` is tested but unreachable from a screen (CL6-005).
- The regulatory compiler has no UI, no real corpus, and silently compiles one threshold per provision (CL6-004).
- `@civiclayer/evaluation` is wired to `scripts/evaluate.ts` but not to the staff evaluation screen, which reads seeded
  rows. Deleting it would remove the only measured benchmark; wiring it is the better task.
- No incremental review, processing budget, shadow mode, or pilot configuration.
- No hosted staging, no CI execution, no independent accessibility or security assessment.

## 5. What can truthfully be said today

CivicLayer is a working, locally verified demonstration of an evidence-first review architecture: two isolated
synthetic tenants, guarded human decisions, citation-gated findings, a complete draft-to-issuance and
correction-to-issuance lifecycle exercised in a browser, and reproducible gates. Its intelligence layer is tested at the
module level against synthetic material only. It has not been staging-tested, security-reviewed, accessibility-audited,
or measured against real municipal data, and it is not pilot-ready.

## 6. Next

Phase 7 Milestone 2 is the flagship permitting reference workflow, per the execution order. The highest-value first
tasks, in order:

1. CL6-003 tests around `runPermitReview` (cache, supersession, confirmed-finding survival) — it is the least-tested,
   highest-consequence file.
2. A labelled applicability suite with measured accuracy, including non-applicable and missing-fact cases.
3. Browser coverage for inspection scheduling and result recording.
4. Incremental review equivalence, starting with changed-document detection.
