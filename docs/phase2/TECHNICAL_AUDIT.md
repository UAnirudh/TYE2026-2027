# Phase 2 technical audit

**Captured: 2026-12-07.** Read-only inspection of the working tree plus a database read and a type check. The tree was
being modified concurrently (permit and portal work), so file presence can change after this snapshot.

---

## 1. What the system actually is

A Bun-workspace monorepo with one Next.js 15 application and eight TypeScript packages:

| Package | Reality |
| --- | --- |
| `contracts` | Status machine (19 configured transitions of 20 declared triggers), 8 roles, 42 permissions, Zod schemas, formatters. Small and dependency-free. |
| `database` | SQLite schema (67 tables), `node:sqlite` helpers, transactions, audit chain, jobs, rate limits, analytics. |
| `auth` | scrypt hashing, opaque tokens, RBAC helpers. |
| `rules-engine` | Typed rule model, unit conversion, 16 fictional rules. |
| `workflow-engine` | Graph types, validation, deterministic executor, two templates. |
| `integrations` | Local storage, console email, CSV, fixture property provider, S3/ArcGIS/Socrata adapters (unverified), Accela/OpenGov/SMTP stubs. |
| `document-intelligence` | PDF parser, classification, fields, retrieval, review pipeline, assistant, evaluation. |
| `ui` | Token-based components and Radix primitives. |
| `web` | App Router routes, server services, seed, in-process job runner, UI composition. |

There is no Python service, no Redis, no PostgreSQL, no MinIO, no Docker Compose, no CI. The brief's specified stack is
only partially represented; this is documented in ADR-002, ADR-004, ADR-007, and ADR-013.

---

## 2. Data layer

**Strengths**

- Tenant key on tenant-owned tables; tenant predicates in queries; composite indexes on common lookups.
- Foreign keys and WAL enabled; `busy_timeout`; transactions for multi-row writes.
- Money in integer cents; ISO-8601 UTC timestamps; JSON1 for flexible metadata.
- FTS5 for knowledge search; audit events hash-chained; append-only by convention.
- Seeding is idempotent and deterministic; full reset script exists.

**Risks and defects**

- **Single writer.** SQLite serialises writes. Concurrent document processing, review runs, and user mutations will
  contend. The 5s busy timeout can fail requests under load. There is no measured throughput.
- **No migrations.** `SCHEMA_SQL` is re-executed with `CREATE TABLE IF NOT EXISTS`; `schema_migrations` records only a
  version number. There is no forward/backward migration path, no migration tests, and no way to alter an existing
  column. Production requires a real migration tool.
- **Schema comment is false.** The header claims a PostgreSQL translation exists at
  `infrastructure/migrations/postgres/0001_init.sql`. That path does not exist. This is a documented, repeated defect.
- **No row-level security.** Isolation depends on every query including `municipality_id`; one missed predicate leaks
  data. Only code review and, later, tests protect this.
- **Audit chain limitation.** The chain is per tenant and stored in the same database. A database administrator can
  delete or rebuild the chain; there is no external append-only anchor.
- **Retention/legal hold fields exist but no enforcement.** Nothing prevents deletion of records under hold.
- **Seed data defect.** The current database has 214 findings, all `pending`, and 0 correction notices. The disposition
  block intended by the seed did not persist. This blocks correction-cycle demos and AI-agreement metrics.
- **`staff.resolve_corrections`** is declared in the transition union but has no transition definition, so it can never
  be applied. The contract and the state table disagree.

---

## 3. Authentication and authorization

- Session tokens are 32 random bytes; only SHA-256 hashes are stored; cookie is HTTP-only, SameSite=Lax, `Secure` in
  production. Role and tenant come from the membership row, not the cookie.
- Mutations call `assertSameOrigin`; login/signup/reset and expensive endpoints have in-memory rate limits.
- Passwords use scrypt with per-password salt. Password reset revokes sessions.
- `ensurePermitAccess` re-checks tenant and role after loading a permit; applicants are limited to their own records;
  platform operators are denied tenant records (no support-grant path).
- Permissions are a static matrix; UI navigation is filtered by permission, and APIs re-check.

