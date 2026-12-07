# Implementation status

**Snapshot: 2026-12-07.** This file records what exists in the working tree at that time. It is deliberately conservative:
a file being present is not proof that a flow works, and no test suite has been run. If the tree has moved since this
snapshot, the tree wins.

Verification method for this pass: directory and file inspection, code reading, and import searches. No server was
started and no test was executed for this document. The most recent development checks recorded earlier were:
`tsc --noEmit` passing before later UI work landed, and a seed run reporting 126 permits, 29 documents, and 214 findings.
Those are historical observations, not guarantees for the current tree.

---

## 1. Milestones

| Milestone | Status | What exists | What is missing |
| --- | --- | --- | --- |
| **0. Research and planning** | **Substantially complete** | Market, competitor, workflow, regulatory, and source-registry research; PRD; architecture; ADRs; this tracker; `AGENTS.md`; README; API, security, operations, limitations docs | Continuous refresh as the product changes; no formal roadmap separate from the PRD |
| **1. Foundation** | **Implemented for the demo** | Bun workspace; strict TS; design tokens and UI kit; SQLite schema (60+ tables); auth (scrypt, sessions, signup, verification, reset); roles/permissions; security headers; seed/reset scripts | Production DB/queue/storage; MFA/SSO; automated isolation tests |
| **2. Core permitting** | **Partial** | Lifecycle contract (20 trigger types, 19 configured transitions; `staff.resolve_corrections` is declared but not configured); guarded transitions; assignment; permit creation service; staff shell; dashboard computed from records; login | Permit list, detail, new-permit screens; permit HTTP API; bulk actions; saved views; my-work/inbox |
| **3. Document intelligence** | **Partial (backend)** | Private local storage; immutable versions; checksums; PDF text + bounding-box extraction; classification; field extraction; async processing job; failure handling; seed plan sets | HTTP upload endpoint; signed file-serving route; PDF.js viewer; annotations; version comparison; OCR; malware scan |
| **4. AI and regulations** | **Partial** | Knowledge schema/FTS; 25 regulations; 16 rules; rule evaluator; citation gate; evidence validation; review runs with idempotency; findings; dispositions; assistant; evaluation harness; knowledge/admin UI pages | Review workbench UI; production evaluation data; external provider verification; rule-authoring UI; retrieval tuning |
| **5. Complete review cycle** | **Partial (backend/data)** | Correction notices/items/responses; applicant resubmission transition; re-review on new inputs; approval preconditions; audit events; notifications | Portal screens; correction composer UI; item-by-item resolution UI; end-to-end browser flow; Playwright spec |
| **6. Operations** | **Partial** | Dashboard KPIs/charts/queues/activity/CSV; notifications; inspection schema/seed; admin settings/audit pages present | `/staff/analytics`; inspection UI/calendar; applicant messages; reviewer filters; forecast UI; alerting |
| **7. Advanced** | **Partial** | Workflow engine (14 node types, validation, executor, templates); workflow builder pages and save/validate/publish/test APIs; agents/evaluations pages; integration adapters | Real permit execution from workflows; agent configuration CRUD; live integrations; webhooks; platform console |
| **8. Quality and demo** | **Partial** | Reproducible fictional seed; demo accounts; documentation set | All automated tests; E2E acceptance; accessibility audit; security review; performance measurement; public deployment (intentionally not done) |

---

## 2. Package status

| Package | Status | Evidence / notes |
| --- | --- | --- |
| `@civiclayer/contracts` | Implemented | Lifecycle transitions, 8 roles, 42 permissions, Zod schemas, formatters |
| `@civiclayer/database` | Implemented for SQLite | Schema v1, query helpers, transactions, audit chain, jobs, rate limits, analytics |
| `@civiclayer/auth` | Implemented | scrypt, opaque tokens, RBAC helpers |
| `@civiclayer/rules-engine` | Implemented | Typed rules, units, 16-rule fictional library |
| `@civiclayer/workflow-engine` | Implemented | Validation, deterministic executor, two templates |
| `@civiclayer/integrations` | Partial | Local storage/email/CSV/fixtures implemented; S3/ArcGIS/Socrata unverified; Accela/OpenGov/SMTP stubs |
| `@civiclayer/document-intelligence` | Implemented core, untested | PDF extraction, classification, fields, retrieval, review, assistant, evaluation; no OCR |
| `@civiclayer/ui` | Implemented | Tokens-based components, Radix primitives |
| `@civiclayer/web` | Partial | Shell, dashboard, auth, marketing, knowledge/admin/workflow screens; core permit/portal screens missing |

