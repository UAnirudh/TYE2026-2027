# CivicLayer Phase 2 final report

**Captured: 2026-12-07 after the implementation pass.** This report describes the working tree and the checks recorded in
`TEST_RESULTS.md`. It is deliberately conservative: demonstration behaviour is not presented as production validation.
Audits and detailed findings live in this directory; this is the delivery summary.

---

## 1. Executive product summary

CivicLayer is an evidence-first municipal operations platform. Its core proposition is not “AI approves permits”; it is
that every recommendation is traceable to an adopted requirement and a specific page of a submitted document, while every
official decision remains with an authorised public servant.

Phase 2 closed the previously missing product loop:

- applicants can start, document, pre-check, submit, correct, message, and track an application;
- reviewers can work a three-panel evidence viewer, record dispositions with reasons, send corrections, compare
  revisions, and move permits only through guarded human transitions;
- 311 requests provide a second real municipal service on the same case, document, audit, and notification foundation;
- a platform console gives aggregate tenant and AI-cost visibility without granting tenant-record access.

The platform is **demonstration-ready**, including a two-tenant isolation suite and browser-driven draft-to-issuance and
correction-to-issuance lifecycles. It is **not pilot-ready**, because accuracy has not been measured on authorised data,
there is no independent security or accessibility assessment, the browser flows cover four selected failure paths but not every failure mode, and several
advertised capabilities (business licensing, public records, forecasting, developer API) remain unimplemented.

---

## 2. Competitive market analysis (summary)

The full matrix and sources are in `COMPETITIVE_MATRIX.md` and `MARKET_UPDATE.md`. Verified patterns from public
materials:

- Incumbents (Accela, Tyler, OpenGov, Granicus) win on breadth, procurement presence, and integrations, not on
  evidence-level AI transparency.
- New entrants (GovWell, PermitFlow, CivCheck, Archistar, Cloudpermit and others) differentiate on plan-review speed,
  pre-submittal checks, or zoning analysis. Public proof of measured accuracy remains scarce.
- Buyers increasingly require accessibility documentation, security questionnaires, data-processing terms, records
  retention, integration plans, and pilot exit criteria.
- No vendor should be assumed to have solved cross-jurisdiction regulatory reasoning; local amendments and code editions
  are the hard part.

CivicLayer’s defensible direction is the combination of **versioned regulatory structure, evidence-gated review,
human-authority controls, reusable configuration, and measured evaluation** — not a proprietary prompt.

---

## 3. Updated architecture

```
Browser (staff / applicant / public 311 / platform)
        │  same-origin session cookie, CSRF-origin checks, RBAC
Next.js App Router (55 pages, 35 API route files)
        │
        ├── @civiclayer/contracts      status machine, roles/permissions, schemas, vocabularies
        ├── @civiclayer/database       node:sqlite schema (70 tables), seed, audit chain, jobs, notifications
        ├── @civiclayer/auth           scrypt passwords, opaque sessions, verification/reset tokens
        ├── @civiclayer/rules-engine   deterministic conditions, units, applicability, abstention
        ├── @civiclayer/workflow-engine graph validation, templates, transitions
        ├── @civiclayer/document-intelligence
        │      PDF extraction, text boxes, evidence gates, citations, review pipeline, assistant
        └── @civiclayer/integrations   storage/email/provider adapters (unverified where external)
        │
        ├── SQLite database + filesystem document store
        └── In-process durable job runner (document.process, review.run)
```

No graph database, vector database, Redis, or external AI service is required for the demo. Those choices are documented
as pre-production work, not hidden behind labels.

---

## 4. Implemented features

- **Permitting lifecycle** with 19 statuses, guarded transitions, role restrictions, denial reasons, and human-only
  legal decisions.
- **Applicant portal** with dashboard, application list/detail, multi-step wizard, document upload, advisory pre-check,
  corrections, messages, inspections, profile, signup, and password reset.
- **Staff workspace** with permit list, intake, detail, review workbench, revision comparison, inspections, applicants,
  inbox, knowledge, workflows, analytics, agents, evaluations, departments, permit types, forms, regulations,
  integrations, audit, and settings.
