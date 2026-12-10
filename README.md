# CivicLayer

**Government, without the bottlenecks.**

CivicLayer is an evidence-first AI review and workflow layer for municipal permitting. It is built around a single
rule: **AI recommends, people decide.** Every automated finding must point at an adopted regulation section and, where
possible, the exact region of the submitted drawing that supports it. Nothing is approved, denied, issued, or closed
without an authorised human action.

This repository is a pre-production implementation and demonstration environment. It is **not** a certified product,
has **not** been security-reviewed, and must not be used for real permit decisions.

> ### Fictional demonstration data
>
> The tenants in this repository, **Cedarbrook, Washington** and **Brightwater, Washington**, are fictional. Every
> permit, applicant, address, parcel, drawing, inspection, finding, and regulation in the seed data is synthetic. The
> regulations are illustrative text created for this project — **not real law**. Do not enter real personal
> information, real drawings, or real government records into this environment.

---

## What this build is

CivicLayer is organised as four product surfaces sharing one domain model:

| Surface | Audience | Purpose |
| --- | --- | --- |
| Municipal staff workspace | Permit technicians, reviewers, inspectors, managers, administrators | Intake, plan review, findings, corrections, inspections, analytics |
| Applicant portal | Residents, contractors, architects, developers | Apply, upload plans, see status, respond to corrections |
| Municipality administration | Municipal administrators | Departments, permit types, forms, regulations, workflows, integrations, audit |
| Platform console | CivicLayer operators | Tenant onboarding and operations, with no standing access to tenant documents |

The implementation priority is the end-to-end permitting lifecycle: intake → document processing → deterministic rules
and evidence-linked AI findings → human disposition → correction notice → applicant response → re-review → authorised
approval/issuance → inspection → closure, with an audit trail throughout.

### Design principles

1. **Evidence first.** A finding without a verifiable citation and supporting evidence is suppressed, not softened.
2. **Human authority.** AI cannot transition a permit to an approved, denied, issued, or closed state.
3. **Tenant isolation by construction.** Every tenant-owned row carries `municipality_id`; records are scoped in
   queries and re-checked in the authorisation layer. A browser-supplied tenant ID is never trusted.
4. **Honest labels.** Implemented, partial, and unavailable features are distinguished in the UI and in these docs.
5. **Local-first demo.** The core demonstration runs with no paid services, no API keys, and no outbound network calls.

---

## Technology actually used

| Layer | Choice | Notes |
| --- | --- | --- |
| Web | Next.js 15.5 (App Router), React 19.1, TypeScript 5.7 strict | Server components and route handlers |
| Styling | Tailwind CSS 3.4 with semantic CSS variables | Radix primitives, Lucide icons |
| Data | SQLite via Node's built-in `node:sqlite` | WAL, foreign keys, FTS5; schema created on first use |
| Auth | First-party sessions | scrypt password hashing, SHA-256 hashed opaque session tokens, HTTP-only cookies |
| Documents | In-repository PDF extractor | Text + bounding boxes; no OCR |
| AI | Provider-agnostic interface | Deterministic local provider (default) or OpenAI-compatible endpoint |
| Jobs | Durable SQLite job table + in-process runner | No Redis/BullMQ |
| Charts | Recharts 2 | Staff dashboard only |
| Validation | Zod 3 | Shared request/response contracts |

The original product brief also specified PostgreSQL/pgvector/PostGIS, Redis/BullMQ, a Python FastAPI service, OCR,
MinIO/S3, PDF.js, MapLibre, React Flow, and Playwright. Several are **not implemented**: the database is SQLite, jobs
run in-process, there is no Python service or OCR, S3 is unverified, and the map is absent. PDF.js now powers the staff
viewer and revision overlay; React Flow is used only by the workflow builder; Playwright covers the draft-to-issuance and
correction-to-issuance lifecycles and cross-tenant isolation. See
[`docs/phase2/IMPLEMENTATION_STATUS.md`](docs/phase2/IMPLEMENTATION_STATUS.md) and
[`docs/LIMITATIONS.md`](docs/LIMITATIONS.md) before assuming a capability exists.

---

## Repository structure

