# Architecture

This describes the system that exists in this repository, not the eventual production topology. Where the code and the
original brief diverge, the code wins and the gap is recorded in [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md).

---

## 1. System context

```text
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│  Applicant   │     │  City staff  │     │ Platform operator │
└──────┬───────┘     └──────┬───────┘     └────────┬─────────┘
       │ HTTPS              │ HTTPS                │ HTTPS
       ▼                    ▼                      ▼
┌─────────────────────────────────────────────────────────────┐
│                    Next.js 15 application                    │
│  Marketing · Applicant portal · Staff workspace · Admin      │
│  Route handlers (/api/v1/*) · Server components · UI kit     │
└──────┬───────────────┬───────────────────┬──────────────────┘
       │               │                   │
       ▼               ▼                   ▼
┌────────────┐  ┌─────────────┐   ┌────────────────────┐
│ SQLite     │  │ Local files │   │ In-process jobs     │
│ node:sqlite│  │ data/storage│   │ document + review   │
└────────────┘  └─────────────┘   └─────────┬──────────┘
                                             │
                                    ┌────────▼─────────┐
                                    │ AI provider       │
                                    │ local (default)   │
                                    │ OpenAI-compatible │
                                    └───────────────────┘
```

There is **one Node process** in the default demo: the Next server. It owns the database connection, serves pages and
APIs, and runs the job loop in the background. A standalone worker (`scripts/worker.ts`) can process jobs instead, but
the web process still seeds and may poll unless `JOBS_ENABLED=false`.

The Python FastAPI service, Redis/BullMQ, PostgreSQL/pgvector/PostGIS, MinIO, and a separate worker deployment in the
original brief are **not implemented**. The modular boundaries below are where those services would attach.

---

## 2. Packages

| Package | Responsibility | Depends on |
| --- | --- | --- |
| `@civiclayer/contracts` | Status machine, roles/permissions, finding vocabulary, Zod schemas, formatters | none |
| `@civiclayer/database` | Schema, connection, transactions, repository, analytics | contracts |
| `@civiclayer/auth` | scrypt hashing, tokens, RBAC helpers | contracts |
| `@civiclayer/rules-engine` | Rule types, evaluator, units, rule library | contracts |
| `@civiclayer/workflow-engine` | Graph types, validation, executor, templates | contracts |
| `@civiclayer/integrations` | Storage, email, CSV, property providers, credential encryption | none |
| `@civiclayer/document-intelligence` | PDF extraction, classification, fields, retrieval, review, assistant, evaluation | contracts, database, rules-engine, integrations |
| `@civiclayer/ui` | Design-system components | contracts |
| `@civiclayer/web` | Routes, server logic, seed, jobs, UI composition | all of the above |

Dependency direction is one-way: domain packages do not import the web app. The seed lives in the web app because it
composes auth, rules, documents, workflows, and storage; moving it into `database` would invert dependencies.

### Why a modular monolith

The product is one deployable unit with strong internal boundaries. This keeps local development reproducible and avoids
premature distributed transactions. Extraction points are explicit:

- document/AI processing → a service consuming the `jobs` table or a queue;
- workflow execution → a worker with the same engine package;
- storage → the `StorageAdapter` interface;
- database → SQL-shaped repository queries (not an ORM), which eases a PostgreSQL port but does not make it automatic.

---

## 3. Request lifecycle

### Page request

1. Next server component calls `requireStaff`, `requireApplicant`, or `requirePlatformOperator`.
2. `getSession` calls `bootstrap()` once per process.
3. `bootstrap` imports the seed, ensures the schema and demo tenant, then starts the job worker.
4. Session is resolved by hashing the cookie token and joining `sessions → users → memberships → organisations →
   municipalities`. Role and tenant come from the membership row, never from the cookie payload.
5. The page loads data with explicit `municipality_id` predicates and passes serialisable props to client components.

### API request

1. `apiHandler` assigns a request ID, bootstraps, and maps errors to `{ error: { code, message }, requestId }`.
2. Mutation handlers call `assertSameOrigin()` and a rate limiter.
3. `apiSession()` / `requireApiPermission()` resolve the actor and permission.
4. The handler validates input with Zod, re-checks record access, performs a transaction, appends audit events, and
   returns `no-store` JSON with `x-request-id`.

### Document processing

1. An upload (or seed) stores bytes through `getStorage()`, computes a SHA-256 checksum, creates `documents` and
   `document_versions`, sets `processing_status = queued`.
2. A `document.process` job is claimed atomically (`claimJob`), the file signature is validated, and text is extracted.
3. For PDFs, page text and text boxes are stored in `document_pages`; classification and field extraction run; fields
   carry page, excerpt, bbox, method, and verification status.
4. The version moves to `ready` or `failed` with an error. A failed extraction never produces findings.