- **Evidence viewer** using PDF.js with page navigation, zoom, rotation, text search, normalized evidence highlighting,
  and dispositions with required reasoning.
- **Coverage matrix** that names checked categories and explicitly lists unsupported engineering checks.
- **Revision comparison** with side-by-side text, inline changes, dimension-related text pairs, sheet/page changes, and a
  visual overlay with changed-text boxes (22 boxes rendered on the verified revision pair).
- **311** public submission/tracking, staff queue/detail, classification and routing assistance, and demonstration data.
- **Platform console** with aggregate organizations, municipalities, users, docs, AI runs/cost, and job health.
- **Honest limitations page** at `/docs/limitations` linked from marketing.

---

## 5. Verified functionality

Recorded in `TEST_RESULTS.md`:

- TypeScript: exit 0.
- Unit tests: 35 passing across lifecycle, rules, workflow validation, evidence/upload safety, and 311 policy.
- HTTP: login, staff and portal pages, permit/review/compare routes, and 31 static internal links return 200; unauthenticated
  API 401; foreign-origin login 403; another applicant’s permit 404 on API and page.
- Browser: workbench PDF renders; compare overlay renders two canvases, a diff summary, and 22 changed-text boxes; no
  console errors.
- HTTP: document reads default to the current version and pin correctly when asked; missing submission declaration 422;
  inspection request on an inspections-in-progress permit 201; wrong-status correction send 409 with no insert;
  correction response marks items and moves the permit to resubmitted.
- Seed: 81 dispositions and 2 correction notices now exist, so reviewer agreement and the correction demo are populated.

---

## 6. Incomplete functionality

Not implemented or not verifiable in this build:

- Business licensing and public records/redaction.
- Regulatory dependency graph beyond code references; visual rule authoring/publishing/rollback.
- Municipality onboarding wizard and configuration packages.
- Full form-builder versioning proof; advanced workflow simulation/parallel/escalation.
- Property intelligence/map; forecasting with backtests; scenario simulator; ROI reporting.
- Developer API keys, webhooks, OpenAPI, sandbox.
- Security center, AI governance console, MFA/SSO, support grants.
- Spanish localization and dark theme.
- Email delivery (console adapter only), OCR, malware scanning, retention enforcement.
- Verified Accela/OpenGov/ArcGIS/Socrata/M365/SharePoint/Google/SMTP integrations.

Each is listed in `IMPLEMENTATION_STATUS.md` and `BLOCKERS.md`; marketing copy must not contradict that list.

---

## 7. Test results

See `TEST_RESULTS.md` for commands and outputs. Summary: **35 unit tests pass**, **7 Playwright tests pass** against a
production build and fresh isolated seed, typecheck passes, and the production build passes. No exhaustive integration
suite, accessibility audit, load test, or penetration test ran. Those are gaps, not silent passes.

---

## 8. AI evaluation results

No measured precision, recall, F1, citation accuracy, or extraction accuracy is claimed. The repository contains:

- 12 synthetic evaluation cases;
- an evaluations page and rules harness;
- reviewer dispositions (62 confirmed, 18 modified, 1 dismissed, 140 pending) that can seed a feedback dataset **only with
  authorization**;
- evidence gates that abstain when citation or page evidence is missing.

These are foundations for measurement, not evidence of real-world review quality.

---

## 9. Security findings

Addressed or present in the design: scrypt password hashing, opaque sessions, SameSite cookies, same-origin mutation
checks, per-route rate limits, tenant and record-level authorization, upload signature validation, private document
streaming with `no-store` and sandbox CSP, hash-chained audit events, and platform operators blocked from tenant records.

Outstanding: no independent penetration test, no MFA/SSO, no CSP/HSTS on HTML, in-memory rate limits, no malware scan, no
retention enforcement, no support-grant mechanism, and SQLite single-writer limits. See `SECURITY_AUDIT.md` and
`BLOCKERS.md` (B-22/B-24).

---

## 10. Accessibility findings

The UI uses semantic landmarks, labelled controls, visible focus styles, keyboard-operable dialogs, and status text that
does not rely on colour alone. It has **not** been audited with axe, a screen reader, or assistive-technology users, and
Spanish is absent. No WCAG conformance claim is made. The limitations page states this.