```text
civiclayer/
  apps/
    web/                     Next.js application (App Router)
      app/                   Routes, route handlers, global styles
      components/            Shell, dashboard, marketing, admin, workflow UI
      lib/                   Auth, API helpers, bootstrap, jobs, permit service, seed
  packages/
    auth/                    Password hashing, tokens, RBAC helpers
    contracts/               Status machine, roles/permissions, schemas, formatters
    database/                Schema, query helpers, repository, analytics
    document-intelligence/   PDF extraction, classification, fields, retrieval, review, assistant, evaluation
    integrations/            Storage, email, CSV, property providers, credential encryption
    rules-engine/            Typed rule model, evaluator, units, Cedarbrook rule library
    ui/                      Design-system components
    workflow-engine/         Workflow graph types, validation, deterministic executor, templates
  tests/e2e/                Playwright cross-tenant, lifecycle, and failure-path specifications
  site/                     Static project overview published to GitHub Pages
  .github/workflows/        Pages deployment workflow
  scripts/
    seed.ts                  Force reseed the demo tenant
    e2e-server.mjs           Reset data/e2e and serve the production build for Playwright
    reset-demo.ts            Delete the database and stored files, then reseed
    worker.ts                Standalone job runner
  data/                      Runtime database and private document storage (gitignored)
  docs/                      Research, architecture, API, security, operations, limitations
```

---

## Requirements

- **Node.js 24 or newer.** The database uses the built-in `node:sqlite` module. Bun can install dependencies and run
  package scripts, but **do not run the application or seed scripts under the Bun runtime** — Bun does not provide
  `node:sqlite`. Use Node for `next`, `tsx`, and the worker.
- **Bun** (recommended) or npm for dependency installation. `bun.lock` is committed.
- Windows, macOS, or Linux. This build was exercised on Windows ARM64 with Node 24.22.3; macOS and Linux are expected
  to work but were not verified. Commands below use Git Bash/POSIX syntax.

No Docker, PostgreSQL, Redis, SMTP server, or AI API key is required for the demonstration.

---

## Quick start

Commands use Git Bash/POSIX syntax. On PowerShell, substitute `npx tsx scripts/seed.ts` and `npx next dev`; both run
under Node.

```bash
# 1. Install dependencies
bun install

# 2. Create local configuration (defaults are safe for the demo)
cp .env.example .env

# 3. Seed the fictional municipality (optional; the app seeds on first request)
#    Run through Node, not the Bun runtime:
./node_modules/.bin/tsx scripts/seed.ts

# 4. Start the web app with Node
cd apps/web
node ../../node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3000
```

Open <http://127.0.0.1:3000> and sign in with a demonstration account below. On the first request that touches a session
(opening the sign-in page or calling an API), the server creates the SQLite schema, seeds the demo tenant if it is
empty, and starts the in-process job runner.

If port 3000 is already in use, choose another port (for example `--port 3100`) and use that origin consistently. Note
that `APP_ORIGIN` is currently a documented value, not read by the code; origin checks compare the request `Origin` and
`Host` headers.

### Useful commands

| Command | What it does |
| --- | --- |
| `bun run dev` | Start Next.js through the workspace script (must execute on Node) |
| `./node_modules/.bin/tsx scripts/seed.ts` | Force a full reseed; prints counts and demo accounts |
| `./node_modules/.bin/tsx scripts/reset-demo.ts` | Delete the SQLite database and local storage, then reseed |
| `./node_modules/.bin/tsx scripts/worker.ts` | Run the standalone job loop (if the web process should not process jobs) |
| `bun run typecheck` | TypeScript project check |
| `bun run build` | Production build |
| `bun run start` | Start the production server |
| `bun run test` | Vitest: **275 unit tests in 31 files** |
| `bun run test:e2e` | Playwright: **20 tests** against a production build and a fresh isolated database on port 3210 |
| `bun run benchmark:drawing` | Synthetic drawing benchmark: dimensions, references, and sheet identity |
| `bun run verify:release` | Release gates in one command: environment, lint, typecheck, unit tests, production build, browser tests, drawing benchmark, the local deterministic 47-case evaluation, and the static showcase. Missing external checks are listed as not verified, never as passed. |
| `bun run simulate:municipality -- --applications 100` | Synthetic population through the real lifecycle services in an isolated database. Prints integrity violations, failures, and throughput; writes `report.json`. Use `--seed` and `--out-dir` to reproduce a run. |

### Demo accounts

Password for all demonstration accounts: **`Demo!Passw0rd`** (override with `DEMO_PASSWORD` before seeding).