**Gaps:** no MFA, OIDC/SAML/SCIM, invitations, account lockout, breached-password check, session list/revoke UI,
suspicious-login alerting, or support-access grants. Rate limits are per process and reset on restart; a multi-instance
deployment would multiply them. Login errors are generic (good) but there is no audit alerting on repeated failures.
No automated authorization matrix test exists.

---

## 4. Document and AI pipeline

Actual stages:

1. Upload (API/seed) → checksum, immutable version, private storage key.
2. Extraction → own PDF parser: text, page size/rotation, text boxes, text-layer flag.
3. Classification → keyword/structure heuristics.
4. Field extraction → regex/labels with page, excerpt, normalized box, method, verification status.
5. Retrieval → FTS5 BM25 + 384-dim hashed lexical vectors, reciprocal rank fusion.
6. Deterministic rules → typed facts and limits.
7. Review → applicable sections, citation gate, evidence validation, numeric checks, findings.
8. Persistence → review run, findings, agent execution record, audit event.
9. Human disposition → reviewer decisions, correction notices (service present, UI in progress).

**Not present:** OCR, vector path extraction, drawing-region segmentation, symbol/table extraction, multi-page
reasoning, cross-document contradiction beyond declared-vs-extracted numeric checks, model routing, enforced per-job
cost/token budgets, prompt-version registry, model comparison, coverage reporting, or a production embedding model.

**Correctness properties worth keeping**

- Review runs are keyed by an input hash; retries do not duplicate findings.
- Pending findings are superseded on re-run; confirmed findings are preserved.
- Findings without a verifiable citation are skipped, not emitted with a weaker claim.
- Explanations containing numbers absent from evidence are rejected.
- Scanned pages abstain instead of inventing text.
- Assistant answers abstain when retrieval is insufficient and detect common prompt-injection phrasing.

**Risks**

- Validation is only as good as the extraction; a wrong bbox can still point at the wrong region if the excerpt exists.
- Numeric tolerance rules are heuristic.
- The local provider's "answer" is sentence selection, not reasoning; UI copy must stay precise.
- The external OpenAI-compatible path has never been exercised against a real endpoint. Vision capability is probed but
  unused for measurements.
- `AI_REQUEST_TIMEOUT_MS` and `AI_MAX_COST_CENTS_PER_RUN` are documented but not enforced from the environment.
- No redaction before external calls; authorisation is a boolean, not per-document classification.

---

## 5. Jobs and asynchronous work

- Durable `jobs` table with attempts, `run_after`, idempotency key, lock owner, progress, last error.
- `claimJob` uses a transaction; failures requeue with delay until `max_attempts`.
- One Next process runs up to three jobs per 1.5s tick, sequentially. A standalone worker script exists.
- Handlers: `document.process`, `review.run`, `notification.email` (no-op recording that email is not configured).

**Gaps:** no dead-letter queue, job dashboard, cancellation, per-tenant concurrency limit, priority lanes, backpressure,
visibility timeout for crashed workers (a `running` job whose process dies can stay locked), or metrics. PDF parsing and
review run inside the request process, competing with page latency.

---

## 6. Workflow engine

Validation is substantive: one start, at least one end, reachability, no inbound start, branch arity, required config,
dangling edges, dead ends, and cycles only through pausing nodes. Publish refuses graphs without a human-approval node.
The executor is deterministic, logs each node, pauses at approvals, and avoids arbitrary code evaluation (safe expression
evaluator).

**Gaps:** no parallel gateways, joins, timers, escalations, retries, compensating actions, external integration nodes,
or simulation report. Workflows are not yet triggered automatically by permit events; the review pipeline is separate.
No execution cancellation or resumption UI beyond test runs. Versioning exists (published immutable) but no rollback UI.

---

## 7. Integrations

| Adapter | State |
| --- | --- |
| Local filesystem storage | Implemented, used by seed |
| S3-compatible storage | SigV4 code present; never exercised; type cast on fetch body |
| Console email | Implemented; writes to `data/outbox` |
| SMTP | Stub that throws |
| CSV | Export routes for permits/analytics |
| ArcGIS / Socrata property | Adapter code, no credentials, no calls |
| Accela / OpenGov | Unconfigured stubs, no calls |
| Webhooks/API keys | Not implemented |

