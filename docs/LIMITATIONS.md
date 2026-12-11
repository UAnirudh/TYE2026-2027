# Limitations

This is the honest inventory of what CivicLayer does **not** do. It exists so that no one — engineer, salesperson, or
municipal buyer — mistakes the demonstration for a production permitting system. See
[`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md) for what is present.

**Snapshot: 2026-12-10.** The tree is changing; re-check before relying on a limitation being resolved.

---

## 1. Product and UI

| Area | Limitation |
| --- | --- |
| Applicant portal | Portal routes and wizard exist. The draft-to-issuance path (wizard, upload, pre-check, submission, staff intake, approval, issuance) and the correction-to-issuance path including the applicant's own inspection request are browser-tested, but on separate applications; failure paths are not. Signup is Cedarbrook-only. |
| Permit management | Permit list, detail, intake, review workbench, comparison, transitions, and applicant portal are present. No bulk actions, saved-view sharing, or external system sync. |
| Application completeness | Deterministic engine, stored report, staff panel, and standalone endpoint exist and are tested. It checks configured field and document presence and explicit value consistency only. It cannot validate document content, infer unstated facts, or decide compliance. The pre-check and the Documents step now show a readiness view from the same engine, but the Documents step's hard gate still reads the permit type's required-document list separately. The readiness check is not persisted, and there is no configuration version history or machine identity. |
| Review workbench | PDF viewer, evidence highlighting, finding disposition, and revision comparison are present. The page now shows a pre-review plan of ready and blocked checks, missing documents, and unsupported areas. Plan readiness reflects stored uploads and facts only; it does not verify their accuracy, apply scope conditions, or predict an outcome. No annotations, CAD/vector comparison, or measured geometry. |
| Review queue | `/staff/review`, `/staff/my-work`, `/staff/applicants`, and `/staff/inbox` exist. Reviewer filters and bulk work are limited. |
| Inspections | Inspection queue, detail, scheduling, and result UI exist. No calendar integration, offline/mobile field mode, photo upload, or voice notes. |
| Workflow builder | Present in the tree (React Flow canvas, validation, publish, test), but not verified for correctness or accessibility in this documentation pass. Execution is a deterministic simulation for test runs; it does not drive real permits end to end. |
| Admin | Departments, permit types, forms, regulations, integrations, audit, and settings pages are present but were not verified in this pass. Several are read-mostly. |
| Marketing | All ten requested routes exist, but content and forms were not verified against every requirement in this pass. |
| Platform console | `/platform` exists for aggregate operations. Support grants are a permission constant, not a time-limited feature. |
| Analytics | Dashboard, `/staff/analytics`, and CSV export exist. No p90, measured backtesting, planning/scenario simulator, or ROI reporting. The lifecycle simulator (section 7) is test tooling, not a planning or ROI model. |
| PDF.js / MapLibre | PDF.js powers the staff viewer and comparison overlay. MapLibre remains a dependency only; there is no map. |
| TanStack Table/Query, React Hook Form | Dependencies only; no tables, query client, or RHF forms in the current tree. |
| Dark mode / i18n | Not implemented. |
| Public portal marker | No public-facing permit search or transparency portal. |

---

## 2. Document and AI

| Area | Limitation |
| --- | --- |
| OCR | Not implemented. Scanned PDFs and images are flagged and the pipeline abstains; it does not read them. |
| PDF coverage | Custom extractor supports text-based PDFs with standard text operators and FlateDecode. No form XObjects, Type3 fonts, encryption, or robust repair. Complex sheets may extract partially. |
| Computer vision | No image understanding, no sheet/region classification from pixels, no CAD/BIM parsing. |
| Measurements | Values are read only from explicit text/dimension strings or application fields, never from drawing geometry or image scale. Dual-unit annotations preserve both values and flag disagreement. Bare numbers, ratios, bearings, and areas are rejected. |
| Drawing model | A read-only text-layer model identifies sheets, drawing-index entries, explicit dimensions (normalised to millimetres), and stated cross-sheet references, with page boxes and rejection counts, and shows them in the review workbench. The seeded correction fixture is a two-page revision with a resolved reference in both directions; the panel's page transition, reference navigation, stored highlight position, and highlight after rotation are browser-tested. It also counts scale, slope, pitch, grade, ratio, and per-foot lines as ignored non-length annotations. No OCR, vector geometry, vision, symbol/room recognition, scale calibration, or revision-aware drawing comparison. It does not decide compliance. One 8-page synthetic benchmark and three generated-PDF tests; no real municipal plan set. |
| Structural/fire engineering | Not performed and must not be implied. Findings are administrative/zoning/document checks from configured rules. |
| Embeddings | Hashed lexical vectors (`civiclayer-hash-384-v1`), not a neural model. Semantic recall is limited; no pgvector. |
| Local AI | Extractive only; cannot generate legal reasoning. It can quote context and abstain. |
| External AI | Adapter exists but was not tested against a live provider. Vision/tools/JSON support is probed, not guaranteed. No cost enforcement beyond a configuration constant. |
| Classification | Heuristic/document-text based; may misclassify ambiguous drawings. Reviewers must confirm. |
| Field extraction | Conservative; emits only values with evidence. Coverage varies by drawing format. |
| Evaluation | Synthetic labelled cases for the deterministic rule engine and an 8-page synthetic drawing benchmark (21 dimensions, 6 references). The Golden Dataset v2 adds 71 hand-authored cases across four splits for classification, dimension parsing, evidence location, two rules, sealed-assessment verification, and interval reasoning, with a gate that fails on any split or component regression. Assessment cases test the verifier's checks against one labelled defect each and do not come from a real review run; interval cases start from a range already recorded as verified, so bound extraction accuracy is not measured. The held-out split was not used for tuning, but it was authored in this repository and is not an independent sample. No production dataset, no reviewer-agreement study, no real-world drawing accuracy claim, and no external-model comparison. |
| Assistant | Answers only from retrieved approved text; may abstain often in local mode. Prompt-injection detection is heuristic. No action execution. |
| Assessment records | Rule-based findings are sealed with their rule, facts, citation snapshot, and evidence pointer, and re-verified on read. A verified record is an integrity statement, not a compliance result or a legal proof. Cross-document contradiction findings have no record because there is no rule to re-execute. The integrity hash is not a signature. A malformed stored record fails closed, and a reviewer may dismiss but not confirm or modify a finding whose record fails verification. The route is staff-only; applicants receive 403 because pending assessments are internal. The comparison experiment uses 112 synthetic records generated from the same rule builder as the candidate, so it tests the verifier's checks and is not a measure of extraction accuracy; it compares against the repository's own evidence gate, not an external model. No municipal data is involved. |
| Bounded interval reasoning and rule counterexamples | Interval reasoning is wired into the review pipeline and sealed-assessment verification. A bound comes only from two or more located readings of the same numeric field in the same unit, so it never comes from a tolerance, a scale, or drawing geometry; one reading stays a point, and a reading without a version or page is not verified. A range that crosses a threshold turns a decided outcome into `unable_to_determine` and asks a person; a range wholly on one side leaves the point outcome unchanged. The sealed record stores the bounds and every evidence pointer. The classifier is conservative at exclusive bounds and supports only the four numeric comparison operators. The reviewer panel lists the recorded range, the reading count, and every evidence pointer, and a pointer to another application or a missing page fails the record. The panel does not show a side-by-side page image or excerpt for the two readings. The counterexample remains a pure synthetic migration aid with no product screen, not an approval. The first experiment reports 504/648 cases answered with 0 wrong answers against sampled values. A second 504-case experiment of the wired refinement found that two readings disagreed in 168 cases (33.3%) and the range abstained on all of them, with 0 wrong refinements. Both use generated cases, not municipal drawings, and neither measures how often real sheets disagree or how accurate a bound is. |
| Temporal and equivalence reasoning | Pure modules with unit tests. They resolve a version, report overlaps, gaps, missing dates, stale citations, and affected active reviews, and compare two supported rule expressions over a bounded domain. They are not exposed in the admin UI, do not choose legal precedence, return `undecided` for substring matching or oversized domains, and never publish a rule change. The demo regulation metadata is synthetic. |
| Document upload | Authenticated upload, download, and page routes exist. Uploads rely on signature checks and private storage; there is no malware scan, OCR, or archive inspection. |

---

## 3. Workflow and domain

| Area | Limitation |
| --- | --- |
| Fees and payments | No fee calculation, invoicing, receipts, refunds, or payment integration. A fee value exists on permit types. |
| Appeals | `APPEALED` is a state only. No deadlines, hearing body, evidence package, or decision record. |
| Expiry and renewal | `EXPIRED` is a state only. No expiry job, notice, or renewal workflow. |
| Revisions after issuance | Not modelled as a separate application; no revision review path. |
| Multi-department review | One assigned reviewer and generic tasks. No per-department parallel review UI, per-department due dates, or consolidated comment policy. |
| SLA/business calendars | Target dates are simple day offsets. No business-day calendar, holidays, or pause/resume. |
| Notifications | In-app only. Console email captures to `data/outbox`; SMTP throws by design. No SMS, push, or calendar invites. |
| Search | Permit/regulation palette search only. No full-text permit search, saved views, or advanced filters. |
| Bulk actions | No bulk assign/tag/export of permits. |
| Licensing, code enforcement, public records | Not implemented. 311 is implemented separately; business licensing, code enforcement, and public records remain absent. |
| Residents/public | No public permit lookup, notice, or comment features. |

---

## 4. Data and platform

| Area | Limitation |
| --- | --- |
| Database | SQLite via `node:sqlite`; single writer. No PostgreSQL/pgvector/PostGIS. No row-level security. |
| Migrations | Idempotent schema creation only; no migration runner, ordering, or rollback. |
| Retention | `retention_years` and `legal_holds` exist; **nothing enforces them**. No purge, hold, or destruction log. |
| Data export | CSV analytics only. No tenant data export or portability package. |
| Backups | Manual copy of database + storage; no automation or restore test. |
| Concurrency | Last-write-wins on many updates; no optimistic locking. |
| Audit | Local hash chain; a database administrator can delete it. No external anchor or WORM storage. |
| Multi-tenant | Application-enforced isolation; no database RLS. Cross-tenant automated tests cover permits, files, search, CSV, staff and portal pages, selected writes, and staff notifications; they are not an exhaustive every-route audit. |
| Platform operations | No tenant provisioning UI, support grants, usage metering, or tenant health. |
| Time zones | Timestamps are UTC; display uses locale formatting. No per-municipality business-time logic. |
| Accessibility of stored documents | Uploaded PDFs may be inaccessible; no remediation or alternate-text workflow. |

---

## 5. Integrations

| Integration | Status |
| --- | --- |
| Local filesystem storage | Implemented and used. |
| S3-compatible storage | Adapter implemented (SigV4) but **never exercised** against a live endpoint. |
| Console email | Implemented; writes JSON files to `data/outbox`. |
| SMTP | **Not implemented.** A stub throws a clear error. `.env.example` incorrectly says the adapter is implemented; fix the comment. |
| ArcGIS | Adapter implemented but untested; requires key and service URLs. No map. |
| Socrata | Adapter implemented but untested; no dataset configured. |
| Accela | Explicit unconfigured stub. No API calls. |
| OpenGov | Explicit unconfigured stub. No API calls. |
| CSV | Parse/write utilities only; no import/export UI or sync job. |
| Webhooks | Not implemented. |
| OIDC/SAML/SCIM | Not implemented. |
| Payments, SMS, calendar, e-signature | Not implemented. |

No integration may be described as live, certified, or tested.

---

## 6. Security and compliance

| Area | Limitation |
| --- | --- |
| Certifications | None. No SOC 2, ISO 27001, FedRAMP, StateRAMP, CJIS, HIPAA, or WCAG conformance. |
| Security testing | No penetration test, SAST/DAST, dependency scanning, or CI security gate. |
| Cross-tenant testing | No automated test proving isolation across every route. |
| MFA/SSO | Not implemented. |
| Malware scanning | Not implemented. File signatures and private storage only. |
| Upload limits | No HTTP-layer size limit or decompression-bomb defence in the current upload path. |
| Support access | No audited, time-limited grant; platform operators are simply blocked from tenant permits. |
| Encryption | TLS assumed at deployment; credentials AES-GCM with a key derived from `AUTH_SECRET`; no KMS or field-level encryption. |
| CSP | No Content-Security-Policy. |
| Rate limiting | In-process table, IP-based, no edge/WAF protection. |
| Logging/monitoring | Console logs only; no SIEM, alerting, or PII redaction pipeline. |
| Incident response | Documented outline only; no on-call, contacts, or tested runbook. |
| Retention/legal hold | Not enforced. Public-records redaction and release are absent. |
| Accessibility | WCAG 2.2 AA intent; no audit, screen-reader test, or axe/Playwright suite. |
| Legal | Not legal advice; no contracts, DPAs, insurance, or municipal authorisation. |

---

## 7. Testing and quality

| Area | Limitation |
| --- | --- |
| Unit tests | 275 Vitest tests in 31 files. No exhaustive integration, accessibility, or load tests. |
| Integration tests | Partial: HTTP probes recorded in `docs/phase2/TEST_RESULTS.md`; not a committed integration suite. |
| Authorization tests | Playwright covers cross-tenant staff and applicant API/page access in both directions. |
| Cross-tenant tests | Two Playwright tests against a second fictional tenant. Coverage is targeted, not every endpoint. |
| Document processing tests | 30 drawing tests: 19 dimension-parser tests, 8 drawing-model tests including the synthetic benchmark, and 3 generated-PDF tests through the real extractor. No OCR, vector, or scanned-document test. |
| Rules/workflow tests | Covered by Vitest: rules evaluation, workflow validation, lifecycle gates, and evidence tests. No live integration suite. |
| AI output validation tests | Unit tests cover citation/evidence gates and normalized boxes. No measured accuracy on authorised documents. |
| Completeness accuracy | A 20-case synthetic labelled benchmark reports 1.00 precision and recall on 16 labelled gaps. The cases and labels are hand-written, so this is not municipal accuracy and must not be presented as such. |
| Drawing accuracy | An 8-page synthetic benchmark reports 21/21 length dimensions, 6/6 references, 8/8 sheet-identity labels (7 sheets identified), 9/9 ratio/slope lines ignored, and 1 inferred title. The pages and labels are written by the repository authors, so this is parser regression coverage, not real-world drawing accuracy. |
| Accessibility tests | No automated accessibility audit. The browser sweep checks overflow and console errors at two viewport widths only; keyboard operation and screen-reader output were not reviewed. |
| End-to-end tests | Twenty Playwright tests against a production build and fresh seed: cross-tenant isolation, a draft → upload → pre-check → submission → intake → approval → issuance application, correction → response → approval → issuance → inspection request on a seeded candidate, four failure paths (invalid upload, unsigned declaration, role-forbidden approval, approval blocked by pending findings), the completeness panel, the standalone evaluator, an applicant readiness API call, the readiness panel inside the wizard, the Documents-step panel that names four missing documents before the required-document gate, a drawing panel that shows a sheet identity and an explicit dimension, follows a stated reference across two pages, checks the stored highlight box before and after rotation, and returns 404 across a tenant boundary, and a read-only quality sweep of the staff, applicant, and public routes with a phone-width overflow pass. One record is not carried from draft through correction, other failure modes are not covered, the sweep is Chromium-only, and it does not click mutating controls. |
| Lifecycle simulation | A deterministic synthetic population runs through the real services: 100 applications at 16.4/s and 2,000 at 9.2/s on one local Node process, with 0 integrity violations and exit 0. It builds sessions directly instead of using HTTP cookies, skips rate limits, uses one SQLite writer, and does not measure concurrency, real documents, or municipal throughput. A 2,000-application run takes minutes and is not part of `verify:release`. |
| Performance | No production measurements. The simulator's 16.4/s (100 applications) and 9.2/s (2,000) are single-process developer measurements, not a load test. PDF parsing is synchronous and CPU-bound; the job loop is sequential. |
| Browser/device review | Automated Chromium sweeps at 1280px and 390px check console errors, failed requests, and horizontal overflow. No manual visual review, other browsers, or assistive-technology review. |

Do not report a test as passed unless you ran it and saw it pass. The E2E suite is not wired into CI and requires a
prior production build.

---

## 8. Operations and delivery

| Area | Limitation |
| --- | --- |
| Deployment | The application is not deployed. Single Node process on loopback; no public URL. GitHub Pages hosts `site/` only: a static showcase plus a browser-local synthetic demonstration, because Pages cannot run Node.js, SQLite, sessions, or jobs. The demonstration stores state in `localStorage` and enforces nothing. |
| Docker Compose | Not present, despite the brief. |
| CI/CD | `.github/workflows/ci.yml` runs typecheck, unit tests, and the static-site check. Playwright is not wired in; there is no automated deployment of the application. `bun run verify:release` runs environment, lint, typecheck, unit, build, browser, drawing-benchmark, local deterministic evaluation (47 cases), and static-site gates locally, and prints hosted deployment, external AI evaluation, independent accessibility and security review, load testing, migrations, and real drawing accuracy as not verified. |
| Worker | Standalone script exists but is not containerised or supervised. |
| Observability | No metrics, tracing, or OpenTelemetry despite the brief. |
| Health checks | `dbHealth()` exists but no endpoint. |
| Runbooks | Local troubleshooting only; no production runbook. |
| Data seeding | Demo-only and deterministic. The lifecycle simulator can run 2,000 synthetic applications, but it does not use real municipal data or represent a realistic workload. |
| Documentation | Research and architecture docs are new; status must be refreshed as the tree changes. Some code comments reference files that do not exist (Postgres migration, fixtures, `docs/security/SECURITY.md`). |

---

## 9. Claims that must not be made

- "AI approves permits" or "automated permitting decisions."
- "SOC 2 / FedRAMP / WCAG compliant."
- "Integrates with Accela/OpenGov/ArcGIS" without "adapter only, untested."
- "Reduces review time by X%" based on this repository.
- "Production-ready," "enterprise-grade," or "secure."
- "Used by" any city, or any customer logo/testimonial.
- "Reads scanned drawings" or "understands architectural geometry."
- "Measures dimensions from drawing geometry" or "verifies printed dimensions."
- "Guarantees code compliance" or "determines whether a building is safe."

The correct framing is: **a working demonstration of an evidence-first review architecture, not a certified or validated
permitting product.**