| Account | Role | Use |
| --- | --- | --- |
| `dana.whitfield@cedarbrook.gov` | Municipality administrator / Building Official | Administration, approvals |
| `marcus.lee@cedarbrook.gov` | Department manager | Queue management, delegated decisions |
| `priya.raman@cedarbrook.gov` | Plan reviewer | Findings, corrections, re-review |
| `tasha.brooks@cedarbrook.gov` | Permit technician | Intake, routing, applicant communication |
| `elena.ortiz@cedarbrook.gov` | Inspector | Inspection scheduling and results |
| `ruth.alvarez@cedarbrook.gov` | Read-only auditor | Audit trail, records oversight |
| `jordan.reyes@example.com` | Applicant | Apply, upload, respond to corrections |
| `alex.chen@civiclayer.example` | Platform operator | Platform console (no tenant document access) |

Two additional Cedarbrook staff accounts (`jonah.feld@cedarbrook.gov`, `owen.kim@cedarbrook.gov`) share the same demo
password and exercise the second reviewer and second technician personas. The second fictional tenant has two accounts:

| Account | Role | Use |
| --- | --- | --- |
| `maya.chen@brightwater.gov` | Municipality administrator | Cross-tenant and lifecycle checks; also holds a Cedar staff fixture membership |
| `noah.patel@example.com` | Applicant | Brightwater application; also owns a Cedar isolation fixture permit |

### Seeded demonstration data

The reproducible seed (`scripts/seed.ts`, deterministic PRNG) creates:

- 2 fictional municipalities and organisations, 6 departments
- 8 Cedarbrook staff + 20 Cedarbrook applicants + 2 Brightwater demo users + 1 platform operator
- 6 permit types with form schemas and required-document checklists
- 128 permits across the full lifecycle, including a Brightwater correction candidate and a shared-applicant isolation fixture
- Generated plan-set PDFs and derived document packages for the review candidates
- 26 illustrative regulations with sections, keywords, and approved/draft states
- 16 deterministic compliance rules with citations
- Findings, reviewer dispositions, correction notices/responses, inspections, workflow definitions, and audit events
- 12 labelled evaluation cases (dev and holdout splits)

The most recent seed reported **2 municipalities, 128 permits, 32 documents / 33 versions, and 194 findings** (every
finding has a regulation section). Re-run `./node_modules/.bin/tsx scripts/seed.ts` to regenerate; the counts can vary
slightly if seed logic changes. Brightwater data is explicitly labelled synthetic in its tenant record and seed notice.

---

## Environment variables

Copy `.env.example` and adjust. The defaults run the full demo offline.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_ORIGIN` | `http://127.0.0.1:3000` | Documented public origin. **Not read by the current code**; origin checks compare `Origin` and `Host`. |
| `AUTH_SECRET` | development placeholder | Signs storage URLs and derives credential-encryption keys. **Replace outside the demo.** |
| `SESSION_TTL_HOURS` | `168` | Session lifetime |
| `DATABASE_PATH` | `./data/civiclayer.db` | SQLite file (resolved from the repo root) |
| `STORAGE_DRIVER` | `local` | `local` or `s3` (S3 adapter is implemented but unverified) |
| `STORAGE_LOCAL_DIR` | `./data/storage` | Private local document root |
| `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | empty | S3-compatible configuration; not exercised |
| `AI_PROVIDER` | `local` | `local` (deterministic) or `openai` (OpenAI-compatible, including Ollama) |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_TEXT_MODEL`, `AI_VISION_MODEL`, `AI_EMBEDDING_MODEL` | empty | External model configuration |
| `AI_ALLOW_EXTERNAL_DOCUMENTS` | `false` | Must be `true` before tenant document text may leave the deployment |
| `AI_REQUEST_TIMEOUT_MS`, `AI_MAX_COST_CENTS_PER_RUN` | `60000`, `50` | Documented limits. **Not enforced**: the provider accepts a per-call timeout, and cost is recorded but not capped. |
| `JOBS_ENABLED`, `JOBS_POLL_INTERVAL_MS` | `true`, `1500` | In-process job runner |
| `EMAIL_DRIVER` | `console` | Captures mail in `data/outbox`; `smtp` is not implemented |
| `DEMO_PASSWORD` | `Demo!Passw0rd` | Seed account password |
| `SEED_DEMO` | `true` | Documentation flag only; seeding is automatic when the database is empty |
| `SOCRATA_DOMAIN`, `ARCGIS_*`, `ACCELA_*`, `OPENGOV_*` | empty | Adapter configuration; external calls are not enabled or tested |

---

## What is implemented (snapshot)

- Strict TypeScript monorepo; shared contracts, UI kit, and domain packages
- SQLite schema with 60+ tables, foreign keys, tenant indexes, FTS5, audit hash chain, jobs, rate limits
- Email/password authentication with scrypt hashes, hashed session tokens, HTTP-only cookies, origin checks,
  self-service applicant signup, email-verification tokens, and password-reset tokens (console email delivery)
