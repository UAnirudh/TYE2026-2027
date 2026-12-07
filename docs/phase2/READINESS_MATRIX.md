# Readiness matrix

**Captured: 2026-12-07.** Conservative by design. "Pilot-ready" means a city could use it with named conditions and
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
| Email/password auth + roles | **Yes** | **Conditional** | No | Signup/reset pages, MFA, cross-tenant tests, session management needed |
| Tenant isolation | **Code only** | **No** | No | No automated cross-tenant proof; single seeded tenant |
| Staff shell / dashboard | **Yes** | **Conditional** | No | Browser/a11y verification; previous-period comparisons incomplete |
| Permit list/detail | **In progress** | No | No | Not present at capture |
| Review workbench | **In progress** | No | No | No PDF viewer, evidence navigation, or coverage panel |
| Applicant portal | **In progress** | No | No | Core lifecycle missing at capture |
| Document upload/versioning | **Backend only** | No | No | No upload/download route or viewer; no AV/OCR |
| Evidence-linked findings | **Yes (synthetic)** | **Conditional** | No | Citation/evidence gates; no representative accuracy data |
| Reviewer dispositions | **Backend** | No | No | No dispositions in seed; UI in progress |
| Corrections/resubmission | **Partial** | No | No | 0 notices; composer/response UI incomplete |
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
| Phase 1 lifecycle passes in a browser | No | Core surfaces in progress |
| Playwright acceptance suite green | No | 0 tests |
| Unit/integration/tenant-isolation suites green | No | Vitest install broken |
| Seed shows corrections and dispositions | No | 0 notices, all findings pending |
| Document upload/download with auth | No | Route absent at capture |
| PDF viewer with evidence highlight | No | Not implemented |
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

- **Demonstration-ready:** yes, for a guided, synthetic walkthrough of the evidence-first architecture — once the permit
  and portal screens land.
- **Pilot-ready:** **no.** The gap is testing, security, accessibility, retention, and the core lifecycle, not feature
  count.
- **Production-validated:** **no.** Nothing has been independently assessed.

The fastest credible path is not more modules. It is: finish the lifecycle, prove it with tests, fix the safety and
accessibility gaps, run a shadow evaluation on authorized data, and publish the results — including what the system
missed.
