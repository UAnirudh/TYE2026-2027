# Phase 4 — Blockers

**Snapshot: 2026-12-08.** Each blocker states what it prevents and the exact action that would clear it. Nothing here
was worked around by inventing a deployment or a credential.

---

## 1. Blocking the hosted milestones

### B1. No hosting credentials or infrastructure

- **Prevents:** Milestone 2 (live staging), any hosted end-to-end test, a verified full-stack URL.
- **State:** no Railway, Render, Fly.io, Neon, Supabase, or cloud account is configured in this environment; no API token
  or project id exists. No service was purchased.
- **Needs:** the owner's authorisation to create an account and enter payment details (or an existing account token),
  plus a decision on region and data residency.
- **What is ready:** the container shape, environment-variable names in `.env.example`, the migration plan, and the
  health-check requirements.

### B2. The database is still `node:sqlite`

- **Prevents:** a portable hosted deployment. Managed hosts do not provide a persistent local disk with a single writer.
- **Scope:** driver swap, schema port (`jsonb`, `timestamptz`, `tsvector`), migration runner, connection pooling, and a
  re-run of the tenant-isolation suite. Estimated as the largest single engineering item in Milestone 2.
- **Deliberately not started:** without a target database to test against, a blind rewrite would be unverifiable.

### B3. No real model provider is configured

- **Prevents:** real AI inference, model benchmarks, routing comparisons, cost measurement.
- **State:** `AI_PROVIDER` defaults to `local`; no `AI_BASE_URL`, `AI_API_KEY`, or model names are set. The
  OpenAI-compatible provider is implemented (including probe, timeout, and external-document authorisation) but has never
  made a call in this environment.
- **Needs:** either a local Ollama install with a pulled model (free, private, no agreement needed) or an API key under an
  explicit authorisation. Pulling model weights downloads gigabytes and was not done unprompted.

### B4. GitHub Actions cannot start on this account

- **Prevents:** CI enforcement and the Actions-based Pages workflow.
- **State:** confirmed 2026-12-08. Jobs fail before any step with a billing/spending-limit annotation. The public site is
  therefore published from the `gh-pages` branch instead.
- **Needs:** the owner fixes Billing & plans, then switches the Pages source back to GitHub Actions if desired.

## 2. Blocking credible product claims

### B5. No OCR

Scanned pages are detected and the pipeline abstains. Any claim of scanned-drawing review would be false until an OCR
implementation and tests exist.

### B6. No geometry or CAD/BIM analysis

Dimensions come from extracted text. Lines, symbols, and IFC entities are not parsed. Architectural drawing intelligence
(Phase 4 Milestone 4) is not started.

### B7. No authorised municipal data or measured accuracy

All regulations, drawings, and applications are synthetic. There is no reviewer-agreement study, no ground truth, and no
accuracy figure on real applications. Any accuracy claim would be fabrication.

### B8. No independent security or accessibility assessment

No penetration test, dependency scan in CI, axe run, or screen-reader test. No certification exists and none may be
claimed.

### B9. No process-mining, forecasting, or pilot-management data

These features require workflow history at a volume the synthetic seed does not provide, and a pilot to validate them.

## 3. Verification gaps (not blockers, but open)

- The Playwright suite was not run in this pass; only unit tests and typecheck were.
- The new applicability engine is not called by the review pipeline yet.
- No second browser engine or mobile hardware was tested for the hosted showcase.
- The hosting comparison is one day old and has not been re-verified provider by provider.
