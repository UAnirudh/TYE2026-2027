# Phase 6 — capability inventory

Classifications used, strongest evidence first:

- **Locally verified (end-to-end)** — exercised in a browser against a production build by the
  Playwright suite, with an isolated seeded database.
- **Locally verified (unit)** — covered by a unit or integration test in this repository.
- **Implemented, unverified** — code exists and compiles; no test drives the behaviour end to end.
- **Demonstration only** — static or synthetic, no server capability behind it.
- **Partially implemented** — some paths work, others are absent.
- **Not implemented** — no code.

No capability in this repository is staging-verified or independently production-validated, because
there is no hosted deployment and no authorised municipal pilot.

## Identity, tenancy, and authorisation

| Capability | Status | Evidence | Limitations |
| --- | --- | --- | --- |
| Email/password auth, scrypt hashing, hashed session tokens | Locally verified (end-to-end) | Login is a precondition of all 7 e2e tests | No MFA, SSO, or hardware keys |
| Role permissions, server-side checks | Locally verified (end-to-end) | "plan reviewer cannot approve" test | Permission matrix is small; no per-record grants beyond membership |
| Cross-tenant isolation | Locally verified (end-to-end) | Two isolation tests (staff and applicant) | Cover permits, documents, search, CSV, portal pages; not an exhaustive endpoint audit |
| Invitations, password reset, email verification | Implemented, unverified | `packages/auth` | Email delivery is not wired to a real provider |

## Core permitting

| Capability | Status | Evidence | Limitations |
| --- | --- | --- | --- |
| Draft-to-issuance lifecycle with guarded human transitions | Locally verified (end-to-end) | Lifecycle test | Single permit type family in the demo |
| Correction notice, applicant response, resubmission, re-review | Locally verified (end-to-end) | Lifecycle test | No multi-notice concurrency test |
| Applicant portal (status, upload, messaging) | Locally verified (end-to-end) | Lifecycle and isolation tests | Mobile layout not audited |
| Staff queue, assignment, intake, review workbench | Locally verified (end-to-end) | Review and approval-blocked tests | No bulk actions |
| Inspections | Implemented, unverified | `apps/web/app/staff/inspections` | No end-to-end test of scheduling or results |
| Resident service requests | Partially verified | Route, seed, transition unit tests | No e2e; duplicate detection untested |
| Business licensing, public records, code enforcement | Not implemented | — | Only permit and service-request records exist |

## Intelligence

| Capability | Status | Evidence | Limitations |
| --- | --- | --- | --- |
| Deterministic rule engine with three-valued applicability | Locally verified (unit) | `packages/rules-engine` tests, benchmark suite | Rules are hand-authored for the demo |
| Evidence verification (document, version, page, excerpt, coordinates, citation, code edition, numbers) | Locally verified (unit) | 14 tests | Text-layer PDFs only |
| Reasoning trace | Locally verified (unit) | 8 tests | Not rendered in any screen |
| Determination uncertainty | Locally verified (unit + render) | 9 package tests, 6 parser tests, 3 render tests, 203 stored records | Not asserted in e2e |
| Review planning | Implemented, unverified | `review-plan.ts`, 11 tests | Not reachable from the UI |
| Regulatory compiler (extraction, guard language, draft rules, generated tests, workbench) | Locally verified (unit) | 34 tests; 13 benchmark cases | No UI, no real code corpus, one threshold per provision |
| AI evaluation harness and regression gate | Locally verified (unit) | 9 tests, 47/47 benchmark | Deterministic components only; no held-out split |
| Review pipeline orchestration | Locally verified (data) | 204 findings in the e2e database, 203 with determinations | `review.ts` has no unit test of its own |
| External model inference | Not verified | `AI_PROVIDER=local` | No provider configured; nothing tested against a hosted model |
| Assistant / chat | Implemented, unverified | `packages/document-intelligence/src/assistant.ts` | Retrieval quality unmeasured |
| OCR, CAD/BIM, drawing geometry | Not implemented | — | Scanned pages abstain |
| Evidence dependency graph | Not implemented | — | Per-finding evidence rows only |
| Incremental compliance re-analysis | Not implemented | — | Reviews re-run in full |
| Confidence calibration | Not implemented | — | Deliberately no percentages are shown |

## Workflow and integrations

| Capability | Status | Evidence | Limitations |
| --- | --- | --- | --- |
| Workflow graph validation | Locally verified (unit) | 5 unit tests, 9 benchmark cases | — |
| Workflow execution | Implemented, unverified | `packages/workflow-engine/src/execute.ts` | No end-to-end execution test |
| Workflow builder and debugging studio | Implemented, unverified | `apps/web/app/staff/workflows` | No execution inspector |
| Government system integrations | Demonstration only | `packages/integrations`, settings screens | No sandbox or production system contacted |

## Operations and delivery

| Capability | Status | Evidence | Limitations |
| --- | --- | --- | --- |
| SQLite schema and idempotent column migration | Locally verified (data) | Applied to a version-3 database copy | Single-node only |
| Postgres production path | Not implemented | SQL draft exists | Never executed |
| GitHub Pages showcase | Verified reachable | HTTP 200, 35,333 bytes | Static synthetic demo; not the product |
| Hosted full-stack deployment | Not implemented | — | No hosting account |
| CI | Blocked | — | GitHub Actions blocked by billing |
| Accessibility conformance | Not assessed | — | No audit performed |
| Security certification | Not applicable | — | No audit; must not be claimed |

## Summary

Three things are true at once and should not be blurred:

1. The **core permitting lifecycle and tenant isolation are genuinely tested end to end**.
2. The **intelligence layer is tested at the module level** and has been exercised against a real
   seeded database, but most of it is not reachable from a screen.
3. **No external validation of any kind has occurred** — no hosted deployment, no real municipal
   code, no model provider, no security review.
