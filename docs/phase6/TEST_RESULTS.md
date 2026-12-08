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

## 8. Follow-up pass — abstention tone and the conditions panel

Requested change: an abstention must not read as a violation, and the panel had to be confirmed in a
browser rather than only in jsdom.

| Check | Result |
| --- | --- |
| `postureTone("abstained")` | `neutral` (was `danger`); the return type no longer admits `danger` |
| `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | exit 0 |
| `node ./node_modules/vitest/vitest.mjs run` | 138 passed in 17 files, exit 0 |
| `bun run build` | exit 0 |
| `playwright test` | 8 passed, including `review-uncertainty.spec.ts`, against a fresh seed and production build |
| Panel in Chromium against a seeded copy | rendered, see below |

What the browser session showed, on `permit_011` (`BLD-2026-0011`) at `127.0.0.1:3301`:

- the deep link `?finding=…` selects the finding and renders the panel;
- heading `EVIDENCE CONDITIONS`, badge `Not concluded`, computed `color: rgb(71, 85, 105)` on
  `rgb(241, 245, 249)` — the neutral badge, not the danger badge;
- one outstanding condition (`Cited document region is located`) with its explanation;
- `WOULD RESOLVE IT` lists one item, matching the one condition.

### A defect the browser session exposed

The first seeded render listed five unknown conditions. Three had details like "The citation was not
re-examined for this record" and "Numbers in the finding were not checked" — checks that never ran,
because verification short-circuits when the trail is unusable. The panel presented them as unresolved
gaps and asked for an approved regulation section and a code edition the finding already had.

Fixed in `uncertainty.ts`: conditions are kept only when their verification check exists, and
`resolvingInformation` iterates that same list. Because review runs are cached on inputs,
`REVIEW_PIPELINE_VERSION` moved `reasoning-v3` → `reasoning-v5`; a re-run without the bump returned the
cached report and the old assessment, which is the stale-cache failure the phase-4 decision predicted.
After the bump the seeded record carries four conditions (one outstanding) and one resolving item.

### End-to-end coverage (CL6-013)

`tests/e2e/review-uncertainty.spec.ts` signs in as Cedarbrook staff, opens
`/staff/permits/permit_011?tab=findings`, and follows the finding card's own link, so the `?finding=` URL
is one the record produced rather than a hardcoded identifier. It asserts the evidence-conditions region,
the `Not concluded` posture, the abstention reason, exactly one outstanding condition, and exactly one
`Would resolve it` item. A page without the panel fails the test.

### Not verified here

Screenshot capture in the preview panel cropped the right-hand pane, so no image is kept as evidence —
the browser confirmation above is the rendered DOM and its computed styles. No accessibility audit was
run, and the panel was not exercised with a screen reader.
