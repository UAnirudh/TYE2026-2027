# Architecture decision records

Format: context → decision → consequences → status. Decisions describe what the repository does, including decisions
to **not** build something. Dates are decision dates; this file was consolidated on 2026-12-07.

---

## FRAIM project onboarding

**Context.** FRAIM work on CivicLayer needs durable product context and the same verification commands used by contributors.

**Decision.** Store the project brief, a short set of standing guardrails, and validation commands under `fraim/`. [AGENTS.md](../AGENTS.md) remains authoritative for project rules. FRAIM records the GitHub repository identity and uses conversation mode for work initiated by a user.

**Consequences.** Issue tracking and workflow automation require separate configuration. The smoke command validates the static showcase. Full application release checks use `bun run verify:release`.

**Status.** Adopted on 2026-12-17.

---

## ADR-001 — Modular monolith in a Bun workspace

**Context.** The brief calls for a web app, a document/AI service, a worker, and shared packages. A distributed system
on day one adds operational burden without evidence that the boundaries are right.

**Decision.** One Next.js application (`apps/web`) plus domain packages (`contracts`, `database`, `auth`, `rules-engine`,
`workflow-engine`, `integrations`, `document-intelligence`, `ui`). Package dependencies point one way; the web app
composes them. Bun workspaces manage installation; runtime scripts run on Node.

**Consequences.** Simple local setup and atomic changes. No independent scaling of document processing. Extraction
points are the job table, storage adapter, and AI provider interface. A future split must preserve tenant scoping and the
review invariants.

**Status.** Accepted.

---

## ADR-002 — SQLite through `node:sqlite` instead of PostgreSQL/pgvector/PostGIS

**Context.** The brief specifies PostgreSQL with pgvector and PostGIS. The demo must run on a Windows laptop with no
Docker or database service, and must be reproducible with one command.

**Decision.** Use Node 24's built-in `node:sqlite` (`DatabaseSync`) with WAL, foreign keys, FTS5, and JSON1. Schema is
created idempotently from `packages/database/src/schema.ts` (version 1). SQL is written in a portable shape but is not
PostgreSQL-compatible as-is.

**Consequences.**

- Zero external dependencies; fast local reset; single-writer concurrency; no row-level security.
- No pgvector: retrieval uses a hashed lexical vector plus FTS5. This is **not** a neural embedding system.
- No PostGIS: property geometry is stored in fixture data, and there is no spatial query.
- A production port needs PostgreSQL, a migration tool, `jsonb`/`timestamptz`, `tsvector` and/or a search service,
  `vector`, PostGIS, backups, and isolation testing.
- **Corrected 2026-12-08:** the schema header used to claim a Postgres translation lives in
  `infrastructure/migrations/postgres/0001_init.sql`. That directory and file never existed; the header now says so.
  There is no Postgres, pgvector, or PostGIS path in this repository.

**Status.** Accepted for the demo; production path open.

---

## ADR-003 — First-party authentication with scrypt and opaque sessions

**Context.** Government buyers often require SSO, but a demo cannot depend on an identity provider. Passwords must not be
stored reversibly, and tokens must not be readable from JavaScript.

**Decision.** Email/password with scrypt (N=16384, r=8, p=1, 64-byte key, random salt). Session tokens are 32 random
bytes; only a SHA-256 hash is stored. Cookie is `cl_session`, HTTP-only, SameSite=Lax, `Secure` in production, with a
7-day default TTL. Email verification and password-reset tokens are single-use and expiring. RBAC is an explicit
permission matrix in `@civiclayer/contracts`.

**Consequences.** No external identity dependency; no MFA, OIDC, SAML, SCIM, or device management. Password reset and
verification emails go to `data/outbox` via the console adapter, not to a real inbox. A production deployment needs SSO,
MFA, breached-password checks, and a managed secret.

**Status.** Accepted for the demo.

---

## ADR-004 — Durable jobs in SQLite instead of Redis/BullMQ

**Context.** Document processing and reviews are asynchronous. Redis/BullMQ is specified, but adding Redis breaks the
single-command local demo.

**Decision.** A `jobs` table with kind, payload, attempts, `run_after`, lock owner, idempotency key, progress, and error.
`claimJob` selects and marks a job in one transaction. An in-process loop processes up to three jobs per 1.5s tick
sequentially. `scripts/worker.ts` can run the loop separately. Failures retry with a delay up to `max_attempts`.