---

## 3. Routes present

### Pages (snapshot)

| Area | Routes |
| --- | --- |
| Marketing | `/`, `/product`, `/solutions/permitting`, `/solutions/inspections`, `/solutions/licensing`, `/security`, `/about`, `/demo`, `/contact` |
| Auth | `/login` |
| Staff | `/staff/dashboard`, `/staff/knowledge`, `/staff/workflows`, `/staff/workflows/[id]`, `/staff/agents`, `/staff/evaluations`, `/staff/departments`, `/staff/permit-types`, `/staff/forms`, `/staff/regulations`, `/staff/integrations`, `/staff/audit`, `/staff/settings`, `/staff/help` |

**Missing but required by the brief:** `/signup`, `/forgot-password`, `/reset-password`, `/portal/*`,
`/staff/permits`, `/staff/permits/[permitId]`, `/staff/permits/[permitId]/review`, `/staff/permits/new`,
`/staff/review`, `/staff/my-work`, `/staff/inspections`, `/staff/applicants`, `/staff/inbox`, `/staff/analytics`,
`/platform`, and `/docs/limitations` (the footer links to it, but it is not a page).

The login page links to `/signup` and `/forgot-password`, which currently 404. This is a known defect.

### API (snapshot)

Implemented: auth (login, logout, signup GET/POST, verify-email, password-reset POST/PUT), notifications GET/POST,
search GET, assistant POST, analytics CSV GET, workflows GET/PATCH + validate/publish/test, evaluations run POST.

Not implemented: permits/documents/findings/corrections/knowledge-sources/inspections/audit HTTP endpoints, document
upload/download. See [`API.md`](API.md) for details.

---

## 4. Verified backend capabilities

These are supported by code reading and, for some, earlier development runs. They are **not** covered by an automated
suite.

- **Schema and migration:** all tables created idempotently; foreign keys, WAL, busy timeout; FTS5 virtual table.
- **Seed:** deterministic fictional tenant; 126 permits by `STATUS_PLAN`; 25 regulations; 16 rules; 20 applicants;
  8 staff + platform operator; 5 departments; 5 permit types; correction notices for real confirmed findings; inspections;
  workflow definitions; evaluation cases; audit events. Earlier run: 29 documents, 214 findings, ~333ms.
- **PDF extraction:** text, page geometry, bounding boxes, text-layer detection; PDF/PNG/JPEG signature checks.
- **Field extraction:** conservative, evidence-linked; values include page, excerpt, bbox, method, verification status.
- **Review:** input-hash idempotency; citation gate; evidence validation; numeric-consistency check; pending findings
  superseded on re-run; confirmed findings preserved; agent/AI usage records; audit events.
- **Assistant:** approved-source retrieval, citations, abstention, injection notice, permit access check.
- **Rules:** 16 rules covering documents, zoning, ADU, administrative, revision age, energy edition.
- **Workflow:** graph validation including cycles-through-pauses and required human approval; deterministic executor;
  publish refuses a graph with no human approval node.
- **Auth:** scrypt hashes, hashed tokens, cookie flags, origin checks, rate limits, session revocation on password reset.
- **Audit:** per-tenant SHA-256 chain and verification helper.
- **Jobs:** atomic claim, retries, idempotency, document/review handlers, standalone worker script.
- **Dashboard:** KPIs, series, department queues, workload, priority queue, activity, AI attention, corrections,
  bottlenecks, inspections, CSV export — all from SQL.

---

## 5. Explicitly not implemented

Do not describe these as available:

1. **Python FastAPI service** — no `apps/ai-service`; processing is TypeScript.
2. **Redis/BullMQ** — jobs are a SQLite table with an in-process runner.
3. **PostgreSQL/pgvector/PostGIS** — SQLite only; no vector or spatial database.
4. **OCR/Tesseract/OpenCV/PyMuPDF** — none; scanned pages are flagged, not read.
5. **SMTP delivery** — stub throws; console adapter writes files.
6. **Accela/OpenGov live integrations** — unconfigured stubs, no calls.
7. **ArcGIS/Socrata live integrations** — adapters only, untested, no credentials.
8. **S3/MinIO** — adapter exists; never exercised.
9. **OIDC/SAML/SCIM/MFA** — not implemented.
10. **MapLibre map** — dependency only.
11. **PDF.js viewer/review workbench** — dependency only; no viewer.
12. **Playwright end-to-end suite** — dependency and script only; no config or specs.
13. **Vitest suites** — dependency and script only; no config or tests.
14. **Docker Compose / GitHub Actions / OpenTelemetry** — none.
15. **Fee calculation, payments, appeals, expiry, public records, licensing, 311, code enforcement** — none.
16. **Platform console and support grants** — no route or grant mechanism.
17. **Retention/legal-hold enforcement** — fields only.
18. **Malware scanning / upload hardening** — signature checks only.

