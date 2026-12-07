# Readiness matrix

**Captured: 2026-12-07; updated after the pilot-readiness pass.** Conservative by design. "Pilot-ready" means a city could use it with named conditions and
human oversight, not that it is safe for unrestricted production. "Production-validated" requires independent evidence
that does not exist for any capability in this repository.

---

## 1. Definitions

| Level | Meaning |
| --- | --- |
| **Demonstration-ready** | Can be shown on fictional data; the flow is coherent enough to explain the product |
| **Pilot-ready (conditional)** | Could be used with a design partner under the listed conditions, with human review and a stop plan |
| **Production-validated** | Independently tested, security-reviewed, accessibility-audited, and measured on representative data |
| **Not ready** | Do not put in front of a customer as working |

No capability is production-validated. Nothing here is a certification.

---

## 2. Capability matrix

| Capability | Demonstration | Pilot | Production | Conditions / evidence |
| --- | --- | --- | --- | --- |
| Marketing site | **Yes** | **Conditional** | No | No lead capture, pricing, privacy notice, or integration pages |
| Email/password auth + roles | **Yes** | **Conditional** | No | Signup/reset pages and cross-tenant tests exist; MFA and session management still needed |
| Tenant isolation | **Yes (synthetic)** | **Conditional** | No | Two-tenant Playwright suite covers permits, files, search, CSV, and both UI roles; broader endpoint audit still needed |
| Staff shell / dashboard | **Yes** | **Conditional** | No | Browser/a11y verification; previous-period comparisons incomplete |
| Permit list/detail | **Yes** | **Conditional** | No | Browser/API checked; list bug fixed during E2E |
| Review workbench | **Yes** | **Conditional** | No | PDF viewer, evidence navigation, and coverage panel browser-checked |
| Applicant portal | **Yes** | **Conditional** | No | Dashboard/detail, wizard submission, document upload, pre-check, correction response, and inspection request browser-checked |
| Document upload/versioning | **Yes** | **Conditional** | No | Authenticated upload/download route and viewer; no AV/OCR |
| Evidence-linked findings | **Yes (synthetic)** | **Conditional** | No | Citation/evidence gates; no representative accuracy data |
| Reviewer dispositions | **Yes** | **Conditional** | No | Seeded dispositions; workbench dialog not exercised in the latest browser pass |
| Corrections/resubmission | **Yes** | **Conditional** | No | Playwright drives notice → response → resubmission → resolution → approval |
| Inspections | **Yes** | **Conditional** | No | Desktop only; author-verified; no mobile/offline/photos |
| Knowledge search | **Yes** | **Conditional** | No | Fictional code; lexical embeddings; no ingestion/approval UI |
| Regulations-as-code | No | No | No | Rules are seeded code, not authorable |
| Workflow builder | **Yes** | **Conditional** | No | Not event-triggered; no parallel/escalation/simulation |
| AI agents | **Demonstration** | No | No | Definitions/config pages; no independent runtime |
| Evaluations | **Partial** | No | No | 12 synthetic cases; no precision/recall dashboard or feedback loop |
| Analytics/forecast | **Yes** | **Conditional** | No | No backtesting, scenario simulator, or ROI; methodology limited |
| 311 | **Landed, unverified** | No | No | Routes/API/schema/47 seeded requests; no browser, auth, duplicate, or accessibility test |
| Licensing / records / code enforcement | No | No | No | Roadmap only |
| Accessibility | **Intent only** | No | No | No axe/keyboard/screen-reader/contrast audit; no VPAT |
| Security | **Code review only** | No | No | No pen test, MFA, malware scan, CSP, retention enforcement |
| Integrations | **Interface only** | No | No | No sandbox; S3/ArcGIS untested; Accela/OpenGov/SMTP stubs |
| Developer platform | No | No | No | No API keys, webhooks, OpenAPI |
| Commercial infrastructure | No | No | No | No contracts, entitlements, metering, billing |
| Performance evidence | No | No | No | Not measured; SQLite single writer; in-process jobs |
| Operations (backup, monitoring) | No | No | No | No automation, health checks, or restore test |

---

## 3. What is actually pilot-ready today

Very little. The only candidates for a **synthetic, non-production pilot** are:

1. **A workflow/requirements discovery engagement** using the demo tenant and staff interviews — no real data.
2. **A read-only historical evaluation** on authorized, de-identified documents, in an isolated environment, with
   reviewers adjudicating findings — provided the document upload and review UI are finished and secured.
3. **An inspection shadow** for scheduling/recording, if the city accepts desktop-only and no integrations.

Even these require:

- a signed agreement and DPA;
- MFA and session management (or a city-approved compensating control);
- cross-tenant tests and a security review;
- accessibility remediation for the screens used;
- a stop plan and data deletion procedure.

A production pilot with real applicants is **not** supported by this build.

---

## 4. Gating checklist for a pilot

| Gate | Status | Notes |
| --- | --- | --- |
| Phase 1 lifecycle passes in a browser | Partial | Draft → upload → pre-check → submission → intake → approval → issuance passes; corrections → issuance and the inspection request also pass, but on a separate seeded application. Four failure paths are covered; other failure modes are not. |
| Playwright acceptance suite green | Yes | 7 tests, locally; not in CI |
| Unit/integration/tenant-isolation suites green | Yes | 35 unit + 7 Playwright; targeted rather than exhaustive |
| Seed shows corrections and dispositions | Yes | 2 notices / 6 items and 81 dispositions in 221 findings |
| Document upload/download with auth | Yes | Authenticated route and version pinning HTTP-checked |
| PDF viewer with evidence highlight | Yes | Workbench and overlay browser-checked |
| MFA for staff | No | Not implemented |
| CSP/HSTS, upload hardening | No | Missing |
| Accessibility audit + fixes | No | Not performed |
| Penetration test | No | Not performed |
| Backup/restore tested | No | Not implemented |
| Retention/legal hold enforced | No | Fields only |
| DPA/privacy notice/subprocessors | No | Not drafted |
| Pilot agreement and support terms | No | Not drafted |
| Named city owner and success metrics | No | Requires a partner |

---

## 5. Overall assessment

- **Demonstration-ready:** yes, for a guided, synthetic walkthrough of the evidence-first architecture, including the
  browser-driven draft-to-issuance and correction-to-issuance paths.
- **Pilot-ready:** **no.** The gap is now representative accuracy, security, accessibility, retention, and CI, not the
  core lifecycle or tenant proof.
  count.
- **Production-validated:** **no.** Nothing has been independently assessed.

The fastest credible path is not more modules. It is: add browser failure paths, put the suite in CI, fix the
safety and accessibility gaps, run a shadow evaluation on authorized data, and publish the results —
including what the system missed.