**Consequences.** Work survives a restart; no extra service; no horizontal consumers beyond database locking; no
dead-letter queue, scheduler UI, or metrics. Long PDFs block the single loop. Production should move to a real queue or
a dedicated worker deployment with concurrency limits.

**Status.** Accepted for the demo.

---

## ADR-005 — Local deterministic AI by default; external provider opt-in

**Context.** Government documents are sensitive. A demo must work with no API key, and a city may prohibit external
processing.

**Decision.** `AiProvider` interface with two implementations. `LocalDeterministicProvider` performs extractive sentence
selection, no network, and reports capabilities honestly (no json/vision/tools). `OpenAICompatibleProvider` requires
`AI_BASE_URL` and `AI_TEXT_MODEL`, probes `/models`, and refuses prompts containing tenant documents unless
`AI_ALLOW_EXTERNAL_DOCUMENTS=true`. Misconfiguration falls back to local mode. Deterministic rules and the review
pipeline function without a model.

**Consequences.** The demo is offline and reproducible. The local provider cannot reason generatively; it is intended for
quoting and abstention, not legal analysis. The external path is untested against a live endpoint and needs a
data-processing agreement, timeouts, cost limits, and redaction before production.

**Status.** Accepted.

---

## ADR-006 — Hashed lexical embeddings, labelled as such

**Context.** pgvector and a neural embedding model are not available. Retrieval still needs recall beyond exact keyword
matching.

**Decision.** Generate 384-dimensional hashed token/trigram vectors locally, label the model `civiclayer-hash-384-v1`,
store it with every chunk, and fuse cosine similarity with FTS5 BM25 using reciprocal rank fusion. UI and docs must not
call this "semantic search" without the lexical qualifier.

**Consequences.** No model download, no external calls, deterministic results. Morphological and semantic recall is
limited; the system can miss paraphrases. A production deployment should support a real embedding model and re-index
with an explicit model version.

**Status.** Accepted; explicitly a non-neural fallback.

---

## ADR-007 — Custom PDF extractor, no OCR

**Context.** PDF text and coordinates are required to link a finding to a drawing region. PyMuPDF/Tesseract are in the
brief but would add Python and native dependencies to the local demo.

**Decision.** A TypeScript PDF parser handles text-based PDFs using standard text operators, object streams,
FlateDecode, page boxes/rotation, and Helvetica width metrics. Bounding boxes are normalized to the page. Scanned pages
are marked `hasTextLayer: false`; the pipeline abstains. PNG/JPEG signatures are validated but no image understanding is
attempted.

**Consequences.** No OCR, no form XObjects, no Type3 fonts, no CAD/BIM. Complex architectural sheets may extract
partially or not at all. This is disclosed in the review report. A production path should add a vetted PDF library and
OCR with confidence tracking, plus manual alternatives.

**Status.** Accepted with explicit limitations.

---

## ADR-008 — Evidence-first review gates

**Context.** A plausible-sounding finding without a real citation is worse than no finding in a government context.

**Decision.** The review pipeline:

1. evaluates only rules whose applicability and facts are satisfied;
2. selects approved, effective regulation sections;
3. suppresses findings without a citation (records them as skipped);
4. verifies the evidence excerpt/page/bbox exists in the cited version;
5. rejects explanations containing numbers absent from evidence;
6. persists findings as recommendations pending human disposition;
7. supersedes pending findings on re-run but never removes confirmed findings.

**Consequences.** Fewer but more defensible findings; reviewers see "checks not performed" rather than false confidence.
Coverage depends on rule and extraction quality. The gates must not be weakened to increase finding counts.

**Status.** Accepted; core invariant.

---

## ADR-009 — Append-only audit hash chain

**Context.** Government records need a credible history of who changed what. A separate ledger service is out of scope.

**Decision.** Every audit event includes the tenant, actor, role, action, entity, metadata, timestamp, and a SHA-256 hash
over the payload plus the previous event's hash. `verifyAuditChain` recomputes the chain and reports the first broken
event.

**Consequences.** Accidental or opportunistic edits are detectable; a database administrator can still delete the whole
chain. Strong guarantees require shipping hashes to an external append-only sink and protecting the database. Audit
events are never updated or deleted by application code.

