# Phase 6 — test results

Environment: Windows 11 ARM64, Node v24.22.3, Git Bash. Run from the repository root, starting at
commit `98779c6` plus the Phase 6 working tree.

Phase 6 began by running the two checks Phase 5 skipped. Both pass, which is the first evidence that
the Phase 5 schema and pipeline changes did not break the application.

## 1. Production build

```
bun run build
```

Exit 0. Next.js 15.5.29 compiled successfully and generated 32/32 static pages, no errors.

## 2. End-to-end suite (not run in Phase 5)

```
./node_modules/.bin/playwright test
```

**7 passed in 28.9 s**, exit 0, against a production build and a freshly seeded isolated database
(`data/e2e/civiclayer-e2e.db`).

| Test | Result |
| --- | --- |
| Invalid upload rejected, draft cannot continue | pass (2.6 s) |
| Unsigned declaration blocks submission in UI and API | pass (2.4 s) |
| Plan reviewer cannot approve via UI or API | pass (1.1 s) |
| Approval blocked while findings await disposition | pass (1.9 s) |
| Draft-to-issuance plus correction-to-issuance lifecycle | pass (10.1 s) |
| Staff cannot read another municipality's permits or documents | pass (3.1 s) |
| Applicants only see their own municipality and records | pass (3.7 s) |

This is the strongest verification in the repository: a real PDF upload, a full permit lifecycle, a
correction cycle, four failure paths, and two tenant-isolation checks in a browser against a
production build.

## 3. Unit and integration tests

```
node ./node_modules/vitest/vitest.mjs run
```

**138 tests passed in 17 files**, exit 0. Phase 5 ended at 129 tests in 15 files.

New in this phase:

| File | Tests | Covers |
| --- | --- | --- |
| `apps/web/lib/finding-uncertainty.test.ts` | 6 | Defensive parsing of stored uncertainty, posture labels, condition ordering |
| `apps/web/components/review/finding-uncertainty-panel.test.tsx` | 3 | Rendered panel: abstention text, unresolved conditions, "all met" state |

### Two harness defects found while doing this

1. **`.test.tsx` files were never executed.** `vitest.config.ts` matched only `**/*.test.ts`, so the
   new panel test was silently skipped while the suite still reported success. This is exactly the
   failure mode a test count hides: a file that exists but never runs. The include pattern now covers
   `{ts,tsx}` for both `apps` and `packages`.
2. **The `@/` alias and JSX runtime were missing under vitest.** With the file finally collected it
   failed to resolve `@/lib/...`, then failed with `React is not defined` because the Next tsconfig
   uses `"jsx": "preserve"` and esbuild fell back to `React.createElement`. Both are now configured in
   `vitest.config.ts`.

Before this fix, the suite would have reported green for a component that had never been rendered.

## 4. Type check

```
node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit
```

Exit 0.

## 5. Deterministic benchmark

```
./node_modules/.bin/tsx scripts/evaluate.ts
```

47/47 cases pass, gate pass against the previous baseline. Unchanged by this phase because no
deterministic component changed.

## 6. Review pipeline data path in a seeded environment

The end-to-end seed runs the real review pipeline. Querying the isolated database afterwards:

| Measure | Value |
| --- | --- |
| Findings | 204 |
| Findings carrying a determination | 203 |
| Posture: supported | 67 |
| Posture: needs human confirmation | 81 |
| Posture: abstained | 55 |

The single finding without a determination is a legacy seed row inserted before the column existed,
which is expected. This confirms the column, the INSERT, and the pipeline agree in a seeded
environment rather than only in a unit test.

## 7. Not run in this phase

- `eslint` — no lint gate exists in CI and it was not run here.
- No accessibility audit (axe or a manual keyboard sweep).
- No load, soak, or failure-injection test.
- No security assessment, penetration test, or dependency audit.
- No test against a hosted deployment, a real municipal code, real drawings, or an external model.
- The uncertainty panel is covered by a jsdom render test. It is not asserted in the end-to-end suite,
  and no screenshot was taken.

Nothing here supports a claim of production readiness or accuracy on real applications.