### Review

1. `runPermitReview` builds an input hash from the permit, document versions, rule versions, and provider/model.
2. A completed run with the same idempotency key is reused; otherwise a `review_runs` row is created.
3. Facts are assembled from application answers and extracted fields. Deterministic rules evaluate only when required
   facts are present and verified.
4. Applicable regulation sections are selected by jurisdiction, permit type, zoning, effective dates, and status.
5. A citation gate suppresses rule findings without an approved, effective section. Cross-document checks use the approved administrative section, checklist gaps are not emitted as findings, and the correction API rejects any finding without a citation.
6. Evidence is located in the cited document version; bounding boxes are computed from extracted text boxes.
7. Explanations are checked for numbers not present in the evidence.
8. Findings are persisted as `pending`; pending findings from previous runs are superseded.
9. Audit events, agent executions, and AI usage are recorded.

### Jobs

`jobs` is a durable table: `kind`, payload, status, attempts, `run_after`, lock owner, idempotency key, progress, error.
`claimJob` uses a transaction to select and mark a job running. `failJob` retries until `max_attempts` with a delay.
The loop processes up to three jobs per tick (1.5s default) sequentially. There is no distributed lock beyond the
database, no dead-letter UI, and no job dashboard.

---

## 4. Data model

The schema is defined in `packages/database/src/schema.ts` (version 1, 60+ tables and virtual tables). It is created
idempotently on first connection; there is no separate migration runner or down-migration.

### Tenancy and identity

`organizations → municipalities → department`, `users`, `memberships` (role, municipality, department), `sessions`,
`email_verifications`, `password_resets`, `applicant_profiles`.

### Permitting

`permit_types` (form schema, required documents, SLA, fee), `properties` (address, parcel, zoning, lot area, coordinates,
source metadata), `permits`, `application_answers`, `permit_status_history`, `permit_assignments`, `review_tasks`.

### Documents

`documents`, `document_versions` (storage key, checksum, processing status, supersedes), `document_pages` (text, text
boxes, page size, rotation, has-text-layer), `document_annotations`, `extracted_fields`.

### Regulations and review

`regulations`, `regulation_sections`, `knowledge_sources`, `knowledge_chunks` + `knowledge_fts` (FTS5), `compliance_rules`,
`review_runs`, `findings`, `reviewer_decisions`, `evidence` fields on findings, `agent_executions`, `ai_usage`.

### Corrections and communications

`correction_notices`, `correction_items`, `correction_responses`, `messages`, `notifications`.

### Operations

`inspections`, `inspection_results`, `workflow_definitions`, `workflow_versions`, `workflow_executions`,
`agent_configurations`, `integration_connections`, `integration_sync_jobs`, `audit_events`, `evaluation_datasets`,
`evaluation_cases`, `evaluation_runs`, `evaluation_results`, `feature_flags`, `tenant_settings`, `legal_holds`, `jobs`,
`rate_limits`, `schema_migrations`.

### Invariants

- ISO-8601 UTC timestamps; integer cents for money.
- Every tenant row has `municipality_id`; composite indexes start with it where lists are tenant-scoped.
- Audit events chain `prev_hash → hash`; verification walks the chain per tenant.
- Soft delete via `deleted_at` on selected tables; not universal, and not enforced by queries everywhere.
- No database-level row-level security. Isolation is application-enforced and must be tested.

### Intended Postgres path (not present)

The schema header mentions `infrastructure/migrations/postgres/0001_init.sql`, but **that file and directory do not
exist**. A production port would need: `jsonb`, `timestamptz`, `tsvector` or a search service, `vector` for embeddings,
PostGIS geometry, row-level security or a hardened data-access layer, and a real migration tool. Do not assume the port
has been designed beyond the SQL shape.

---

## 5. AI and document intelligence

### Providers

`AiProvider` exposes `info`, `complete`, `embed`, and `healthCheck`.

- **LocalDeterministicProvider** (default): extractive sentence selection, no network, no generative reasoning. It can
  quote context and abstain. Model name `civiclayer-extractive-v1`.
- **OpenAICompatibleProvider**: requires `AI_BASE_URL` and `AI_TEXT_MODEL`; supports JSON mode, optional embeddings and
  vision; probes `/models`; refuses tenant-document prompts unless `AI_ALLOW_EXTERNAL_DOCUMENTS=true`. Misconfiguration
  falls back to local mode rather than taking the pipeline down.

The external path is **not tested against a live provider** in this repository, and no provider credentials are included.

### Extraction

Custom PDF parser for text-based PDFs: objects/streams, FlateDecode, standard text operators, font metrics for width
estimation, page boxes and rotation. It does not OCR, interpret form XObjects or Type3 fonts, or understand CAD. Scanned
pages return `hasTextLayer: false` and produce no invented fields. PNG/JPEG signatures are validated; there is no image
understanding.