**Status.** Accepted.

---

## ADR-010 — Fictional Cedarbrook and Brightwater as seeded tenants

**Context.** Real permit data is sensitive and cannot be used for a public demo. Fabricated regulations risk being
mistaken for law.

**Decision.** Seed a fictional Washington municipality, Cedarbrook, with synthetic addresses, applicants, drawings,
regulations, rules, findings, corrections, inspections, and workflows. Add a deliberately small second fictional
tenant, Brightwater, with its own administrator, applicant, permit, document, finding, and synthetic regulation. Both
tenants are marked `is_demo`; the second exists to prove cross-tenant isolation and the draft-to-issuance and
correction-to-issuance paths, not to represent a customer. The Brightwater applicant also holds a Cedarbrook fixture permit so a shared-user write attempt
can be tested. Every regulation source is marked fictional. UI surfaces show a "Demo data" badge and the footer names
the active fictional tenant. A deterministic PRNG makes the primary seed reproducible.

**Consequences.** Safe to demonstrate; not evidence of real-world accuracy. Two tenants make read and write isolation
testable. Rules are illustrative and must not be presented as legal requirements. Real deployments require
tenant-specific regulation import and approval.

**Status.** Accepted; core safety constraint.

---

## ADR-011 — No public deployment or unverified external integrations

**Context.** The brief forbids public deployment without authorisation and requires honesty about integrations. The
environment has no municipal sandbox credentials.

**Decision.** The app binds to loopback and is not deployed. S3, ArcGIS, and Socrata adapters exist but are unexercised.
Accela and OpenGov are explicit "not configured" stubs that throw rather than pretend to sync. SMTP is a stub that throws;
the console email adapter captures messages locally.

**Consequences.** No claim of a live integration, no accidental production calls, no data leakage to third parties. The
integration catalogue is a design surface, not a working sync engine.

**Status.** Accepted.

---

## ADR-012 — Semantic design tokens and one light theme

**Context.** The brief specifies a precise palette and warns against generic AI dashboards. Dark mode is not requested.

**Decision.** Define CSS variables (`--cl-*`) for app/surface/brand/ink/line/status colours, radii, and shadows; map them
in Tailwind. Components use semantic classes, never raw hex values. Support reduced motion. Staff surfaces are dense;
public surfaces use larger type and 44px targets.

**Consequences.** Consistent visual language and easier theming. No dark theme, no user-level colour customization. Some
charts still use literal colours for series, which should migrate to tokens.

**Status.** Accepted.

---

## ADR-013 — No Python FastAPI service in this build

**Context.** The brief specifies FastAPI/Pydantic/SQLAlchemy for AI and document processing. The actual document
pipeline is TypeScript and runs in the same process.

**Decision.** Do not scaffold a second service that would be a stub. Keep extraction, retrieval, review, and evaluation
in `@civiclayer/document-intelligence`. Document the gap and the extraction point.

**Consequences.** One language and one deployable; simpler demo. No Python model ecosystem, no separate GPU/scaling
profile, no independent service boundary. If added later, it should consume document jobs and return structured results;
the current job payload and database records are the contract.

**Status.** Accepted; explicit non-implementation.

---

## ADR-014 — Honest, snapshot-based documentation

**Context.** The product is being built incrementally, and documentation can easily outrun the code.

**Decision.** `docs/IMPLEMENTATION_STATUS.md` records a dated snapshot of what exists and what does not. Capability
claims must be verifiable in the tree. Tests are not described as passing unless they were run. Vendor and research
claims carry sources, retrieval dates, and limitations.

**Consequences.** Documentation will sometimes lag a fast-moving tree; the status doc must be refreshed at each
milestone. Reviewers should prefer the code and the dated status over aspirational prose.

**Status.** Accepted; process rule.

---

## ADR-015 — No formal compliance certifications claimed

**Context.** Government procurement asks for SOC 2, accessibility conformance, and security attestations. The project has
none.

**Decision.** Do not claim or imply certifications, audits, or legal compliance. Describe controls and gaps precisely.
Provide a path to obtain independent assessment rather than self-attestation.

