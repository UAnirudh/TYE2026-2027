# Municipal permitting workflows

**Reference jurisdiction: Seattle, Washington. Retrieval date: 2026-12-07.** Seattle is a reference for how a large
city describes its process, **not a universal standard**. Requirements, fees, review disciplines, and appeal rights vary
by jurisdiction and by permit type. Nothing here is legal advice. Sources are listed in
[`SOURCE_REGISTRY.md`](SOURCE_REGISTRY.md).

This document describes the real-world process, then maps it to the CivicLayer lifecycle implemented in
`packages/contracts/src/status.ts` and enforced in `apps/web/lib/permits.ts`.

---

## 1. The lifecycle in plain language

```text
Pre-application
  └─ property research, zoning, permit classification, checklist, fee estimate
Submittal
  └─ application + plans + forms + fees → intake
Intake review
  └─ completeness, signatures, documents, fee payment, screening
Departmental review (often parallel)
  └─ building, zoning/planning, fire, public works, utilities, health, arborist…
Corrections
  └─ correction notice → applicant responds item by item + revised plans → resubmittal → re-review
Decision
  └─ approve with conditions / deny / request more information
Issuance
  └─ fees paid, permit issued, approved plans available on site
Inspections
  └─ request → schedule → pass / fail / partial → reinspection
Closure
  └─ final inspection, certificate of occupancy/completion, records retention
Exceptions
  └─ withdrawal, expiry, revision after issuance, appeal, stop-work, legal hold
```