### Retrieval

FTS5 BM25 over regulation chunks, fused with cosine similarity over **hashed lexical embeddings** (384 dimensions,
character trigrams, labelled `civiclayer-hash-384-v1`). This is not a neural embedding model. Retrieval filters by
municipality, approved status, and effective dates before ranking.

### Review gates

1. **Applicability:** rule applies to the permit type/zoning/facts.
2. **Fact sufficiency:** missing facts → `unable_to_determine`/skipped, not a pass.
3. **Citation:** approved, effective section with quoted text; otherwise the finding is not emitted.
4. **Evidence:** excerpt/page must exist in the cited version; bbox only when text boxes support it.
5. **Numeric consistency:** explanations may not introduce numbers absent from the evidence.
6. **Human disposition:** every finding is pending until a reviewer acts.

### Evaluation

`runRulesEvaluation` evaluates deterministic rules against labelled synthetic cases and computes precision, recall,
false-positive rate, citation validity, abstention, and mean latency. It measures the rule engine, not model
intelligence, and is not a production accuracy claim.

---

## 6. Workflow engine

Workflow graphs have 14 node types. Validation checks: exactly one start node, no unknown types, all nodes reachable,
required configuration per node, edges valid, and cycles only through `wait_for_applicant` or `human_approval`.
The executor walks the graph deterministically, logs each step, and pauses at human nodes. It uses a safe expression
evaluator for conditions, not `eval`. Two templates ship: residential review and ADU fast track.

A visual builder is present in the tree (`components/workflow/*`, `app/staff/workflows/*`) using React Flow, with save,
validate, publish, and test APIs. It was not exercised in this documentation pass. Test runs are simulated; the builder
does not yet drive real permit transitions end to end.

---

## 7. UI architecture

- `apps/web/app/globals.css` defines semantic tokens (`--cl-*`) and base styles; `tailwind.config.ts` maps them to
  utilities (`bg-surface`, `text-ink-muted`, `border-line`, status tones).
- `@civiclayer/ui` provides buttons, badges, cards, forms, tables, tabs, dialogs, dropdowns, tooltips, status badges,
  avatars, and progress bars. Radix supplies accessible primitives. Lucide supplies icons.
- Staff shell: server layout resolves session and nav permissions; client components handle collapse, command palette,
  notifications, assistant drawer, and mobile navigation.
- Charts use Recharts in client components; data is computed on the server from SQL.
- No dark theme is implemented; the token structure allows one later.
- No PDF viewer or map is present. `pdfjs-dist` and `maplibre-gl` are dependencies only. The workflow canvas uses
  `@xyflow/react`; it is present but unverified here.

---

## 8. Trust boundaries

| Boundary | Control |
| --- | --- |
| Browser → server | Session cookie, origin check on mutations, Zod validation, rate limits |
| Server → database | Parameterised SQL, tenant predicates, role checks before writes |
| Server → storage | Private root, path traversal rejection, checksums, tenant-scoped keys |
| Server → AI provider | Disabled by default; explicit document-processing flag; timeout; no credentials in client |
| Document → assistant | Document text is untrusted; injection patterns detected and surfaced; no instruction following |
| Platform operator → tenant | No standing access in the authorisation layer; support grants are not implemented |

---

## 9. Deployment topology (today and next)

**Today (demo):** one Node process, local SQLite, local storage, in-process jobs. Suitable for a laptop or a single
trusted demo host on loopback. Not suitable for public traffic.

**Minimum credible pilot:** managed container or VM, TLS, a persistent volume for SQLite or a move to PostgreSQL, object
storage with private buckets and signed URLs, a separate worker, managed secrets, centralized logs, backups, uptime
monitoring, and an incident process. External AI remains off unless approved.

**Scale path:** PostgreSQL + PostGIS/pgvector, object storage, queue/worker, read replicas for analytics, per-tenant rate
limits, document processing isolation, and a search service if FTS5 is outgrown. The domain packages are designed to
move; the SQL is not portable without work.

---

## 10. Failure modes to design for

- Model outage → deterministic checks still run; review reports provider unavailability.
- Corrupt/encrypted PDF → extraction failure recorded; no findings from that document.
- Duplicate job delivery → idempotency key prevents duplicate review runs.
- Concurrent reviewers → last-write-wins today; optimistic concurrency/version checks are needed.
- Database lock contention → WAL + busy timeout; a single writer limits throughput.
- Storage full → upload fails visibly; no silent partial write.
- Session theft → short TTL, revocation on password reset; no device binding or MFA.
- Audit tampering → hash chain detects it; an attacker with database write access can delete the whole chain, so an
  external append-only sink is needed for strong guarantees.
