# Regulatory, accessibility, and responsible-AI requirements

**Retrieval date: 2026-12-07.** This document summarises requirements that may apply to a municipal permitting product.
It is **not legal advice** and does not establish compliance. Local counsel, the city's records officer, procurement
staff, and accessibility specialists must confirm obligations for each jurisdiction. CivicLayer holds **no**
certification (no SOC 2, FedRAMP, StateRAMP, ISO 27001, VPAT, or WCAG conformance audit).

---

## 1. Accessibility

### 1.1 What the law requires (United States)

The Department of Justice's 2024 Title II rule sets a technical standard for state and local government web content and
mobile apps: **WCAG 2.1 Levels A and AA**, including conformance requirements
([ADA.gov fact sheet](https://www.ada.gov/resources/2024-03-08-web-rule), retrieved 2026-12-07). An April 2026 interim
final rule extended the compliance dates:

| Public entity | Compliance date |
| --- | --- |
| Population 50,000 or more | **April 26, 2027** |
| Population under 50,000 | **April 26, 2028** |
| Special district governments | **April 26, 2028** |

Source: [ADA.gov first steps](https://www.ada.gov/resources/web-rule-first-steps) and the
[Federal Register IFR](https://www.federalregister.gov/documents/2026/04/20/2026-07663/extension-of-compliance-dates-for-nondiscrimination-on-the-basis-of-disability-accessibility-of-web),
retrieved 2026-12-07. Dates can change and litigation has been reported; verify before relying on them.

The rule covers content the entity provides directly **or through contractual, licensing, or other arrangements** — a
vendor-hosted portal can be in scope. It also covers documents posted by the entity; a plan set published as an
inaccessible PDF is a risk.

### 1.2 What CivicLayer targets

The product targets **WCAG 2.2 AA intent**, which is a superset of most of WCAG 2.1 AA. This is an engineering target,
not a conformance claim. Implemented measures include:

- semantic HTML landmarks, headings, tables, and a skip link;
- visible `:focus-visible` styles and keyboard-operable Radix dialogs, menus, and tabs;
- labelled form fields, error text, and `aria-describedby` where implemented;
- status conveyed with text and icons, not colour alone (status/severity badges include labels);
- `prefers-reduced-motion` handling;
- responsive layouts with no page-level horizontal overflow (tables scroll within their container);
- assistant and findings text alternatives for drawing evidence;
- plain-language applicant-facing copy intent;
- minimum 36–40px staff controls; 44px target for public portal buttons.

### 1.3 Known gaps

- **No automated accessibility test suite** (no axe/Playwright configuration).
- **No manual screen-reader, keyboard-only, zoom/reflow, or contrast audit** has been recorded.
- The PDF review workbench is inherently visual. It is not implemented yet; when it is, it needs a text-equivalent
  evidence list, keyboard navigation, and accessible annotation controls.
- Drawing evidence, maps, and charts need documented text alternatives; the dashboard charts have accessible summaries
  only in surrounding text, not a full data table.
- Public portal pages are incomplete, so their accessibility cannot be assessed.
- PDF plan sets are often scanned or CAD-exported; text extraction quality affects the accessibility of evidence.

**Do not claim WCAG conformance.** If a city requires an Accessibility Conformance Report (ACR/VPAT), one must be
produced through a real audit.

---

## 2. Responsible AI and government AI policy

### 2.1 Framework

The **NIST AI Risk Management Framework** organises AI risk work into Govern, Map, Measure, and Manage
([NIST AI RMF](https://www.nist.gov/itl/ai-risk-management-framework), retrieved 2026-12-07). It is voluntary guidance,
not a certification. CivicLayer's design maps to it as follows:

| Function | Product response | Status |
| --- | --- | --- |
| Govern | Human authority, role permissions, audit chain, tenant AI policy flag | Partially implemented |
| Map | Documented use case, affected parties, limitations, data flows | Documented, not independently assessed |
| Measure | Evaluation harness, reviewer dispositions, citation validity, abstention | Harness exists for deterministic rules; no production evaluation |
| Manage | Suppression gates, escalation to humans, incident process | Gates implemented; incident process is a document, not an operating capability |

### 2.2 Government-specific expectations

Cities increasingly require, in policy or contract:

- **Human review of consequential decisions.** CivicLayer enforces this for permit transitions: AI has no path to
  approve, deny, issue, or close. Approval requires every actionable finding to be dispositioned and every correction
  item resolved.
- **Transparency and explanation.** Findings show the regulation section, quoted text, evidence page/excerpt, extracted
  values, and verification status. The UI must not present model confidence as a probability.
- **Data minimisation and purpose limitation.** Documents are used for review. There is no training on tenant data.
  External model processing is blocked unless the tenant authorises it.
- **Vendor disclosure.** Model/provider identity is stored on findings and review runs; the local provider is named
  `civiclayer-extractive-v1`.
- **Recordkeeping.** AI runs, agent executions, token usage, and reviewer dispositions are recorded.
- **Appeal and contestability.** The data model supports a human decision history; an appeal workflow is not built.
- **Accessibility and language access.** See section 1; translation is not implemented.

### 2.3 AI limitations that must be disclosed

CivicLayer does **not** perform structural engineering, fire engineering, geotechnical analysis, or reliable
measurement from image scale. It does not OCR scanned drawings. It does not interpret every CAD/PDF construct. Its
default local provider is extractive and cannot reason generatively. Its hashed embeddings are lexical, not neural.
Evaluation results on synthetic fixtures do not establish production accuracy. These limitations must appear wherever
accuracy is discussed.

### 2.4 Prohibited uses

- Autonomous approval, denial, issuance, revocation, or closure.
- Determining that a building is safe or compliant without a qualified human.
- Using protected characteristics, neighbourhood demographics, or proxies for wealth to prioritise or penalise
  applicants.
- Sending tenant documents to an external provider without authorisation and a data-processing agreement.
- Using tenant data to train models without explicit authorisation.
- Presenting a forecast as a guaranteed approval date.

---

## 3. Records retention and public records

### 3.1 General

Permit files are public records in most U.S. jurisdictions. They are subject to:

- retention schedules with minimum periods and archival designations;
- public records/disclosure requests, including deadlines and exemptions;
- legal holds that suspend destruction during litigation or anticipated litigation;
- records of destruction.

Washington examples (if the design partner is in Washington):

- **Local Government Common Records Retention Schedule (CORE) v5.0** (October 2024), Washington State Archives
  ([schedule PDF](https://www.sos.wa.gov/sites/default/files/2025-06/local-government-common-records-retention-schedule-CORE.PDF),
  retrieved 2026-12-07).
- The **Public Records Act**, chapter 42.56 RCW, and the requirement not to destroy records subject to a request
  ([MRSC overview](https://mrsc.org/explore-topics/public-records/pra/public-records-act-basics), retrieved 2026-12-07;
  secondary source).
- Destruction authority and legal-hold constraints: CORE and RCW 40.14. The exact retention series for permit files must
  be confirmed with the city's records officer.

### 3.2 What CivicLayer implements

- Append-only audit events with a SHA-256 hash chain (`prev_hash` → `hash`), verifiable per tenant.
- `tenant_settings.retention_years` (default 7) and `legal_holds` table.
- Soft-delete columns on several records (`deleted_at`).
- Document versions with checksums and immutable storage keys.
- A CSV analytics export; no full tenant data export.

### 3.3 What it does not implement

- **No retention enforcement or purge job.** Setting a number does not delete anything.
- **No legal-hold workflow** that blocks deletion or records who applied the hold.
- **No public-records request intake, search, redaction, or release workflow.**
- **No comprehensive export or portability package.**
- **No disposition certificates or destruction log.**
- Backups are manual; see `docs/OPERATIONS.md`.

Until these exist, a city must treat CivicLayer as a **review workspace**, not its records system of record.

---

## 4. Privacy and data protection

- Collect only what the review requires: applicant identity/contact, property, project, documents, decisions.
- Tenant documents are private by default. Storage keys are tenant-scoped; path traversal is rejected; file URLs are
  intended to be short-lived and HMAC-signed (the route is not wired in this build).
- External AI is gated by both an environment flag and a tenant setting. The default local provider sends nothing.
- Integration credentials are encrypted at rest with AES-256-GCM derived from `AUTH_SECRET`. In production this should be
  a managed KMS key, not an application secret.
- Do not put personal data in logs. The console email adapter deliberately logs only recipient and subject, not body.
- A production deployment needs a data-processing agreement, subprocessor list, breach-notification terms, data
  residency decision, and deletion/export commitments. None are in this repository.

**No privacy certification or legal compliance is claimed.**

---

## 5. Security requirements

The product targets the OWASP Top 10 as a design checklist
([OWASP Top Ten](https://owasp.org/www-project-top-ten/), retrieved 2026-12-07):

| Risk | Current control | Gap |
| --- | --- | --- |
| Broken access control | Session-derived tenant, role permissions, record checks, applicant scoping | No automated cross-tenant test suite |
| Cryptographic failures | scrypt passwords, hashed tokens, AES-GCM credentials, HTTPS assumed at deployment | `AUTH_SECRET` default is insecure; no KMS; no field-level encryption |
| Injection | Parameterised SQL, Zod validation, React escaping | No DAST/SAST in CI |
| Insecure design | Human-authority invariants, explicit state machine | No formal threat model review |
| Security misconfiguration | Security headers, `poweredByHeader: false`, no directory listing | No CSP; no production hardening guide tested |
| Vulnerable components | Pinned dependencies, lockfile | No dependency scanning/update automation |
| Authentication failures | scrypt, rate limits, generic login errors, session expiry | No MFA, SSO/OIDC/SAML, or breached-password check |
| Integrity failures | Audit hash chain, document checksums, immutable versions | No signed releases or SBOM |
| Logging/monitoring failures | Request IDs, audit events, job errors | No SIEM, alerting, or retention for logs |
| SSRF | External adapters are disabled without credentials; URLs are constructed from configuration | ArcGIS/Socrata/S3 paths are untested |

See `docs/SECURITY.md` for the threat model and incident-response outline. Automated checks do not prove security, and
none have been run for this build.

---

## 6. Procurement and vendor due diligence

A municipal buyer will typically ask for:

1. **Security questionnaire** (often based on NIST CSF or a state template), penetration-test summary, incident process.
2. **Accessibility documentation** (ACR/VPAT) and a remediation plan.
3. **Data-processing agreement**, data ownership, subprocessors, retention, deletion, export.
4. **AI disclosure**: models used, whether data trains models, human oversight, evaluation methodology, change control.
5. **Insurance** (cyber, professional liability) and financial stability.
6. **Implementation plan**, training, support SLAs, exit/transition assistance.
7. **References** from comparable jurisdictions.
8. **Compliance with local procurement rules**, sometimes including source-code escrow or open-data requirements.

CivicLayer can currently supply only a candid architecture and limitations document. It cannot supply certifications,
references, insurance, or a completed security questionnaire. Those are prerequisites for an authorised pilot, not
paperwork to be skipped.

---

## 7. Professional practice and liability

- Permitting decisions are legal/administrative acts. They must be made by officials with delegated authority under
  local law.
- Plan review may require licensed architects, engineers, or certified building officials. AI output is not professional
  advice and does not replace a licensed professional's judgement.
- The product must not imply that a permit is approved, that a building is safe, or that a project complies with all
  codes. Findings are limited to configured checks on extracted facts.
- Contracts should allocate responsibility for decisions to the municipality, define the vendor's role as a tool
  provider, and require human review. This document is not a contract.
- Errors and omissions insurance and a legal review of terms are required before a pilot.

---

## 8. Claims checklist

| Claim | Allowed? | Notes |
| --- | --- | --- |
| "CivicLayer is SOC 2 certified" | **No** | No audit exists |
| "WCAG 2.2 AA compliant" | **No** | Target only; no audit |
| "Reduces review time by X%" | **Not yet** | No production measurement; pilot required |
| "Used by [city]" | **No** | No customer or pilot |
| "Integrates with Accela/OpenGov" | **Not yet** | Interfaces/stubs exist; untested |
| "Supports local AI inference" | **Yes, with caveat** | Deterministic local mode; external provider optional |
| "Every finding cites a regulation and evidence" | **With caveat** | Enforced by gates; skipped checks are reported |
| "AI cannot approve permits" | **Yes** | Enforced in the transition layer |
| "Enterprise-grade security" | **No** | Unreviewed prototype |

Honesty here is not modesty; it is a procurement requirement. A false compliance claim can disqualify a vendor.