**Consequences.** Some procurement conversations cannot proceed yet. That is correct: a false claim is a disqualifying
risk. The documentation is written to support an honest security review.

**Status.** Accepted; hard rule.

---

## ADR-016 — The public showcase is a separate static build, not an export of the app

**Context.** The Phase 3 brief asks for a public product showcase and an interactive demonstration on GitHub Pages. The
obvious shortcut is `next export` or `output: "export"` on the existing application, which would give a public URL with
the real UI.

**Decision.** Keep two artifacts. `site/` is a dependency-free static showcase plus a browser-local demonstration that
simulates the workflow. The Next.js application in `apps/web` is unchanged and remains the only place where review gates,
tenant scoping, and audit history are actually enforced.

**Consequences.**

- The showcase can be published publicly without exposing authentication, the database, or a synthetic backend.
- The demonstration cannot prove server-enforced behaviour, and every page says so. It is a walkthrough of the design,
  not an implementation of the product's security model.
- A static export was rejected because the product's claim is that human gates and evidence checks are enforced by the
  server; exporting them to the browser would demonstrate the opposite.
- Two surfaces must be kept consistent as the product changes. The showcase is versioned with the code, and its claims are
  limited to what the repository can support.

**Status.** Accepted.

---

## ADR-017 — Validate the Pages build with a dependency-free Node script

**Context.** The Pages workflow must not publish a page with broken asset paths, a missing demo, or a JavaScript syntax
error. The repository's real checks need a Bun install, TypeScript, and Vitest, which is slow for a change that touches
only HTML and CSS.

**Decision.** `scripts/check-site.mjs` validates `site/` with the Node standard library alone: required files, parseable
scripts, resolvable local references, no root-relative URLs (which break on a project subpath), required metadata, a
working link to `demo.html`, and `noindex` on the demonstration. The workflow runs only that script; full-stack checks
live in `.github/workflows/ci.yml`, which runs on changes outside `site/`.

**Consequences.** Fast, least-privilege publishing with no third-party action beyond GitHub's own Pages actions. The
script checks structure, not rendering: layout regressions, contrast, and behaviour still need a human or a browser test.

**Status.** Accepted.

---

## ADR-018 — Application completeness is configuration-driven, deterministic, and non-AI

**Context.** Phase 9 asks for a reusable application-completeness capability. The product already has a submission
checklist and an AI pre-check, but neither produces a stored, reproducible answer about configured fields and documents.

**Decision.** Add a pure completeness evaluator in `@civiclayer/rules-engine`, driven only by the tenant's permit-type
configuration. Use three-valued conditional logic, treat unprocessed and superseded documents as unavailable, report
disagreements without choosing a value, and persist results under a deterministic fingerprint. Never call a model and
never change a permit status. The full rationale and Phase 9 decisions (D9-01…D9-06) are in
[`phase9/DECISIONS.md`](phase9/DECISIONS.md).

**Consequences.** A complete report is a presence-and-consistency statement, not compliance. A municipality without a
complete configuration gets an honest but limited report. Configuration version history and a machine identity are
still missing.

**Status.** Accepted.

---

## ADR-019 — Applicant readiness translates the completeness report; it does not re-evaluate it

**Context.** Applicants need pre-submission feedback, but a second checklist implementation would drift from the one
staff use. The completeness report is written for staff and contains configuration versions, internal keys, and every
unsupported check.

**Decision.** Derive the applicant view with a pure mapping in `@civiclayer/rules-engine` (`readiness.ts`). The mapping
groups the existing report into ready, missing information, needs clarification, manual verification, unsupported check,
and configuration problem. It adds no rule, calls no model, and cannot change the completeness outcome. The applicant
pre-check does not persist a report or write an audit event, and it does not disable submission. If the configuration
cannot be parsed, the applicant sees a configuration problem with a contact action instead of an error page. The
readiness calculation itself persists nothing and writes no audit event; the full regulatory pre-check may write its
own review records.

**Consequences.** Staff and applicants see the same deterministic evaluation. The wizard now shows the readiness view
on the Documents step, but its hard document gate still reads `required_documents_json` directly, which is recorded as
remaining work. The readiness view is advisory:
it is not an approval, not a compliance result, and not a guarantee. Applicant-facing accuracy has only been measured on
hand-written synthetic cases.

**Status.** Accepted.

