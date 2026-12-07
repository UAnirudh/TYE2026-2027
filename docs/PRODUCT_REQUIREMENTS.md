# Product requirements

**Status: product specification, not a description of what is built.** For implementation truth, see
[`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md). Requirements marked **P0** are necessary for a credible
permitting demonstration; **P1** for a pilot; **P2** for later expansion.

---

## 1. Product definition

CivicLayer is an AI-native municipal operating system that begins with building permits. It reduces administrative
work by combining:

- a **review layer** that extracts facts from submitted documents, retrieves the applicable adopted requirements, runs
  deterministic checks, and drafts evidence-linked findings;
- a **workflow layer** that routes work, records human dispositions, manages corrections and resubmissions, and keeps an
  auditable history;
- an **applicant layer** that explains requirements in plain language and makes corrections understandable;
- an **administration layer** for configuring departments, permit types, forms, regulations, rules, workflows, and AI
  policy per municipality.

It is explicitly **not** an autonomous permitting authority. Authorised humans make every legal decision.

### Product principles

1. Evidence before assertion. A finding must show the rule, the document, and the region.
2. Human authority. AI can recommend; only people approve, deny, issue, or close.
3. Tenant isolation. A municipality's records are invisible to every other municipality.
4. Honest capability. Unimplemented features are labelled, not faked.
5. Integration over replacement. Work with the system of record where possible.
6. Accessibility as a requirement, not a polish pass.

---

## 2. Users and jobs to be done

| Persona | Role | Primary jobs | Success looks like |
| --- | --- | --- | --- |
| Applicant (owner/contractor/architect) | `applicant` | Understand requirements, apply, upload plans, respond to corrections, request inspections | Knows what is missing and what to do next without calling the city |
| Permit technician | `permit_technician` | Intake, completeness, routing, applicant communication | Complete packages move quickly; incomplete ones get precise guidance |
| Plan reviewer | `plan_reviewer` | Review plans, evaluate findings, draft corrections, verify resubmissions | Spends time on judgement, not re-typing requirements |
| Department manager | `department_manager` | Manage queue, assign work, resolve escalations | Sees workload, overdue items, and bottlenecks |
| Building official / administrator | `municipality_admin` | Final authority, configuration, policy, audit | Decisions are defensible; configuration matches local rules |
| Inspector | `inspector` | Schedule, inspect, record results | Field work is fast and results reach the applicant |
| Auditor / oversight | `auditor` | Read records and audit history | Can verify what happened and who did it |
| Platform operator | `platform_operator` | Operate the platform for tenants | Can support without standing access to tenant documents |

---

## 3. Surfaces and routes

### 3.1 Marketing site

Routes: `/`, `/product`, `/solutions/permitting`, `/solutions/inspections`, `/solutions/licensing`, `/security`,
`/about`, `/demo`, `/contact`, `/login`.

Requirements:

- P0: original visual identity; no fabricated logos, testimonials, customers, certifications, or statistics.
- P0: hero "Move projects forward. Not paperwork." and the specified supporting copy.
- P0: a realistic representation of the staff dashboard built from application components, clearly labelled illustrative.
- P0: explain the problem, how it works, applicant experience, human oversight, integration approach, security and
  accessibility posture, and a demo call to action.
- P0: clearly label future modules not implemented.
- P1: demo request and contact forms that store a lead locally and state clearly that no email was sent.

### 3.2 Staff workspace

Routes: `/staff/dashboard`, `/staff/my-work`, `/staff/permits`, `/staff/permits/new`,
`/staff/permits/[permitId]`, `/staff/permits/[permitId]/review`, `/staff/review`, `/staff/inspections`,
`/staff/applicants`, `/staff/inbox`, `/staff/knowledge`, `/staff/workflows`, `/staff/workflows/[id]`,
`/staff/analytics`, `/staff/agents`, `/staff/evaluations`, `/staff/departments`, `/staff/permit-types`,
`/staff/forms`, `/staff/regulations`, `/staff/integrations`, `/staff/audit`, `/staff/settings`.

Shell requirements (P0):

- collapsible sidebar (248px / 64px), 60px header, municipality switcher, environment indicator;
- navigation grouped Workspace / Intelligence / Administration, filtered by permission;
- global search button with ⌘K/Ctrl+K command palette (pages, permits, regulations);
- notifications, user menu, assistant drawer (400px);
- mobile navigation that does not overflow.

### 3.3 Applicant portal

Routes: `/portal`, `/portal/dashboard`, `/portal/apply`, `/portal/applications`, `/portal/applications/[id]`,
`/portal/applications/[id]/documents`, `/portal/applications/[id]/corrections`, `/portal/inspections`,
`/portal/messages`, `/portal/profile`.

Requirements:

- P0: mobile-first, plain language, 44px minimum touch targets.
- P0: autosaving multi-step application: location → project type → description → applicant → documents → AI precheck →
  review/declaration → confirmation.
- P0: only permit types enabled for the selected municipality.
- P0: required vs optional document checklist; upload progress; file validation.
- P0: precheck shows missing information, potential issues, evidence, and **checks not performed**; it must not block
  submission merely because an AI finding is unresolved.
- P0: correction detail with cited rule, drawing reference, response field, revised upload.
- P1: messages, inspection requests, profile.

### 3.4 Administration and platform

- P0: regulation knowledge base with draft/approved status, versions, effective dates, source attribution.
- P0: departments, permit types, forms, and settings (read and, where safe, edit).
- P0: audit log with chain verification.
- P1: workflow builder with validation, publish, test execution, and logs.
- P1: AI agent registry with schemas, permissions, timeouts, retries, and evaluation links.
- P1: evaluation center with dev/holdout datasets and metrics.
- P1: integration catalogue with health, last sync, and an explicit "not configured" state.
- P1: platform console for tenant metadata and operations; **no standing document access**, only audited time-limited
  support grants (not implemented).

---

## 4. Functional requirements

### 4.1 Authentication and tenancy (P0)

- Email/password sign-in with scrypt hashing; opaque session tokens stored hashed; HTTP-only SameSite cookies.
- Applicant self-service signup with email verification; password reset with single-use, expiring tokens.
- Multi-tenant membership with one active organisation per session; tenant derived from membership, never from input.
- Eight roles with an explicit permission matrix; deny by default.
- Cross-tenant access must fail with 404 (not 403) where revealing existence is a risk.
- Invitations, OIDC, SAML, and MFA are P1/P2 and **not implemented**.

### 4.2 Permit lifecycle (P0)

- Configurable state machine with the states listed in section 5.
- Each transition declares allowed source states, authorised roles, preconditions, required reason, notifications, and
  audit event.
- Server-side preconditions include: required documents present before acceptance; at least one human-confirmed finding
  before a correction notice; response or new version before resubmission; all findings dispositioned and all
  corrections resolved before approval; a passed inspection before completion.
- AI has no path to a legal transition.

### 4.3 Documents (P0)

- Private storage with tenant-scoped keys, checksums, immutable versions.
- Accepted types: PDF, PNG, JPEG, validated by extension, MIME, and file signature. (No malware scanning; P1.)
- Asynchronous extraction: page text, page size/rotation, bounding boxes, text-layer detection.
- Classification into the documented categories; field extraction with original/normalized value, unit, page,
  excerpt, bounding box, method, verification status.
- No OCR in this build: scanned pages are flagged and the pipeline abstains.
- Version history; a new version never overwrites the old one.
- Signed, short-lived download URLs (route required; P0).

### 4.4 Review and findings (P0)

- Applicable regulations selected by jurisdiction, permit type, scope, zoning, effective date, and adopted edition.
- Deterministic rules evaluated only when inputs are reliable; otherwise the check is reported as skipped.
- Findings include all fields in the finding schema (section 6).
- Citation gate: no approved, effective section → no finding.
- Evidence validation: excerpt/page/bbox must exist in the cited version; explanations may not introduce numbers not
  present in the evidence.
- Findings are recommendations; reviewer disposition is required.
- Re-running review supersedes pending findings; confirmed findings are never removed automatically.
- Review runs are idempotent by input hash.

### 4.5 Corrections (P0)

- Reviewer selects confirmed findings, edits descriptions, adds manual items, groups by department, links to document
  regions, previews, and sends.
- Applicant reads each item, sees the cited rule and drawing, writes a response, uploads revisions, and submits.
- Revision history preserved; checks re-run after resubmission.
- Item resolution is explicit and audited.

### 4.6 Inspections (P1)

- Types, requests, scheduling, calendar, mobile checklist, notes, photos, result recording, reinspection.
- Results: passed, failed, partially completed, additional information required, cancelled.
- Only an authorised inspector may finalise a result.

### 4.7 Knowledge and assistant (P0/P1)

- Versioned sources with draft → approved workflow, effective dates, supersession, jurisdiction metadata.
- Hybrid retrieval: metadata filter → keyword (FTS) → vector-ish ranking; no answer without support.
- Assistant cites approved sources; says "I cannot determine that" when support is insufficient; detects prompt
  injection in document text; cannot execute actions without confirmation.
- Only data the signed-in user may view is retrieved.

### 4.8 Workflow builder (P1)

- Visual editor (React Flow) with palette, canvas, configuration panel, minimap, undo/redo, draft save, versions,
  validation, publish, test run, logs.
- Node types as specified in the brief (14).
- Validation: one start, reachability, required config, cycles only through pausing nodes.
- Human approval nodes always pause and require a permission.
- Execution is real and logged, not decorative.

### 4.9 Analytics (P1)

- Computed from records: submissions, completions, median and p90 processing time, stage durations, first-pass
  completeness, correction rounds, workload, overdue, AI confirmation/dismissal, cost.
- Filters by date, department, type, status, reviewer.
- Forecast only as a transparent baseline (moving average) with intervals and limitations; never a promised date.
- No use of protected characteristics or proxies.

### 4.10 Administration (P1)

- Departments, permit types, forms, regulations, integrations, permissions, AI policy, retention settings.
- Changes audited. Destructive actions confirmed and permission-gated.
- Feature flags hide unavailable modules rather than showing dead links.

---

## 5. Lifecycle states

```text
DRAFT → SUBMITTED → INTAKE_REVIEW → ACCEPTED → DEPARTMENT_REVIEW → CORRECTIONS_REQUIRED
      → RESUBMITTED → FINAL_REVIEW → APPROVED → ISSUED → INSPECTION_PENDING
      → INSPECTIONS_IN_PROGRESS → COMPLETED
```

Exceptional/terminal: `INCOMPLETE`, `WITHDRAWN`, `EXPIRED`, `DENIED`, `ON_HOLD`, `APPEALED`.
`INCOMPLETE` is a return-to-applicant state inside intake. AI may not enter any legal-decision state.

---

## 6. Finding schema (required fields)

Finding ID, tenant, permit, review run, document version, category, title, explanation, severity, regulation ID,
section number, source URL, regulation version, evidence excerpt, page, coordinates when available, extracted values,
expected values, verification status, model identifier, rule identifier, created timestamp, reviewer ID, reviewer
disposition, reviewer reasoning.

Outcomes: `satisfied`, `potential_noncompliance`, `missing_information`, `not_applicable`, `unable_to_determine`.
Dispositions: `pending`, `confirmed`, `modified`, `dismissed`, `needs_more_information`.

Do not display uncalibrated confidence as a probability. Use verification and evidence-quality labels.

---

## 7. Non-functional requirements

### Security (P0)

- OWASP Top 10 design review; parameterised SQL; output encoding; CSRF/origin protection; rate limits.
- No secrets in the client or logs; credentials encrypted at rest; private documents never public.
- Audit trail append-only and verifiable; tenant checks on every record.
- Production deployment must use a managed secret/KMS, TLS, backups, monitoring, and an incident process.
- No certification is claimed.

### Accessibility (P0)

- WCAG 2.2 AA intent; keyboard complete; visible focus; semantic landmarks; labelled errors; text alternatives;
  reduced motion; no colour-only status.
- Manual screen-reader and keyboard review required before a pilot.
- Public portal meets applicable ADA Title II requirements (WCAG 2.1 AA); verify current compliance dates with counsel.

### Performance (targets, not measured claims)

- Staff navigation feels immediate on a local deployment.
- Permit table paginated, server-side filtered and sorted; no full-table client load.
- Document processing asynchronous with visible status and retries; no duplicate findings on retry.
- LLM requests never block a page render; timeouts and cancellation.
- Tenant-scoped indexes for list and detail queries.

### Reliability (P0)

- Durable jobs survive a restart; retries are bounded; failures are visible.
- Review idempotency by input hash.
- Database writes are transactional where multiple rows change.
- A failed document extraction marks the version failed and tells the reviewer; it does not silently produce findings.

### Privacy and responsible AI (P0)

- Local inference default; external processing requires tenant authorisation and a DPA.
- No training on tenant data.
- Minimise personal data; do not log document bodies.
- Findings, model identity, and reviewer dispositions retained for audit.

---

## 8. Acceptance scenario (end to end)

The product is not complete until this works in a browser:

1. Applicant creates an account.
2. Starts a residential permit application.
3. Enters project information.
4. Uploads a synthetic PDF plan set.
5. Document stored securely.
6. Background job extracts text and page metadata.
7. Deterministic rules evaluate completeness.
8. Configured AI provider analyses applicable content.
9. Findings contain verifiable evidence and regulation references.
10. Applicant reviews precheck results.
11. Submits.
12. Permit appears in the staff queue.
13. Reviewer opens it.
14. Clicks a finding and sees evidence.
15. Confirms or dismisses it.
16. Generates a correction notice.
17. Applicant receives it in the portal.
18. Uploads a revised document and responds.
19. System creates a new version.
20. Checks run again.
21. Reviewer resolves the correction.
22. Authorised official approves.
23. Permit is issued in the demo environment.
24. Applicant requests an inspection.
25. Inspector records a result.
26. Audit events are recorded.
27. Dashboard metrics change from the workflow.
28. An unauthorised user cannot access another tenant's records.

**Current status:** steps 1–9 are substantially supported by the backend; steps 10–28 require UI/routes that are not all
present. This scenario has **not** been executed end to end. See `IMPLEMENTATION_STATUS.md`.

---

## 9. Out of scope for this build

- Payments, fee calculation, invoicing, and financial reconciliation.
- E-signatures and certified electronic records.
- Public records request management, redaction, and release.
- 311, business licensing, code enforcement (extension points only, no modules).
- SMS, production email delivery, calendar sync.
- CAD/BIM parsing, OCR, structural/fire engineering analysis.
- SSO, SCIM, MFA, data residency options.
- Native mobile apps.
- Public deployment.

---

## 10. Release criteria for an authorised pilot

1. The acceptance scenario passes in a browser against seeded data, with a Playwright trace.
2. Cross-tenant and role-based tests pass, including applicant record isolation and platform-operator restrictions.
3. No open P0 security findings from an independent review.
4. Accessibility: keyboard and screen-reader review completed; issues triaged; an ACR path agreed.
5. Evaluation on a representative, authorised dataset with reviewer-adjudicated ground truth; false-negative rate by
   category documented.
6. Data-processing agreement, retention configuration, export, and incident process agreed.
7. Clear scope: which checks the system performs, which it does not, and who decides.
8. A human-in-the-loop operating procedure and escalation path signed off by the city.