---

## 11. Performance benchmarks

No benchmark was run. The architecture is a single SQLite writer with an in-process job runner; this is acceptable for a
demo and unproven for concurrent municipal workloads. Capacity, latency, PDF throughput, and memory use must be measured
before any pilot commitment.

---

## 12. Infrastructure cost estimates

For the local demonstration: **$0** in external services (no AI API, email, storage, or hosting calls). A pilot would need
at minimum managed hosting, a managed database, object storage, email, monitoring, backups, and an AI budget; pricing
depends on the chosen providers and cannot be responsibly quoted from this build. No infrastructure was purchased or
deployed.

---

## 13. Commercial readiness assessment

| Dimension | Assessment |
| --- | --- |
| Product story | Coherent and differentiated around evidence and human authority |
| Demonstration | Strong for permitting + 311; missing licensing/records weakens the “municipal operating system” claim |
| Accuracy evidence | Not measured |
| Security assurance | Not assessed independently |
| Accessibility assurance | Not assessed independently |
| Integrations | Interfaces and catalogue, no verified municipal connector |
| Procurement readiness | Documents drafted; no certifications, insurance, or references |
| Commercial operations | Contracts manual; no billing or entitlements |

Overall: **demonstration-ready, not pilot-ready, not production-validated.**

---

## 14. Pilot deployment checklist

- Signed design-partner agreement, data-processing terms, and authorization for any historical records.
- Named executive sponsor, records officer, security contact, and staff champions.
- Second tenant configured with real departments, roles, permit types, and approved local regulations.
- Synthetic end-to-end rehearsal with staff, including correction and inspection cycles.
- Shadow-mode protocol that cannot change official outcomes or influence unauthorized decisions.
- Evaluation design with baseline, sample size, and pre-registered success measures.
- Security questionnaire answers, accessibility statement with known gaps, and incident contacts.
- Backup/restore and rollback drill; monitoring and job alerts; support escalation path.
- Training and quick-reference guides; feedback capture for dispositions.
- Exit criteria and offboarding/data-return plan before go-live.

`PILOT_PACKAGE.md` and `PROCUREMENT_READINESS.md` contain the longer drafts. They are not approved legal agreements.

---

## 15. Remaining technical debt

1. No exhaustive integration, accessibility, load, or security suites; the Playwright suite is local-only.
2. The browser lifecycle is split across two applications: a new draft runs from wizard to issuance, while corrections
   use a seeded candidate. Failure paths are not covered.
3. PDF worker copy is manual; Rollup native dependency is local-only.
4. No migration tool, CI, lint configuration, or backup automation.
5. In-process queue and SQLite writer.
6. No OCR, geometry comparison, or malware scanning.
7. No i18n framework; English strings inline.
8. No security/AI-governance consoles or support grants.
9. Marketing surface references modules that are not built (limitations page discloses this).
10. Seed correction narrative is synthetic and not produced through the UI; items are now marked `response_submitted`
    consistently with the response.

---

## 16. Recommended Phase 3 roadmap

1. **Validation:** two-tenant pilot harness, Playwright lifecycle, measured evaluation on authorized data, accessibility
   and penetration assessments.
2. **Service depth:** business licensing on the shared case model, then public records with genuine redaction/export.
3. **Regulatory depth:** dependency graph, rule authoring/publishing with test cases, code-edition versioning.
4. **Onboarding:** wizard and configuration packages that make a second municipality reproducible without custom code.
5. **Operations:** forecasting with backtests, scenario simulation, ROI with an evaluation design, property explorer.
6. **Platform:** scoped API keys, signed webhooks, OpenAPI, security/AI-governance consoles, support grants.
7. **Commercial:** manual pilot contracts first; only add entitlements/billing after procurement patterns are observed.

The next logical expansion remains **business licensing**, because it reuses the existing document, review, workflow,
messaging, and inspection infrastructure and has a clear municipal buyer. Public records should follow only with a
redaction pipeline that actually removes underlying content and with counsel review.