---

## ADR-020 — Parse explicit drawing text deterministically; do not infer geometry or compliance

**Context.** Phase 13 asks for a hierarchical architectural document model, sheet relationships, and precise dimension
parsing. The repository has no OCR, CAD/vector parser, vision model, or calibrated drawing geometry. It does have native
PDF text, line-level bounding boxes, and text-layer status for every stored page.

**Decision.** Build the drawing model only from stored page text and boxes. Identify a sheet from an explicit title-block
sheet number; if none exists, use a unique drawing-index entry and label the title `index_inferred`. Parse dimensions
only from explicit dimension text with a unit or an explicit feet/inches mark, normalise the canonical value to
millimetres, and preserve the raw text, label, unit system, alternates, and page box. Reject bare numbers, scale ratios,
slopes, pitches, grades, per-foot rates, bearings, areas, and unlabelled pairs, and expose the rejection or ignore counts.
Extract references only when a sheet number is
stated with an explicit reference verb (`SEE`, `REFER TO`, `PER`, or a detail/section/elevation callout); unresolved
targets stay marked as unresolved. Expose the model read-only through a session- and tenant-checked route and a review
tab. The model echoes the stored document and version IDs and is marked unverified. It is computed on demand; it adds no
table, job, model call, or audit event, and it cannot approve, deny, or decide code compliance.

**Consequences.** The model works on text-layer PDFs and abstains on scanned sheets. Coordinates are text-box locations,
not measured geometry; dimensions are the values printed on the sheet, not independently verified. Index-only titles,
dual-unit disagreements, and unresolved references are visible instead of silently resolved. The synthetic benchmark
(8 pages, 21 length dimensions, 6 references, 9 ignored ratio/slope lines) measures the parser against hand-written
labels and is not evidence of real-world drawing accuracy. OCR, vector extraction, vision, scale calibration, and revision-aware drawing comparison
remain future work.

**Status.** Accepted; implemented for text layers.

---

## ADR-021 — Sweep the product in a browser, and report unavailable release checks as not verified

**Context.** Phase 14 asks for an autonomous browser quality assurance system and one release verification command. The
repository has Playwright, a fresh isolated seed, and a production build, but most routes were only HTTP-checked. A
missing applicant help page and a staff-dashboard overflow reached the tree without a test noticing them.

**Decision.** Add a read-only Playwright sweep of the staff, applicant, and public routes. It records console errors,
uncaught exceptions, failed same-origin requests and 4xx/5xx responses, unexpected redirects, and horizontal overflow
at desktop and phone widths. It does not click mutating controls. Add `scripts/verify-release.mjs`, which runs the
executable gates in dependency order and prints the checks that cannot be performed in this repository as BLOCKED or
SKIPPED. A skipped or blocked check is never counted as a pass, and the command exits non-zero only when an executed
gate fails.

**Consequences.** Broken links, missing assets, and overflow defects become reproducible. The sweep is not an
accessibility audit, a visual regression suite, a cross-browser test, or a security review, and the release command does
not verify a hosted deployment. Playwright remains outside CI while the account's Actions minutes are blocked. The
sweep reports what it observed on synthetic data; it does not prove the absence of defects.

**Status.** Accepted; implemented.

---

## ADR-022 — Rotate evidence boxes with the page instead of moving the stored coordinates

**Context.** The PDF viewer can rotate a page. Evidence boxes are stored in unrotated page coordinates. Before this
change the highlight stayed at its unrotated screen position, so after a quarter turn it covered the wrong part of the
page.

**Decision.** Add a pure coordinate transform for 0/90/180/270 degrees and apply it only when the viewer renders the
highlight. The stored box is unchanged, no coordinate is inferred, and the canvas remains the positioning reference.
The transform is unit-tested and the browser test checks the highlight stays inside the rotated canvas.

**Consequences.** A highlight follows its text after rotation. The transform assumes the extraction boxes describe the
unrotated page, which is the documented contract. It is not image registration and does not correct a mis-extracted
box. Zoom and fit-width continue to place the highlight by fraction of the rendered canvas.

**Status.** Accepted; implemented.

---

## ADR-023 — Drive a deterministic synthetic population through the real services

