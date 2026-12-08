# Phase 4 — Architecture

**Snapshot: 2026-12-08.** Describes what exists in the tree today, then the target for a hosted pilot. Anything labelled
"target" is not built.

---

## 1. Current architecture (verified)

```
apps/web (Next.js 15.5 App Router, Node 24 runtime)
  ├─ app/(marketing)         public pages
  ├─ app/(auth)              signup, login, verification, reset
  ├─ app/staff/**            staff workspace (review, regulations, evaluations, audit)
  ├─ app/portal/**           applicant portal and wizard
  ├─ app/api/v1/**           route handlers, Zod-validated, same-origin on mutations
  └─ lib/**                  queries, jobs, storage, seed

packages/
  ├─ contracts               lifecycle states, roles, verification labels (Zod)
  ├─ database                node:sqlite schema (~70 tables), repository, audit chain
  ├─ auth                    scrypt hashing, opaque hashed sessions
  ├─ rules-engine            deterministic rule evaluation + applicability (new)
  ├─ document-intelligence   PDF extraction, evidence location, review pipeline,
  │                          assistant, evaluation harness, AI provider, evidence
  │                          verification (new)
  ├─ workflow-engine         graph validation and deterministic execution
  ├─ integrations            adapter interfaces (storage, property, notifications)
  └─ ui                      design-system components and status labels

site/                        dependency-free static showcase + browser-local demo
                             published from the gh-pages branch
```

**Runtime choices that must not drift:** Node 24 (not Bun) because the data layer uses `node:sqlite`; a single Node
process with an in-process job loop; private local document storage with traversal checks; deterministic AI provider by
default.

## 2. Intelligence pipeline (verified today)

```
upload → signature check → PDF text + boxes → classification → field extraction
      → facts with provenance → deterministic rules → citation gate
      → evidence verification → finding (advisory) → human disposition
```

New this pass:

- **Evidence verification** (`evidence-verification.ts`) is a pure function of the claim, the cited page snapshot, the
  regulation snapshot, and the application date. It returns eight checks, a quality class
  (`verified`/`partially_verified`/`unverified`/`contradictory`/`missing`), blocking failures, and whether the trail can
  support a confirmed result. The review pipeline calls it and prefixes reviewer notes with its limitations.
- **Applicability reasoning** (`applicability.ts`) answers "does this requirement apply?" separately from "is it
  satisfied?", with tri-state conditions and five decisions: applicable, not applicable, potentially applicable,
  insufficient information, requires human interpretation. It is tested but **not yet wired** into `evaluateRule`,
  because that changes stored outcomes and needs a migration decision.

## 3. Target architecture for a hosted staging environment

```
browser ──▶ Node 24 container (Next.js server + route handlers)
                 │            │
                 │            └──▶ worker process (same image, job loop)
                 ▼
         managed Postgres (pgvector)   private object storage (signed URLs)
                 │
                 └──▶ model gateway ──▶ local Ollama  OR  authorised hosted model
```

What that requires, none of which exists yet:

1. **Postgres migration.** Replace `node:sqlite` with a `pg` driver, port the schema (`jsonb`, `timestamptz`,
   `tsvector`), add a migration runner, and re-run the isolation suite. This is the largest single piece of work in the
   hosting milestone and must not be hand-waved as configuration.
2. **Worker separation.** The in-process loop becomes a supervised second process with persisted job state.
3. **Object storage adapter.** The local-storage adapter is the extraction point; signed URLs must be verified end to
   end.
4. **Model gateway.** Capability-aware routing, per-task configuration, timeouts, retries, usage accounting against
   `ai_usage`, and spending limits. Not built.
5. **Observability.** Request/metric logging, job depth, provider latency, error tracking. Not built.

## 4. Environment model

| Environment | State | Data | Purpose |
| --- | --- | --- | --- |
| Public showcase | **Live** | Synthetic, browser-local, no backend | Evaluate the product story and demo |
| Local development | **Working** | Synthetic seed | Development and tests |
| Hosted staging | **Absent** | Synthetic only | Would validate the hosted stack |
| Production | **Absent** | Authorised municipal records only | Future, after readiness review |

Environment selection must be explicit. The static demo must never claim to be the live service, and the live service
must never silently fall back to demo data.

## 5. Hosting shortlist

The detailed comparison in [`../deployment/PRODUCTION_HOSTING_COMPARISON.md`](../deployment/PRODUCTION_HOSTING_COMPARISON.md)
was researched on 2026-12-07 and is one day old at the time of this audit; it has not been independently re-verified.
The short version for a staging environment:

- **Compute:** Railway or Render, roughly $5–7/month for a small always-on service; Fly.io if scale-to-zero matters more.
- **Database:** Neon free tier for development (scale-to-zero, no card) or Supabase if auth/storage are wanted; a paid
  tier with backups is required before any pilot.
- **Model:** local Ollama on the developer machine for development; a hosted OpenAI-compatible endpoint only under a
  data-processing agreement and an explicit tenant setting.

Nothing was purchased, and no account was created.

## 6. What would make this architecture credible

A hosted staging deployment that runs the existing lifecycle end to end on Postgres, with one real model configured and
evidence verification active, plus a failure-injection suite. Until then the architecture is sound but unproven beyond
the laptop.