- Tenant-scoped session resolution and role/permission matrix for eight roles
- Permit lifecycle state machine, guarded transitions, assignment, audit records, notifications
- Evidence-first review pipeline: deterministic rules, citation gate, evidence validation, superseded findings,
  idempotent review runs, reviewer dispositions
- PDF text + bounding-box extraction for text-based PDFs; signatures for PDF/PNG/JPEG; classification; field extraction
- Text-layer drawing model: sheet identity, drawing-index entries, explicit dimensions in millimetres with the original text, stated cross-sheet references, and reviewer navigation; no OCR or geometry inference
- Hybrid retrieval (FTS5 + hashed lexical vectors fused with reciprocal rank fusion)
- Contextual assistant with citations, abstention, and prompt-injection detection
- Durable job queue with retries, idempotency keys, and document/review job handlers
- Staff workspace shell (collapsible sidebar, command palette, notifications, assistant drawer)
- Staff dashboard computed from stored records, with date-range KPIs, charts, queues, activity, and CSV export
- Marketing pages for the product, solutions, security, about, demo, and contact routes
- Staff knowledge base, regulations, permit-type, form, department, integration, audit, settings, workflow, agent, and
  evaluation screens (present in the tree; not all verified)
- Login, applicant signup, verification, password reset, global search, notification APIs
- Fictional Cedarbrook and Brightwater seeds, with reproducible reset

The applicant portal, permit table/detail, review workbench, revision comparison, inspection screens, staff intake,
auth pages, platform console, and 311 workspace are now present. A deterministic application-completeness check
(missing configured fields and documents, unprocessed and superseded documents, conditional requirements, and
application-versus-document disagreements) runs from the permit screen and from a standalone session-authenticated
endpoint; it does not decide compliance, approve, or submit anything. The workbench, revision overlay, auth, permit, portal,
and 311 routes were HTTP-checked, and the workbench/overlay were rendered in a browser; draft-to-issuance and
correction-to-issuance are driven in a browser on separate applications. The review workbench also shows an explicit
text-layer drawing model for sheet identity, dimensions, and stated sheet references; it does not read scanned drawings,
measure geometry, or decide compliance. Business licensing, public records,
forecasting/simulation/ROI, the developer API, and the
security/AI-governance consoles are **not implemented**. The authoritative status is in
[`docs/phase2/IMPLEMENTATION_STATUS.md`](docs/phase2/IMPLEMENTATION_STATUS.md); do not infer a capability from the
navigation design alone.

---

## Testing status

The repository has 31 Vitest files (lifecycle/role gates, rules evaluation and applicability, workflow validation,
evidence verification, uncertainty, the regulatory compiler, application completeness, applicant readiness, the
architectural drawing model, evidence-box rotation, metrics, portal policy, document field extraction, and the
synthetic population: **275 tests passing**) and 20 Playwright
tests (cross-tenant isolation in both directions, an applicant draft carried through upload, pre-check, submission,
intake, approval and issuance, the seeded correction-to-issuance lifecycle, four failure paths, the review page's
evidence-conditions panel, the completeness panel and API, the drawing panel with a two-page reference transition and a
rotated evidence highlight, and a read-only sweep of the staff, applicant, and public routes plus a phone-width check:
**20 passing**). The E2E runner reseeds `data/e2e/` and serves a production build; it does not touch the normal demo
database. See `docs/phase9/TEST_RESULTS.md` for the latest commands and outputs.

A deterministic lifecycle simulator runs a synthetic municipal population through the real services in an isolated
database and storage directory. It mixes complete applications, missing and wrong documents, conflicting values,
repeated corrections, multiple departments, reviewer reassignment, processing failures, and withdrawal, then checks
stored invariants after each application. A 100-application run completed with 0 integrity violations and 22 expected
rejections; a 2,000-application run verified 41,832 audit events with 0 integrity violations. The simulator is local
test tooling: it does not use HTTP, measure concurrency, or prove production throughput.

`bun run verify:release` runs the local release gates and prints a table. It reports hosted deployment, external model
evaluation, independent accessibility and security assessment, load testing, schema migration, and real drawing accuracy
as not verified. It never counts an unavailable check as a pass.

CI is configured in `.github/workflows/ci.yml` but cannot run while the account's Actions minutes are blocked. There is
no accessibility audit, load test, or exhaustive endpoint integration suite. The browser lifecycle
uses separate applications for intake and corrections, and the failure-path suite covers four selected paths rather
than every failure mode. Test coverage remains a required next step.