**Context.** Unit and browser tests cover selected paths. They do not show whether the lifecycle stays consistent across
hundreds of applications, mixed document problems, reassignment, repeated corrections, failed extraction, and
withdrawal. A separate service-shaped test harness would duplicate logic and could pass while the product failed.

**Decision.** Add `apps/web/lib/simulation/population.ts`, `integrity.ts`, and `runner.ts`, with the CLI
`scripts/simulate-municipality.ts`. The population generator is pure and seeded, so 100 and 2,000 applications get the
same proportions. The runner creates an isolated SQLite database and storage directory, seeds the fictional Cedarbrook
configuration, and calls the real services: `createApplication`, the shared document ingestion path, `transitionPermit`,
`runPermitReview`, finding disposition, correction notice/response/resolution, inspection request/result, and the
workflow executor. It constructs the session context that the auth layer resolves from the membership row, so the HTTP
cookie layer is not exercised. After every application it checks stored invariants: status-history continuity,
timestamps, citation and evidence links, review-run links, disposition records, correction item and notice state,
document version chains and checksums, task ownership, assignment membership, workflow ownership, and the tenant audit
chain.

**Consequences.** Defects become reproducible at scale and their fix is covered by a unit regression where the behaviour
is pure. The simulation is synthetic and local: it does not measure real municipal data, HTTP performance, concurrency,
or SQLite behaviour under parallel writers. It is not a release gate because 2,000 applications take minutes; the
release command stays fast. Passing the simulation does not prove the absence of defects.

**Status.** Accepted; implemented.

---

## ADR-024 — Seal each rule-based finding as a re-verifiable assessment record

**Context.** Phase 17 asks for proof-carrying assessments and a neuro-symbolic split between understanding and
verification. Before this decision, a finding stored its conclusion, citation, and evidence pointer, but not the
complete input that produced it: the rule definition at evaluation time, the typed facts with provenance, and the
applicability result. A later rule edit, a changed fact, or tampering could leave a stored recommendation unsupported
without any reader being able to tell. The existing evidence gate checks citations and excerpts; it cannot re-execute the
rule.

**Decision.** Add a sealed assessment record for every rule-based finding. The record freezes the rule logic and version,
the typed facts and their provenance, the applicability assessment, the citation snapshot with a hash of its text, the
evidence pointer, the unresolved dependencies, and a `pending` disposition. `verifyAssessment` re-executes the frozen rule
from the stored facts and re-derives the applicability result and dependencies, then checks the outcome, message,
conditions, citation completeness, status and a strict ISO effective date, fact closure, evidence-pointer completeness,
and disposition legality. A malformed stored row returns `record_malformed`; it never throws. A record that claims a
reviewer disposition is rejected. `verifySealedAssessment` also recomputes a SHA-256 content hash. The read model
rechecks the links the pure verifier cannot see: permit and tenant, the current section text, the effective window, the
document version, and the page. A changed current status is shown as a note, not a failure, because the record describes
the version in force at submission. The reviewer panel shows `Record verified` or `Record failed` with the failures, the
per-record notes, and a minimal clarification plan. The assessment route is staff-only; an applicant receives 403 even
for their own permit, consistent with the portal's confirmed-findings-only policy. A reviewer may dismiss a failed
record's finding but cannot confirm or modify it until the failures are resolved. A record is never described as
compliance, a legal proof, or a decision.

Three pure modules support the same layer: temporal resolution (which approved version was in force, with overlaps,
missing dates, gaps, and stale citations reported to a person), bounded rule equivalence (a canonical threshold partition
over the supported operators; `contains` and oversized domains return `undecided`), and minimal clarification planning
(the smallest practical fact set, exact within a budget and otherwise a reported greedy cover).

**Consequences.** Stored findings gain a new table and a small write cost; the 100-application run measured
12.79–14.12 applications/s across runs, which is a developer measurement, not a capacity figure. The hash detects
accidental or simple
tampering in the same database; it is not a signature, and an administrator who can rewrite the database can rewrite the
hash too, as with the audit chain. A cross-document contradiction finding has no rule to re-execute, so it deliberately
has no assessment record. The equivalence check is sound only for the supported expression language and is evidence for a
human reviewing a rule migration, never a reason to replace an approved rule automatically. Temporal conflicts are
reported, never resolved by inferred legal precedence. The experiment compares the new verifier with the repository's
existing evidence gate, not with an LLM: no external model is authorised in this repository.

