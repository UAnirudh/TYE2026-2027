# Phase 4 — Test results

**Executed: 2026-12-08.** Windows 11 ARM64, Node 24.22.3. Commands were run in this pass; results are copied from the
terminal, not reconstructed.

---

## 1. Commands and results

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (whole app + packages) | `node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit` | **Exit 0**, no diagnostics |
| Unit tests | `node ./node_modules/vitest/vitest.mjs run` | **58 passed in 7 files** |
| Static site validation | `node scripts/check-site.mjs` | Passed: 3 pages, 5 scripts, all local references resolve |
| Hosted showcase | `curl` against <https://uanirudh.github.io/civiclayer/> | 200 for pages and assets; 404 for unknown paths; files byte-identical to `site/` |
| Hosted rendering | Browser | Showcase and demo render; no console errors |

### Test files

```
apps/web/lib/service-request-catalog.test.ts        6
packages/rules-engine/src/evaluate.test.ts          6
packages/rules-engine/src/applicability.test.ts     9   (new)
packages/contracts/src/lifecycle.test.ts            9
packages/document-intelligence/src/evidence-verification.test.ts  14 (new)
packages/workflow-engine/src/validate.test.ts       5
packages/document-intelligence/src/evidence.test.ts 9
```

## 2. What the new tests prove

**Evidence verification (14 tests).** A finding is `verified` only when the document, version, page, excerpt, and an
approved in-force citation all match. The suite rejects: a wrong page, a superseded version, an unapproved regulation, a
regulation superseded before submission, a regulation effective after submission, a citation with no section text, and a
document that cannot be loaded. It downgrades, rather than rejects, an unmatched excerpt, an unsupported number, unusable
highlight coordinates, and a missing excerpt. It marks a contradictory finding `rejected` and an evidence-free actionable
finding `missing`.

**Applicability (9 tests).** Applicable when all conditions are met; not applicable on a definitive mismatch;
insufficient information when a required fact is absent; potentially applicable when a condition cannot be resolved;
human interpretation when an interpretive condition is met; a definitive non-match beats an interpretive match;
non-numeric text does not satisfy or fail a numeric condition; membership and containment operators behave.

## 3. Review pipeline integration check

`runPermitReview` was executed against a throwaway copy of the seeded database (`DATABASE_PATH` pointed at a copy; the
copy was deleted afterwards). Permit `BLD-2026-0015` (`SUBMITTED`) produced **21 findings in 16 checks**, provider
`local`, `cached: false`, with **18 verified and 3 unverified**. The three unverified findings are the ones whose check
did not run because a required measurement was missing; their explanations carry the reviewer note saying so. This is
the first run through the new evidence-verification path; the earlier attempt returned a cached result, which exposed
the cache defect below.

## 4. Defects fixed during this pass

`asNumber("tall")` previously returned `0`, which made `height_ft > 35` fail deterministically on a non-numeric value and
could produce a false finding. It now returns `null`, so the rule abstains. Found by the new applicability test; the fix
also changes `evaluateRule`, whose existing 6 tests still pass.

The review cache key omitted the pipeline version, so a code change could keep serving findings produced by the old
logic. `REVIEW_PIPELINE_VERSION` is now part of the hash. Confirmed by observing a cached hit before the change and a
fresh run after it.

## 5. Not run in this pass

| Not run | Consequence |
| --- | --- |
| Playwright end-to-end (7 specs) | The review-pipeline wiring of evidence verification is typechecked but not exercised through a browser |
| `next build` | No production bundle was produced this pass |
| Any real model call | No provider is configured; inference remains unverified |
| OCR, CAD/BIM, graph retrieval | Not implemented |
| axe, Lighthouse, keyboard-only, second browser | No accessibility or performance claim is possible |
| Hosted backend smoke test | No backend is deployed |

## 6. How to reproduce

```bash
node ./node_modules/typescript/bin/tsc -p apps/web/tsconfig.json --noEmit
node ./node_modules/vitest/vitest.mjs run
node scripts/check-site.mjs
```
