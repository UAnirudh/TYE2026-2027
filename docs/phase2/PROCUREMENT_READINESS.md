# Government procurement readiness

**Status: internal preparation, not a bid, quote, or legal representation.** CivicLayer has not responded to any RFP,
contacted any municipality, or signed any agreement. Labels are deliberate:

- **Verified** — demonstrated in this repository or by a command/test that was actually run.
- **Planned** — designed or roadmap, not implemented.
- **Needs external review** — cannot be asserted without counsel, an auditor, or a city decision.
- **Not supported** — no implementation; do not imply otherwise.

---

## 1. Readiness checklist

| Requirement | Status | Evidence / gap | Owner |
| --- | --- | --- | --- |
| Company legal entity, W-9, insurance | **Not supported** | No entity or policies in repo | Founder |
| Product overview and demo | **Verified (demo)** | Marketing + local app; core permit/portal in progress | Product |
| Security questionnaire | **Needs external review** | `SECURITY_AUDIT.md` is internal; no pen test/SOC 2 | Security |
| Accessibility documentation (VPAT/ACR) | **Not supported** | No independent audit; intent only | Accessibility |
| WCAG 2.1/2.2 AA conformance | **Not supported** | Must not claim; audit required | Accessibility |
| Data-processing agreement / privacy notice | **Not supported** | Templates not drafted/reviewed | Counsel |
| Subprocessor list and data-flow diagram | **Planned** | Local-only demo; external AI optional | Security/legal |
| AI disclosure (functions, model type, training) | **Verified (product facts)** | Local deterministic default; external opt-in; no training path | Product |
| AI governance policy | **Planned** | Console not built; rules documented | Product/security |
| Records retention and legal hold | **Not supported** | Fields only; no enforcement | Product/legal |
| Data ownership and export | **Planned** | CSV exports; no full tenant export | Product |
| Data deletion and termination | **Planned** | Reset script is destructive and local; no tenant offboarding | Product |
| Incident response | **Planned** | Outline only; no contacts, SLA, or on-call | Security |
| Backup and restore | **Not supported** | No automation or restore test | Operations |
| Uptime/SLA | **Not supported** | No hosted service or measurement | Operations |
| Integration capability | **Needs external review** | Adapters unverified; no sandbox credentials | Engineering |
| Implementation methodology | **Verified (plan)** | Pilot plan and onboarding checklist | Product |
| Training materials | **Planned** | Outline only | Product |
| Support procedures | **Not supported** | No ticketing, hours, or escalation | Operations |
| Performance/capacity evidence | **Not supported** | Not measured | Engineering |
| Penetration test | **Not supported** | Not performed | Security |
| SOC 2 / ISO 27001 | **Not supported** | No audit | Founder |
| FedRAMP / StateRAMP | **Not supported** | Not pursued; often not required for local pilots | Founder |
| References / public customers | **Not supported** | None; do not fabricate | Founder |
| Insurance certificates | **Not supported** | No policy | Founder |
| Licence for source code | **Not supported** | No LICENSE file | Founder |

---

## 2. Q&A library

Answers are written to be reusable in a security questionnaire or RFP response. **Do not send an answer marked "Not
supported" or "Needs external review" as if it were verified.**

### Company and product

**Q: What does CivicLayer do?**
A: It is an evidence-first review and workflow layer for municipal permitting. It extracts text and coordinates from
submitted PDFs, applies configured deterministic rules, retrieves cited regulation sections, presents findings as
recommendations with evidence, and supports reviewer dispositions, corrections, resubmission, inspections, audit, and
analytics. It is intended to work alongside a system of record. *(Verified for the demo; core screens in progress at
capture.)*

**Q: Is this a system of record?**
A: No. It stores review artifacts and can operate in parallel; integration with Accela/OpenGov/other systems is planned.
*(Verified positioning; integrations unverified.)*

**Q: How many customers do you have?**
A: None. This is a pre-pilot build with a fictional demonstration tenant. *(Verified.)*