**Status.** Accepted; implemented for rule-based findings.

---

## ADR-025 — Reason over verified bounds, and show a counterexample for a rule change

**Context.** A drawing dimension is often known only within a stated tolerance or a plausible reading range, while the
rule evaluator works on one point value or abstains. Phase 18 asks for abstract interpretation over incomplete
regulatory facts and for a counterexample generator that explains a rule change. Both must stay away from legal
conclusions and must not invent precision.

**Decision.** Add two pure modules to `packages/rules-engine`.

`intervals.ts` classifies a numeric requirement (`gt`, `gte`, `lt`, `lte`) over a verified interval as
`entirely_true`, `entirely_false`, `overlaps_threshold`, `insufficient_information`, or `invalid_interval`. For these
monotone operators the truth set is convex, so testing both bounds decides the interval; an exclusive bound equal to the
threshold stays conservative and abstains. Only a `verified` interval with at least one evidence pointer may decide a
requirement. An interval that crosses the threshold reports the verified fact that would settle it. Conjunction and
disjunction combine decisions without ever turning unknown into a decision. `intervalFromFact` accepts only a verified,
numeric, page-located document fact, so an unverified or unlocated value cannot become a bound.

The review pipeline now supplies that bound from its own stored data. When the same numeric field is read on more than
one sheet in the same unit, the pipeline records the lowest and highest reading as `bounds` plus one evidence pointer per
reading. The fact becomes `verified` only when every reading has a document version and a page; otherwise it stays a
point or an unverified fact. The bound is never invented from a tolerance, a scale, or drawing geometry. The sealed
assessment record stores the bounds and every pointer, and its hash covers them. Both the pipeline and
`verifyAssessment` evaluate through the new `evaluateRuleWithIntervals`, so a stored record that had a range re-executes
to the same outcome. A range wholly on one side of the threshold leaves the point outcome unchanged; a range that crosses
the threshold turns a decided point outcome into `unable_to_determine`, which asks a person for the exact measurement. A
point interval carries no new information and is skipped, so the wiring cannot change a result that has one reading.

`counterexample.ts` turns the bounded `compareRuleLogic` result into a readable synthetic case. It prefers a numeric
boundary case, but only when both rule versions actually ran the numeric check; otherwise it formats the first
canonical witness. It returns `equivalent` or `undecided` honestly, states its limitations on every result, and never
publishes a rule.

**Consequences.** The interval classifier answers cases that abstain today and abstains where the evidence does not
settle the question. The reproducible experiment (`bun run experiment:intervals`) measured 504 of 648 synthetic cases
answered (77.8%), 0 wrong answers, 0 soundness violations against 41 sampled points per case, and 144 of 648 cases
(22.2%) where a midpoint point estimate would assert more than the interval supports. Those are synthetic numbers, not
municipal measurements. The interval reasoning is now wired into the review pipeline and sealed-assessment verification,
but it only changes an outcome when stored readings on different sheets disagree and straddle a numeric threshold. In the
current extraction data that is an uncommon case, so most reviews behave as before; no measured frequency on real
drawings exists. The bound must come from verified evidence; an inferred or unsourced interval only produces a request
for a person, never a finding. The pipeline version is `2026-12-10.reasoning-v7`; a cached run from an older version is
not reused. The counterexample module remains a pure review aid with no product screen, not an automatic migration.

**Status.** Accepted; interval reasoning and bound recording are implemented and wired into the review pipeline and
sealed-assessment verification. The reviewer panel displays the stored range and pointers; the counterexample module is
not exposed.

---

## ADR-026 — Show every recorded reading, and fail a record on a broken pointer

**Context.** The pipeline started storing a range when two located sheets disagree, but the reviewer panel showed only a
fact count. A reviewer could read the abstention message without seeing the two values behind it. The read model also
checked only each fact's primary document version and page, not the additional pointers that a range carries.

**Decision.** Show each bounded fact in the assessment panel as the range, its unit, the number of located readings, and
a collapsible list of every `version:page` pointer, with text that says whether the range crosses the threshold. Keep the
information as text, not colour. Extend the read model to validate every pointer against the application's document
versions and stored pages. A pointer to another application, a missing version, a missing page, or a malformed string
fails the record. The panel still does not show a page image or excerpt for the two readings, and the sealed record is
unchanged by this display work.

