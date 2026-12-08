# Phase 4 — Implementation status

**Snapshot: 2026-12-08.** This tracker covers only what this pass inspected, changed, and ran. It is deliberately
narrower than the Phase 4 brief, which spans eight milestones; starting with an honest audit is Milestone 1 of that
brief, not a substitute for it.

Authoritative application status: [`../IMPLEMENTATION_STATUS.md`](../IMPLEMENTATION_STATUS.md). Phase 3 record:
[`../phase3/IMPLEMENTATION_STATUS.md`](../phase3/IMPLEMENTATION_STATUS.md).

---

## 1. What was verified this pass

| Area | How it was verified | Result |
| --- | --- | --- |
| Repository state | `git log`, `git status`, tree inspection | `main` at `36a0174`, clean; no uncommitted application changes at audit start |
| Public showcase | `curl` + browser against <https://uanirudh.github.io/civiclayer/> | Live; 14/14 files byte-identical to `site/`; showcase and demo render; no console errors |
| TypeScript | `tsc -p apps/web/tsconfig.json --noEmit` | Exit 0 |
| Unit tests | `vitest run` | 58 tests in 7 files, all passing (was 35 in 5 before this pass) |
| Review pipeline source | `packages/document-intelligence/src/review.ts` | Citation gate, evidence excerpt check, unsupported-number check, and human-only transitions present |
| AI providers | `packages/document-intelligence/src/ai/provider.ts` | Local deterministic provider and an OpenAI-compatible provider with capability reporting; **no external provider configured**, so real inference is unverified |
| Rules engine | `packages/rules-engine/src/*` | Deterministic evaluation with `requires` and `appliesWhen`; no structured applicability decisions before this pass |
| Auth and tenancy | Route/API inspection and existing Playwright specs | First-party sessions, scrypt, tenant predicates, role checks; not re-driven in a browser this pass |

Not verified this pass: the Playwright suite, the production build, a hosted backend, any real model call, OCR, CAD/BIM
parsing, or a second browser engine.

## 2. What changed in this pass

| Change | Files | State |
| --- | --- | --- |
| Reusable evidence-verification service with quality classification and blocking checks | `packages/document-intelligence/src/evidence-verification.ts`, tests | Implemented, 14 tests |
| Evidence verification wired into the review pipeline, replacing inline checks | `packages/document-intelligence/src/review.ts` | Implemented, typechecked |
| Structured applicability engine with tri-state logic and five decision states | `packages/rules-engine/src/applicability.ts`, tests | Implemented, 9 tests; not yet called by the review path |
| Numeric coercion defect fixed: non-numeric text was parsed as `0` | `packages/rules-engine/src/units.ts` | Fixed, covered indirectly by applicability tests |
| Review cache now keyed on a pipeline version, so code changes invalidate cached findings | `packages/document-intelligence/src/review.ts` | Fixed, verified with a fresh run against a copy of the seeded database |
| Phase 4 audit documents | `docs/phase4/*` | Written |

## 3. Milestone status against the Phase 4 brief

| Milestone | Status | Notes |
| --- | --- | --- |
| 1. Verification and repair | **In progress, mostly done** | Audit complete; one real defect found and fixed; remaining defects listed in `PRODUCT_AUDIT.md` |
| 2. Live infrastructure | **Blocked** | No hosting account, database, object storage, or model credential is available. Nothing was purchased. See `BLOCKERS.md` |
| 3. Core intelligence upgrade | **Partial** | Evidence verification and applicability reasoning implemented and tested; model gateway/routing not built |
| 4. Advanced intelligence | Not started | Requires Milestone 3 and, for regulatory retrieval, authorised sources |
| 5. Reliability and evaluation | Not started | Existing evaluation harness covers deterministic rules only |
| 6. Municipality onboarding and operations | Not started | |
| 7. Product refinement | Not started | Public showcase remains as published in Phase 3 |
| 8. Pilot preparation | Not started | No customer, dataset, or authorisation exists |

## 4. Honest statement

CivicLayer is a working, tested demonstration of evidence-first review with a live public showcase. It is **not** a
SaaS product yet: it has no hosted backend, no real model inference, no managed database, and no pilot data. Nothing in
this pass changes that. What this pass adds is a tested evidence-classification layer and an applicability engine, plus
a confirmed defect fix — groundwork that the hosted milestones depend on.