Type checking is configured (`bun run typecheck`). Run it before trusting a change.

---

## Project site (GitHub Pages)

The live site is **https://uanirudh.github.io/civiclayer/**. It serves two things: the one-page product showcase, and
`demo.html`, a browser-local interactive demonstration of the review workflow.

Pages builds `site/` from the **`gh-pages` branch** (Settings → Pages → Source: Deploy from a branch). The published
tree is a subtree of `main`, so it is generated, never edited by hand:

```bash
node scripts/check-site.mjs                          # validate before publishing
git subtree push --prefix=site origin gh-pages       # publish site/ to the branch
```

A branch push does not build automatically; running the command above is what updates the site. `.nojekyll` keeps the
files byte-identical by disabling Jekyll processing.

`.github/workflows/pages.yml` is retained for a switch back to **GitHub Actions** as the Pages source (validate, upload,
deploy with least privilege). It is currently inert because the account's Actions minutes are blocked; see
[`docs/phase3/BLOCKERS.md`](docs/phase3/BLOCKERS.md). Publishing through the workflow also requires changing the Pages
source back to GitHub Actions.

The demonstration is **synthetic and client-side only**. All state lives in `localStorage`; there is no server, no
account, no municipal data, and no model inference. It is a project showcase, not CivicLayer's customer-facing service.

**The application itself cannot run on GitHub Pages.** It needs Node.js 24, the `node:sqlite` database on persistent
disk, authenticated sessions, route handlers, and background jobs; Pages serves static files only. A public deployment
of the working application needs a Node-capable host with persistent storage, which this repository does not configure.
See [`docs/deployment/RECOMMENDED_ARCHITECTURE.md`](docs/deployment/RECOMMENDED_ARCHITECTURE.md).

The site is public even though this repository is private, so `site/` is self-contained and never links to repository
pages; `demo.html` is marked `noindex` and excluded in `robots.txt`.

Local preview: `node scripts/serve-site.mjs 4173`, then open `http://127.0.0.1:4173/`.

---

## Security and responsible AI (summary)

Implemented: scrypt password hashing with per-password salts; opaque session tokens stored only as SHA-256 hashes;
HTTP-only, SameSite=Lax cookies with `Secure` in production; origin checks on mutations; role-based permissions; tenant
predicates on reads and writes; private local storage with path traversal checks; HMAC-signed short-lived file URLs
(route not yet wired); AES-256-GCM credential-encryption helpers (no integration UI stores credentials yet); request
rate limits; audit hash chain;
no external AI calls by default; external document processing requires explicit authorisation; prompt-injection
detection in retrieved document text; security headers.

Not implemented or unverified: MFA, OIDC/SAML, malware scanning, field-level encryption, managed KMS, platform support
grants, retention/legal-hold enforcement, backup automation, penetration testing, SOC 2/FedRAMP or any formal
certification. See [`docs/SECURITY.md`](docs/SECURITY.md) and [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md).

**CivicLayer does not claim legal compliance or certification of any kind.**

---

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/research/MARKET_RESEARCH.md`](docs/research/MARKET_RESEARCH.md) | Opportunity, economics, segment, entry strategy |
| [`docs/research/COMPETITOR_ANALYSIS.md`](docs/research/COMPETITOR_ANALYSIS.md) | Vendor landscape and differentiation |
| [`docs/research/MUNICIPAL_WORKFLOWS.md`](docs/research/MUNICIPAL_WORKFLOWS.md) | How permitting works, mapped to the product |
| [`docs/research/REGULATORY_REQUIREMENTS.md`](docs/research/REGULATORY_REQUIREMENTS.md) | Accessibility, AI risk, records, procurement considerations |
| [`docs/research/SOURCE_REGISTRY.md`](docs/research/SOURCE_REGISTRY.md) | Sources, retrieval dates, limitations |
| [`docs/PRODUCT_REQUIREMENTS.md`](docs/PRODUCT_REQUIREMENTS.md) | Personas, surfaces, requirements, acceptance scenario |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System design, data flow, trust boundaries |
| [`docs/API.md`](docs/API.md) | Implemented endpoints and conventions |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Threat model and controls |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md) | Local operation, backup, troubleshooting |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Architecture decision records |
| [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md) | Milestone-by-milestone truth |
| [`docs/phase9/IMPLEMENTATION_STATUS.md`](docs/phase9/IMPLEMENTATION_STATUS.md) | Phase 9 completeness slice and remaining scope |
| [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md) | Everything this build does not do |

No open-source licence is included in this repository. Do not redistribute without permission.