**Q: Can we see references?**
A: Not yet. We will not provide fabricated references. *(Verified.)*

### AI

**Q: Does the AI approve or deny permits?**
A: No. AI output is advisory. Permit transitions are authorised by human roles in code; there is no AI path to approve,
deny, issue, revoke, or close. *(Verified by design and code; tests pending.)*

**Q: Which model do you use?**
A: The default is a local deterministic provider (extractive, no network). An OpenAI-compatible provider is available
only when configured and explicitly authorised; it has not been tested against a live endpoint in this build.
*(Verified for local; external unverified.)*

**Q: Is our data used for training?**
A: No training or fine-tuning path exists. External processing is off by default. Any use of data for evaluation requires
written authorisation. *(Verified for code; contractual language needs counsel.)*

**Q: How do you prevent hallucinations?**
A: We do not claim to eliminate them. Findings require an approved, effective citation and verified evidence; unsupported
findings are suppressed; explanations with numbers absent from evidence are rejected; the assistant abstains when
retrieval is insufficient. Prompt-injection patterns are detected and ignored. These are mitigations, not a guarantee.
*(Verified design; effectiveness unmeasured.)*

**Q: What accuracy do you achieve?**
A: No production accuracy claim. The repository includes 12 synthetic evaluation cases and a harness; no representative
municipal benchmark has been run. Pilot evaluation is designed to measure precision, recall, false negatives, citation
validity, and reviewer time. *(Verified.)*

**Q: Can it read scanned drawings?**
A: No OCR. Text-based PDFs are supported; scanned pages are flagged and the pipeline abstains. *(Verified.)*

**Q: Can it perform structural, fire, electrical, or accessibility certification?**
A: No. It does not provide engineering or certification services. *(Verified.)*

**Q: Where does inference run?**
A: Locally by default. External providers are opt-in and require configuration plus authorisation; the data-flow and DPA
must be agreed before enabling them. *(Verified.)*

### Security

**Q: Are you SOC 2 / ISO 27001 certified?**
A: No. We do not claim any certification. An independent audit is required before a production commitment. *(Verified.)*

**Q: Do you encrypt data at rest?**
A: Documents are stored as private files on the host filesystem in the demo; encryption depends on the host volume.
Integration credentials have an AES-256-GCM helper. There is no application-level document encryption. *(Verified;
production gap.)*

**Q: Do you support SSO/MFA?**
A: Not yet. Email/password with scrypt and HTTP-only sessions is implemented. MFA and OIDC/SAML are planned. *(Verified.)*

**Q: How is tenant isolation enforced?**
A: Every tenant-owned row carries a municipality identifier; queries scope by it and record access is re-checked after
loading. The tenant is resolved from the membership row, not a browser parameter. Two Playwright tests cover
cross-tenant reads and selected writes against a second fictional tenant, including a shared applicant who owns permits
in both. **Coverage is targeted, not exhaustive, and no independent security assessment has been done.** *(Verified by
code and tests; broader audit still required.)*

**Q: Do you scan uploads for malware?**
A: No. File signatures are validated, but there is no AV or sandbox. *(Verified gap.)*

**Q: What is your incident response SLA?**
A: Not defined. An outline exists. A pilot contract must define notification and support obligations. *(Not supported.)*

**Q: Have you had a penetration test?**
A: No. *(Verified.)*

### Data and records

**Q: Who owns the data?**
A: The municipality does. Contract language must state this explicitly; the repository has no tenant export/offboarding
product yet. *(Planned/needs counsel.)*

**Q: How long is data retained?**
A: Configurable fields exist (default 7 years in the demo seed), but enforcement is not implemented. Retention must be
configured and tested with the city's records officer. *(Verified gap.)*

**Q: Can you support a legal hold?**
A: A flag exists; deletion is not automatically blocked by it. *(Not supported.)*

**Q: Can you export everything on termination?**
A: CSV exports exist for permits and analytics; a complete tenant package is planned. *(Planned.)*