**Consequences.** Reviewers can now see why a check abstained and where each reading came from. A range whose evidence
has been partially deleted fails closed instead of appearing verified with one surviving reading. The panel adds one
collapsible list per bounded fact; it does not prove the readings are correct, and it is not a legal conclusion. The
new 504-case experiment of the wired refinement reports that 168 of 504 synthetic two-reading cases disagreed (33.3%)
and the range abstained on all of them with no wrong refinements. That is a synthetic wiring measurement, not extraction
or municipal accuracy.

**Status.** Accepted; implemented and unit-tested. The panel was also reviewed in a browser on a seeded bounded finding
(9–11 ft from two located readings) at 1280px; both pointers and the abstention text rendered.

---

## ADR-027 — Show the plan before a rule runs, and never call readiness a result

**Context.** `planReview` was tested but unreachable, so a reviewer could not see which configured checks would run,
which would ask for information, or which the product cannot assess. The review page jumped from the permit header to a
workbench full of findings, which made a partial review look complete.

**Decision.** Render a pre-review plan on the review page. The read model gathers the stored documents, rule library,
extracted fields, application answers, property data, and the permit type's required documents, marks facts as supplied
when they are stored or deterministically derivable, and calls the existing pure `planReview`. The panel lists every
enabled rule as ready or blocked with the blocker, the missing required documents, the departments, the unsupported
areas, and the plan limitations. It uses text labels, not colour alone. A rule with invalid configuration is reported
in the unsupported list rather than shown as ready. The plan never claims that a rule passed; readiness means the
inputs exist, not that the requirement is met.

**Consequences.** A reviewer can see the shape of the review before it runs and can ask for missing facts early. The
plan understates readiness for facts the pipeline derives in ways the loader does not replicate, and it does not apply
scope conditions. It is not a result and cannot replace a review. The panel adds one server query set per review page
load; no caching was added. A component test and one browser test assert a ready cell, a blocked cell, the summary, and
the disclaimer.

**Status.** Accepted; implemented and covered by unit, component, and browser tests.

---

## ADR-028 — Version the Golden Dataset, and gate every split and component

**Context.** The deterministic benchmark covered the rule engine, compiler, guard language, and workflow graph, but it
had no split discipline and no document-intelligence cases. An aggregate pass count could not show whether
classification, dimension parsing, or evidence location had regressed, and no result recorded per-case latency or the
dataset version.

**Decision.** Add a versioned synthetic Golden Dataset (45 cases) with four splits: development, validation, regression,
and held-out. It measures document classification, explicit dimension parsing, evidence-box location, and deterministic
rule outcomes by calling the shipped components. A unified command (`bun run benchmark:intelligence`) runs the existing
deterministic suites and the golden cases, records versions, sample sizes, per-case latency, and end-of-run memory, and
writes one JSON file. The gate requires every case in every split and every component to pass; a short split or a
component regression fails the command. A missing split fails validation instead of being ignored.

**Consequences.** A change to extraction, classification, or a rule now has a reproducible before-and-after signal, and
a broken category cannot hide behind a higher total. The dataset is hand-authored in this repository, so a perfect score
is a regression signal, not accuracy on real drawings or municipal forms. The held-out split was not used for tuning,
but it is not an independent sample. The cases cover four components only; retrieval, OCR, sealed-assessment
verification, and the stored rule library are not in this benchmark. Latency is one local run, not throughput. The
release command now executes the benchmark, so a failing golden case blocks release.

**Amendment (golden-v2).** The dataset grew to 71 cases and two components: sealed-assessment verification and interval
reasoning. Assessment cases seal a record with one synthetic rule and citation, apply one labelled defect, and assert the
verifier's failure code. Interval cases assert each comparison decision and the rule-level abstention on a crossing
range. The component threshold stays at 100%: the cases are deterministic assertions, and a lower value would hide a
regression. Both additions run through the shipped implementation, so they measure the verifier and the classifier, not
extraction or a real stored record. `verify:release` was not rerun after this extension.

**Status.** Accepted; implemented with six runner tests, including sabotaged cases that must fail the gate, and wired
into `verify:release`.