Seattle's published guidance says the applicant submits materials, the city reviews plans, and if changes are needed
the applicant is told corrected documents can be uploaded; the applicant responds to each correction item and
resubmits. Multiple correction rounds are normal and should be planned for
([How do you get a permit?](https://www.seattle.gov/construction-and-inspections/permits/how-do-you-get-a-permit);
[Construction permit timeline](https://www.seattle.gov/construction-and-inspections/permits/construction-permit-timeline),
retrieved 2026-12-07).

---

## 2. Stage-by-stage detail

### 2.1 Pre-application

**What happens.** A resident, contractor, architect, or developer asks whether a project is allowed and what is needed.
Staff answer questions about zoning, setbacks, use, historic status, tree protection, stormwater, fire access, and fees.
Some cities offer pre-application conferences or a dedicated counter.

**Data.** Address, parcel, zoning, lot area, existing/proposed use, scope, valuation, drawings (often preliminary).

**Pain.** Repeated questions; inconsistent answers; staff time spent on inquiries that never become applications. This
is where Bellevue measured its 152 hours of estimated monthly staff savings
([City of Bellevue](https://bellevuewa.gov/city-government/departments/ITD/innovation-programs/innovation-partnerships/innovation-partnership-govstreamai),
retrieved 2026-12-07).

**CivicLayer mapping.** Not a separate lifecycle state. The applicant portal's wizard and the staff assistant are the
intended surfaces; the current build has the assistant backend but the portal wizard is not complete.

### 2.2 Submittal and intake

**What happens.** The applicant files an application with forms, plans, calculations, and fees. Intake staff check that
the package is complete, the right permit type was selected, the property is identified, signatures are present, and
fees are paid or scheduled. Incomplete packages may be rejected or held.

**Data.** Application fields, applicant identity and relationship to the property, contractor licence, parcel,
valuation, plan set, supporting reports, fee receipt.

**Pain.** Incomplete submittals are the dominant source of rework. Bellevue's back-test found only 22% of sampled
residential applications arrived complete before its intake assistant; Seattle's pilot focused on completeness for the
same reason.

**CivicLayer mapping.**

- `DRAFT` → `SUBMITTED` (applicant; requires description and at least one required document)
- `SUBMITTED` → `INTAKE_REVIEW` (staff)
- `INTAKE_REVIEW` → `INCOMPLETE` (staff; reason required)
- `INTAKE_REVIEW` → `ACCEPTED` (staff; **precondition:** every required document category is present)
- Document classification and field extraction run asynchronously; scanned pages without a text layer are marked and
  the pipeline abstains rather than inventing values.

### 2.3 Departmental review

**What happens.** The application is routed to one or more review disciplines. Reviews may run in parallel or in
sequence. Reviewers compare the application and drawings against adopted codes, local amendments, design standards,
and conditions. They write comments, often anchored to sheets or details.

**Data.** Review tasks, reviewer identity, code sections, comments, attachments, due dates, status.

**Pain.** Parallel reviews are hard to coordinate; one department can hold up the whole application; comments are
duplicated or contradictory; status is invisible to the applicant.

**CivicLayer mapping.**

- `ACCEPTED` → `DEPARTMENT_REVIEW`
- Review tasks and assignments (`review_tasks`, `permit_assignments`)
- Findings with severity, citation, evidence page, excerpt, and bounding box where available
- AI findings are recommendations pending disposition; a reviewer must confirm, modify, dismiss, or request more
  information before a finding can appear on a correction notice

### 2.4 Corrections and resubmittal

**What happens.** Reviewers issue a correction letter or consolidated report. The applicant waits until all reviews are
complete (Seattle requires the project status to be "Corrections Required" before responding), then answers each item,
clouds changes, revises the plan set, and resubmits. The city re-reviews; the cycle repeats until the permit is ready.

Seattle's guidance asks applicants to describe each change, cite a code or provide documentation if they decline a
requested change, and consolidate responses across the design team
([Respond to review comments](https://www.seattle.gov/construction-and-inspections/permits/how-to-respond-to-review-comments),
retrieved 2026-12-07).

**Data.** Correction items, cited code, drawing reference, applicant response, revised document versions, reviewer
resolution.

**Pain.** Long hand-offs; responses that do not address the item; lost revision history; reviewers re-discovering the
same issue; applicants unsure what "resolved" means.

**CivicLayer mapping.**

- `DEPARTMENT_REVIEW`/`FINAL_REVIEW` → `CORRECTIONS_REQUIRED` (staff; **precondition:** at least one confirmed or
  modified finding; AI output alone cannot trigger a notice)
- Correction notice + items; only reviewer-confirmed findings are eligible
- Applicant response with revised documents → `RESUBMITTED` (precondition: a response or a new document version exists)
- Re-review runs on the new inputs; pending findings are superseded by the new run, but **confirmed findings are not
  removed automatically**. Resolution is a documented reviewer action.
- The current build implements the data model and review pipeline; the review workbench and portal correction UI are
  not complete in this snapshot.

### 2.5 Decision and issuance

**What happens.** An authorised official approves (with or without conditions), denies, or requests more information.
Fees are paid; the permit and approved plans are issued; the applicant can start work. Denials and conditions may be
appealable.

**Data.** Decision, decision-maker, date, conditions, fee balance, issued documents, appeal window.

**CivicLayer mapping.**

- `FINAL_REVIEW` → `APPROVED` or `DENIED` (roles with `permit.issue` / `permit.deny`)
- `APPROVED` → `ISSUED`
- **Precondition for approval:** every actionable finding has a reviewer disposition and every correction item is
  resolved. This is the concrete enforcement of "AI never approves."
- Fees and payments are **not implemented**; the schema stores a valuation and permit-type fee, but there is no
  fee calculation, invoice, or payment processing.

### 2.6 Inspections

**What happens.** After issuance, the applicant requests inspections at milestones (footing, framing, final, and
discipline-specific). An inspector schedules, visits, and records a result: passed, failed, partially complete, more
information required, or cancelled. Failures trigger corrections and reinspection, sometimes with fees.

**Data.** Inspection type, request, schedule, inspector, checklist, notes, photos, result, reinspection link.

**Pain.** Scheduling friction; no-shows; inconsistent checklists; results not visible to the applicant; reinspection
loops.

**CivicLayer mapping.**

- `ISSUED` → `INSPECTION_PENDING` → `INSPECTIONS_IN_PROGRESS` → `COMPLETED`
- Inspections and results tables exist; inspectors can record results; **precondition for completion:** at least one
  passed inspection
- AI may organise evidence or draft notes but must not determine that a building is safe
- The inspector mobile workspace and calendar are not complete in this snapshot.

### 2.7 Records, appeals, and exceptions

**What happens.** Permit records are public records subject to retention schedules and disclosure requests. Denials and
some approvals can be appealed within fixed windows. Permits expire if work does not start or progress. Revisions after
issuance may require a new permit or a revision application. Legal holds suspend destruction.

**CivicLayer mapping.**

- `WITHDRAWN`, `EXPIRED`, `DENIED`, `ON_HOLD`, `APPEALED` are modelled states, but the UI/workflow for appeals and
  expiry is not implemented.
- `legal_holds` and `tenant_settings.retention_years` exist; **no retention job, purge, or legal-hold enforcement is
  implemented.**
- Audit events are append-only and hash-chained. See `docs/SECURITY.md`.

---

## 3. Actors and responsibilities

| Actor | Responsibility | CivicLayer role |
| --- | --- | --- |
| Applicant / owner / contractor / agent | Prepare and submit, respond to corrections, request inspections | `applicant` |
| Permit technician | Intake, completeness, fees, routing, applicant communication | `permit_technician` |
| Plan reviewer / zoning reviewer | Code and design review, findings, corrections | `plan_reviewer` |
| Department manager | Queue, assignment, escalations, delegated decisions | `department_manager` |
| Building official / administrator | Final authority, policy, configuration | `municipality_admin` |
| Inspector | Field verification and official results | `inspector` |
| Records auditor / oversight | Read-only review of records and audit history | `auditor` |
| Platform operator | Tenant operations, **no standing document access** | `platform_operator` |

The permission matrix lives in `packages/contracts/src/roles.ts`. It is intentionally explicit: a role either has a
permission or it does not. No role can exercise a legal decision through an AI-triggered path.

---

## 4. Systems in a typical city

| System | Typical data | Integration reality |
| --- | --- | --- |
| Permitting system of record (Accela, OpenGov, Clariti, Tyler, custom) | Permit, applicant, status, fees, inspections | APIs exist for major vendors; access requires agreement and sandbox |
| GIS / parcel service (ArcGIS, county assessor) | Parcel, zoning, geometry, address | ArcGIS REST APIs; licensing and attribution obligations |
| Document storage | Plan sets, reports, photos | Often the permitting system or a separate DMS |
| Finance | Fees, receipts | ERP integration; not in scope |
| Email / notifications | Applicant communication | SMTP or a transactional email provider |
| Public records / retention | Records requests, schedules, holds | Legal and records-officer process |
| Identity | Staff SSO | OIDC/SAML is common in government procurement; not implemented here |

CivicLayer's adapters are deliberately thin: a local filesystem store, a console email adapter, CSV utilities, fixture
property data, and **unverified** ArcGIS/Socrata/S3 interfaces. Accela and OpenGov are explicit "not configured" stubs.
Do not describe them as live integrations.

---

## 5. What CivicLayer simplifies (and what that costs)

| Real-world nuance | Current model | Consequence |
| --- | --- | --- |
| Permit types have different review paths and conditions | One configurable state machine plus workflow templates | Real jurisdictions need per-type workflow variants and conditions |
| Fees vary by valuation, type, and discipline | Fee stored on permit type; no calculation | Not usable for financial decisions |
| Reviews can be parallel with per-department due dates | One assigned reviewer + review tasks | Multi-department SLA reporting is approximate |
| Correction notices may be per-reviewer or consolidated | One notice with items, due date | Consolidation policy is configurable in principle, not built |
| Resubmission may require a response to every item | Requires at least one response or new version | Reviewers must manually verify item-by-item |
| Appeals have statutory deadlines and hearing bodies | `APPEALED` state only | Not usable for appeals administration |
| Permits expire and require extensions | `EXPIRED` state only | No expiry job |
| Revisions after issuance | Not modelled as a separate application | Needs a revision workflow |
| Records retention and public disclosure | Config fields + legal-holds table | No enforcement, redaction, or disclosure workflow |
| Accessibility of drawings | Text extraction + page/excerpt evidence | Complex drawings, scans, and CAD exports are not fully interpretable |

These are product decisions to make with design partners, not hidden implementation details. The
[`IMPLEMENTATION_STATUS.md`](../IMPLEMENTATION_STATUS.md) records which are built.

---

## 6. What "done" means for a review cycle

A review cycle is complete when:

1. The application and every document version are stored immutably with a checksum.
2. Extraction has produced page text/coordinates or an explicit "no text layer" result.
3. Applicable deterministic rules have run, or the report states why they could not.
4. Every finding has a citation and evidence, or has been suppressed and recorded as skipped.
5. A human has dispositioned every actionable finding.
6. A correction notice, if any, contains only human-approved items and is visible to the applicant.
7. The applicant's response and new versions are linked to the notice.
8. Re-review runs against the new inputs and does not silently drop confirmed findings.
9. The decision and every transition are in the audit chain with actor, role, timestamp, and reason where required.
10. Dashboard metrics change because the underlying records changed — not because a demo value was incremented.

The repository implements much of 1–5 and 9; 6–8 are partially implemented in the data layer; the end-to-end UI path
and the Playwright acceptance test are **not implemented**. See the status document.