**Q: Are AI prompts and outputs public records?**
A: This is jurisdiction-specific and requires counsel. The system logs AI executions and findings; retention and
disclosure policy must be agreed before use with real records. *(Needs external review.)*

### Integration

**Q: Do you integrate with Accela/OpenGov/ArcGIS/Socrata/SMTP/S3?**
A: Adapter interfaces exist. Accela/OpenGov/SMTP are unconfigured stubs; S3/ArcGIS/Socrata are implemented but untested
without credentials. No live integration is claimed. *(Verified.)*

**Q: Do you have an API?**
A: A versioned internal API exists for core resources, but there is no public developer platform, API keys, webhooks, or
OpenAPI document yet. *(Partial/planned.)*

**Q: Can you import our historical data?**
A: CSV import/export foundations exist; full migration tooling and validation are planned. *(Partial.)*

### Implementation and support

**Q: How long does implementation take?**
A: A focused pilot is proposed at 12 weeks, with configuration and training. This is a plan, not a measured
implementation. *(Planned.)*

**Q: Can you meet our go-live date?**
A: Only after the readiness gates are closed. Do not commit to a date before the lifecycle, tests, security, and
accessibility evidence exist. *(Needs internal decision.)*

**Q: What support do you provide?**
A: Not defined. A pilot agreement must specify hours, channel, severity levels, and response targets. *(Not supported.)*

**Q: What is your uptime?**
A: No hosted service or measurement exists. *(Not supported.)*

### Commercial

**Q: What does it cost?**
A: Pricing is a hypothesis: $6k–$15k Starter, $25k–$60k Professional, $100k+ Enterprise annually, with a $15k–$40k pilot.
These are not quotes and are not validated. *(Planned.)*

**Q: Do you charge applicants?**
A: Not in the current model. Per-application fees are a market practice but can conflict with fee schedules and
politics; any change would require city approval. *(Verified current state.)*

**Q: Can you sign our contract/DPA?**
A: Not without counsel review. No legal templates are included. *(Not supported.)*

**Q: Do you carry insurance?**
A: No policy is documented. *(Not supported.)*

---

## 3. Common RFP requirements and how to respond

| Requirement | Honest response |
| --- | --- |
| "Provide three government references" | None; offer a synthetic pilot and a design-partner program |
| "SOC 2 Type II" | Not certified; describe controls and remediation plan; do not imply equivalence |
| "WCAG 2.1 AA / VPAT" | No audit; state intent, known gaps, and audit timeline |
| "FedRAMP" | Not authorized; note that local pilots often do not require it, but do not argue legal necessity |
| "AI accuracy of X%" | No production metric; propose a shadow evaluation with pre-registered metrics |
| "Data must not leave the U.S./city" | Local inference is available; hosting location must be chosen and verified |
| "Unlimited API integrations" | Adapters are limited and unverified; propose CSV now, API later |
| "99.9% uptime SLA" | No hosted service; do not sign an SLA before operational evidence |
| "Implementation in 30 days" | Possible only for a narrow synthetic pilot; not for production migration |
| "Indemnification/insurance" | Needs counsel and a policy; do not improvise |

---

## 4. Procurement red flags to avoid

- Claiming a capability because a dependency is installed (PDF.js, MapLibre, Playwright are not features).
- Sending the demo URL as a production reference.
- Describing synthetic accuracy as a benchmark.
- Using competitor weaknesses as proof of CivicLayer strength.
- Accepting contract terms that require certifications the company does not hold.
- Promising data migration without a mapping and validation plan.
- Using "human-in-the-loop" as a slogan without showing the enforced transition path.

---

## 5. Documents to prepare next

1. Company overview and incorporation documents.
2. Security narrative mapped to a standard questionnaire (CAIQ/SIG-lite).
3. DPA, privacy notice, subprocessor list, data-flow diagram.
4. Accessibility statement and an independent audit plan.
5. Pilot agreement, order form, and evaluation appendix.
6. Support policy and escalation matrix.
7. Insurance certificates and reseller/contract-vehicle strategy.
8. Open-source licence and third-party notices.