The integration catalogue UI labels these honestly. There is no sync history, conflict detection, retry, credential UI,
webhook signature verification, or idempotency for external records, despite schema tables existing.

---

## 8. Performance

No load, latency, memory, or throughput measurement exists. By inspection:

- Dashboard issues roughly a dozen aggregate queries plus several list queries; fine at 126 rows, untested at 10⁵.
- Permit list uses `LIMIT/OFFSET` with a correlated findings count and a status-history subquery per row. At scale this
  needs keyset pagination and precomputed counters.
- Analytics computes stage durations by scanning status history and a correlated subquery; this will degrade.
- PDF extraction is synchronous CPU work in the web process; large plan sets block the event loop.
- No HTTP caching, no server-side cache, no query plan review, no connection pooling (SQLite has one connection).
- No indexes verified with `EXPLAIN QUERY PLAN`; several JSON/FTS queries are untested at volume.
- No backpressure on uploads beyond a 25 MB server-action limit (route uploads must enforce their own).
- No resource limits, health checks, or readiness probes.

The only honest statement: the demo is responsive at seed scale; production capacity is unknown.

---

## 9. Code quality and maintainability

**Strengths**

- Strict TypeScript; `tsc --noEmit` passes at capture (including generated route types).
- Domain logic isolated in packages; server-only boundaries marked; client bundles avoid `node:*` imports after fixes.
- Zod validation on request bodies; parameterised SQL; consistent error envelope with request IDs.
- Honest comments and ADRs; no fabricated claims in code.

**Weaknesses**

- No unit/integration/e2e tests or runner configuration; `vitest` and Playwright are dependencies only.
- No ESLint configuration file despite the `lint` script (running it would fail or use defaults).
- Duplicated patterns: several pages re-query the same shapes; no shared repository for pages/APIs.
- Large page components with embedded SQL (dashboard, analytics) are harder to test than service functions.
- Some types rely on `Record<string, unknown>` JSON parses without runtime schemas.
- `as unknown as BodyInit` in the S3 adapter hides a portability issue.
- Logging is `console.*` only; no structured logger, correlation beyond request ID, redaction policy, or OpenTelemetry.
- No CI, no pre-commit hooks, no dependency scanning, no bundle analysis.
- No licence file.
- Comments/docs drift: README and status claim routes are missing that other agents added; schema header is wrong;
  `.env.example` begins with `[TEMPLATE]`, says SMTP is implemented, and omits variables the code reads.

---

## 10. Prioritized technical remediation

| Priority | Item | Why | Effort |
| --- | --- | --- | --- |
| P0 | Finish permit list/detail/workbench and portal; run the acceptance lifecycle | No product without it | L |
| P0 | Fix seed dispositions/correction notices | Demo narrative is false otherwise | S |
| P0 | Add Vitest suites for state machine, authorization/tenant isolation, evidence gates, workflow validation | Protects invariants | M |
| P0 | Add Playwright acceptance spec and run it | Proves lifecycle | M |
| P0 | Fix auth page 404s; refresh docs/status | Visible defect and trust | S |
| P1 | Add CSP, HSTS, frame-ancestors, secure cookie config review; upload MIME/size/signature tests | Baseline hardening | M |
| P1 | Implement document upload/download with signed URLs and a PDF viewer | Flagship workflow | L |
| P1 | Education of AI claims in UI; enforce cost/timeout env limits; add coverage matrix | Trust | M |
| P1 | Add migration tooling or freeze schema with explicit migration scripts | Production path | M |
| P1 | Add structured logging, health endpoint, job metrics | Operability | S |
| P2 | Keyset pagination, counters, query plans, caching | Scale | M |
| P2 | Postgres port, object storage, separate worker, queue | Production architecture | XL |
| P2 | MFA/SSO, support grants, malware scan, retention enforcement | Enterprise procurement | XL |
| P3 | OCR/vector geometry pipeline | Coverage | XL |

---

## 11. Conclusion

The codebase has a coherent domain core and unusually disciplined honesty about AI limits. The gap between the domain
core and a pilot-ready product is not architectural elegance; it is complete workflows, test evidence, operational
hardening, and representative evaluation. Adding Phase 2 surface area before those are closed would increase risk, not
competitive advantage.