---

## 6. Testing status

| Check | Status |
| --- | --- |
| TypeScript typecheck | Configured (`bun run typecheck`); not re-run in this documentation pass; earlier passed before later UI landed |
| Unit tests | **None** (0 test files; no `vitest.config.*`) |
| Integration tests | **None** |
| Authorization / cross-tenant tests | **None** |
| Document/rules/workflow/AI tests | **None committed** |
| Accessibility tests | **None** |
| Playwright E2E | **None** (no `playwright.config.*`, no specs) |
| Production build | Not verified in this pass |
| Manual browser review | Not performed in this pass |

The 28-step acceptance scenario has **not** been executed. Treat any claim that it works as unverified.

---

## 7. Known defects and inconsistencies

1. The schema header claims a PostgreSQL translation exists at `infrastructure/migrations/postgres/0001_init.sql`.
   **That file and directory do not exist.** Fix the comment or add the migration.
2. `.env.example` says "SMTP adapter is implemented"; `packages/integrations/src/email.ts` has only a throwing stub.
   Fix the comment.
3. `packages/integrations/src/crypto.ts` refers to `docs/security/SECURITY.md`; the document is `docs/SECURITY.md`.
4. `packages/rules-engine/src/library.ts` refers to `fixtures/regulations/cedarbrook`; there is no `fixtures/` directory.
5. `/signup` and `/forgot-password` are linked from the login page but not implemented. Password-reset and signup APIs
   exist, so the pages are the gap.
6. The assistant drawer and command palette are present; their end-to-end behaviour against every route was not verified.
7. `signStorageUrl` produces `/api/v1/documents/file` URLs, but no route serves them.
8. SMTP, Accela, and OpenGov throw by design; any UI that implies they work is wrong.
9. The staff navigation includes routes that are not implemented yet (permits, review, inspections, applicants, inbox,
   my-work, analytics, platform). They must be hidden or clearly labelled until they exist.
10. `support.access` exists as a permission but there is no grant model, so the platform operator's restriction is
    untested beyond `ensurePermitAccess`.
11. Seed document/finding counts depend on processing success; earlier counts should not be treated as a fixed contract.
12. No licence file is present.
13. `APP_ORIGIN`, `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_COST_CENTS_PER_RUN`, and `SEED_DEMO` are documented in `.env.example`
    but are **not read** by the current code. Origin checks use `Origin`/`Host`; cost and timeout are not enforced from
    env; seeding is automatic when the database is empty.
14. Some variables read by code are missing from `.env.example`: `SOCRATA_APP_TOKEN`, `ARCGIS_GEOCODE_URL`,
    `ARCGIS_PARCEL_LAYER_URL`, and `S3_REGION`. Document them before enabling those adapters.
15. `.env.example` begins with a stray `[TEMPLATE]` line. Most dotenv parsers ignore it, but remove it before treating the
    file as a clean template.

---

## 8. Recommended next steps (dependency order)

1. **Finish the browser-critical path:** permit list/detail, new application, applicant portal wizard, correction
   response, review workbench, inspection result. Hide unfinished nav items until each route exists.
2. **Add the permit/document/correction HTTP APIs** with tests, using the existing server functions; wire signed file
   upload/download.
3. **Implement the Playwright acceptance spec** and run it against seeded data; capture a trace.
4. **Add Vitest suites:** state machine, rules, workflow validation/execution, evidence gates, tenant isolation,
   authentication, document extraction fixtures.
5. **Accessibility pass:** keyboard, screen reader, reflow, contrast; fix findings; document the audit.
6. **Security pass:** cross-tenant matrix, upload hardening, support-access design, CSP, secret validation, dependency
   scan.
7. **Production path:** PostgreSQL + migrations, object storage, separate worker, backups, monitoring, retention.
8. **Update this document and all research claims** after each milestone.

---

## 9. What can truthfully be said today

CivicLayer is a working **demonstration** of an evidence-first review architecture: a reproducible fictional tenant,
a real relational schema, guarded lifecycle transitions, document extraction with coordinates, deterministic rules with
citations, findings that pass evidence gates, human dispositions, corrections, an audit chain, and a staff dashboard
computed from records. It is not a complete permitting product, has no automated test evidence, and must not be used for
real municipal decisions.
