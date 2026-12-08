# Phase 4 — Product audit

**Audit date: 2026-12-08.** Every classification below is based on reading the tree and running the checks in
`TEST_RESULTS.md`. Previous reports were not trusted.

Legend: **Verified** (inspected and run), **Unverified** (implemented, not run this pass), **Partial**,
**Demo only**, **Broken**, **Absent**.

---

## 1. Capability matrix

| Capability | Classification | Evidence |
| --- | --- | --- |
| Static showcase and interactive demonstration | **Verified live** | <https://uanirudh.github.io/civiclayer/> returns 200; all published files match `site/` byte-for-byte |
| Applicant wizard, draft, upload, submit | Unverified this pass | Implemented in `apps/web` and covered by existing Playwright specs, not re-run |
| Staff intake → review → approval → issuance | Unverified this pass | State machine and guarded transitions in `packages/contracts`; 9 lifecycle tests pass |
| Tenant isolation | Unverified this pass | Predicates and existing Playwright specs; no new tenant test written |
| Authentication (scrypt, hashed sessions, cookies) | Unverified this pass | `packages/auth`; not re-exercised |
| PDF text + bounding-box extraction | **Verified by unit tests** | `packages/document-intelligence/src/pdf/*`; evidence tests pass |
| OCR for scanned pages | **Absent** | Extraction reports `hasTextLayer: false` and the pipeline abstains |
| Citation gate (approved, effective section) | **Verified by inspection** | `review.ts`; skips findings without an approved, in-force citation |
| Evidence verification service | **Implemented and tested** | New `evidence-verification.ts`, 14 tests |
| Unsupported-number detection | **Implemented and tested** | Part of the new service; replaces an inline duplicate |
| Structured applicability decisions | **Implemented and tested, not wired** | New `applicability.ts`, 9 tests; the review path still uses the boolean `appliesWhen` |
| Deterministic rules engine | **Verified by unit tests** | 6 rule tests pass; 16 rules seeded |
| Real AI inference | **Unverified / unconfigured** | Provider exists; `AI_PROVIDER` defaults to `local`, and no endpoint or key is configured |
| Model routing, budgets, usage accounting | **Partial** | `ai_usage` table and `recordAiUsage` exist; no gateway, router, or spend enforcement |
| AI evaluation laboratory | **Partial** | Deterministic rule evaluation with precision/recall; no model benchmarks or held-out splits |
| Architectural drawing intelligence | **Partial (text only)** | Dimensions are read from extracted text; no line/geometry analysis |
| CAD/BIM imports | **Absent** | No IFC/DXF dependency |
| Regulatory knowledge graph | **Partial** | Regulations, sections, citations, effective dates; no definitions/exceptions graph |
| Regulatory change detection | **Absent** | No source retrieval or hashing job |
| Historical case retrieval | **Absent** | Findings and audit history exist; no case similarity search |
| Unified inbox, process mining, forecasting | **Absent / partial** | Dashboard KPIs exist; no process mining or forecasting |
| Pilot management | **Absent** | |
| Security hardening (rate limits, origin checks, headers) | **Partial** | Implemented in code; no independent audit, no dependency scanning in CI |
| Public backend deployment | **Absent, blocked** | No credentials or infrastructure |
| CI | **Configured, inert** | Workflows exist; Actions cannot start on this account (billing) |

## 2. Defects found

### D1 — Non-numeric measurements were coerced to zero (fixed)

`asNumber("tall")` returned `0`, because the fallback stripped every non-digit and parsed the empty string. A rule such
as `height_ft > 35` would therefore evaluate a descriptive value as `0` and **fail silently**, producing a potential
noncompliance finding from a value that was never a number. Fixed in `packages/rules-engine/src/units.ts`; the string
must now contain at least one digit or the fact is treated as missing. Covered by the applicability tests and by the
existing rule tests.

### D2 — Evidence rules were duplicated inside the review pipeline (fixed)

`review.ts` re-implemented excerpt matching and number support inline. Two copies drift. Extracted into
`evidence-verification.ts` and called from the pipeline.

### D3 — Applicability is boolean today (open)

`evaluateRule` treats "appliesWhen not met" and "cannot be evaluated" as two outcomes but cannot express
"potentially applicable" or "requires human interpretation". The new engine does; wiring it into evaluation changes
stored outcomes, so it needs a migration decision before it is enabled.

### D5 — Review cache ignored pipeline changes (fixed)

The review cache key combined the permit, document checksums, rule versions, provider, and model — but not the review
code. After the evidence layer changed, a run was served from cache with the old findings, which is exactly how stale
verification rules would survive a deploy. Fixed by including `REVIEW_PIPELINE_VERSION` in the hash; the next run
recomputes. Verified by forcing a fresh run against a copy of the seeded database.

### D4 — Watch: satisfied findings with no evidence are labelled "verified" (open)

A passed check on declared facts carries no document evidence. The pipeline preserves the historical label rather than
claiming evidence exists; the label itself is misleading and should be renamed to something like "determined from
declared facts".

## 3. Documentation drift found

- `docs/IMPLEMENTATION_STATUS.md` still says the application has no CI, which is no longer accurate; CI exists but cannot
  run on this account.
- Several Phase 2 documents describe OCR, graph retrieval, or forecasting as "next", which is still correct.

## 4. What is genuinely differentiated

1. The citation gate and evidence classification, not the LLM wrapper.
2. Deterministic rules with human-only legal transitions.
3. Tenant-scoped audit history and synthetic, labelled demo data.
4. A live public demonstration that does not require a backend.

Everything else is either standard SaaS plumbing or not built.
