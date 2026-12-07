# Municipal pilot package

**Status: draft for internal use.** This is not a legal agreement, a security attestation, or an approved government
document. Nothing here authorizes a deployment or the processing of real resident data. Every claim must be re-checked
against the running build before it is sent to a city.

---

## 1. Product overview (for a city reader)

CivicLayer is an evidence-first review and workflow layer for municipal permitting. It is designed to sit alongside an
existing permitting system of record, not to require a replacement.

For each application, CivicLayer can:

- store and version submitted documents with checksums and an audit trail;
- extract text and page geometry from text-based PDFs;
- apply deterministic local rules (setbacks, height, lot coverage, ADU size, document completeness, revision age,
  energy-code edition) with citations to configured requirements;
- retrieve the applicable regulation sections and show the evidence region used for each finding;
- produce findings as **recommendations** for a qualified reviewer, with a verification status and coverage disclosure;
- support reviewer dispositions, correction notices, applicant responses, resubmission, re-review, and authorised
  approval/issuance;
- record who did what, when, and with which evidence;
- expose operational analytics computed from records.

**What it is not:** an autonomous approver, a structural/fire/electrical engineer, an OCR service for scanned plans, a
replacement for inspections, or a certified/secure system. The demonstration tenant, Cedarbrook, and its regulations are
fictional.

**Current readiness:** demonstration-ready in parts; **not yet pilot-ready** until the gating items in
`READINESS_MATRIX.md` and `TEST_RESULTS.md` are closed.

---

## 2. Proposed pilot structure

Duration: **12 weeks**, single department, one or two permit types (recommended: residential alteration and ADU or
single-family), synthetic or authorized historical applications only.

| Phase | Weeks | Activity | Output |
| --- | --- | --- | --- |
| 0. Workflow assessment | 1 | Shadow staff; map intake, review, corrections, issuance, inspection; agree baseline metrics and data sources | Process map; metric definitions; data request |
| 1. Synthetic demonstration | 1–2 | Run 10–20 synthetic cases end to end with staff; configure rules and checklist | Configured tenant; staff feedback |
| 2. Authorized historical evaluation | 3–5 | Replay 30–60 closed applications (with written authorization) in a non-production environment; compare findings with reviewer decisions | Precision/recall, false negatives, citation validity, time study |
| 3. Training | 5 | Role-based training; keyboard and accessibility walkthrough; correction workflow | Trained users; quick reference |
| 4. Shadow mode | 6–9 | CivicLayer runs alongside normal work; **no output reaches applicants or changes a record**; reviewers optionally consult findings and record agreement | Reviewer time, agreement, coverage, issues log |
| 5. Limited human-reviewed deployment | 10–11 | One permit type, internal findings only, all decisions by staff; applicant portal for status/corrections if approved | Cycle-time and correction-round data |
| 6. Outcome measurement | 11–12 | Compare against baseline and matched cases; surveys; incident review | Evaluation report with limitations |
| 7. Final report / decision | 12 | Go/no-go for production; remediation plan | Signed evaluation; next-phase proposal |

**Pilot guardrails**

- No real applicant data until the city's privacy, security, and records staff approve.
- No official decision is made or influenced by CivicLayer in shadow mode; staff work as they do today.
- Any AI output is labelled advisory and is not sent to an applicant without staff review.
- The city may stop the pilot at any time; export and deletion procedures are agreed up front.
- Success is defined before the pilot; it is not redefined after the results.

---

## 3. Evaluation methodology

### 3.1 Questions

1. Does CivicLayer identify the issues a reviewer would identify, with acceptable false negatives?
2. Does it reduce reviewer time per application and the number of correction rounds?
3. Are citations and evidence valid and understandable to staff?
4. Does it introduce new risks (over-reliance, false positives, privacy, accessibility)?
5. What does it cost per review, including staff time?

### 3.2 Metrics

| Metric | Definition | Data source | Caveat |
| --- | --- | --- | --- |
| Finding precision | Confirmed or modified findings ÷ findings reviewed | Reviewer dispositions | A dismissed finding may still be a useful prompt; report both |
| Finding recall | Issues found by CivicLayer ÷ issues found by reviewers on the same cases | Blind review of historical cases | Requires a defined issue taxonomy and adjudication |
| False-negative rate | Missed issues ÷ all reviewer-confirmed issues | Same | The most important safety metric; must be reported |
| Citation validity | Findings whose cited section exists, is effective, and applies ÷ all findings | Automated check + reviewer audit | Does not prove the interpretation is legally correct |
| Extraction accuracy | Correct normalized values ÷ values sampled | Manual verification | Sample size and document type must be reported |
| Abstention rate | Cases/pages where the system declined ÷ eligible cases/pages | Processing logs | High abstention is honest but reduces value |
| Reviewer time | Minutes per application, measured by time study and system events | Time logs + audit | Self-reported time is noisy |
| Correction rounds | Notices sent per application | Case records | Compare matched case types |
| Cycle time | Submission to decision, median and p90 | Case records | Confounded by workload, staffing, and season |
| First-pass completeness | Applications accepted without a completeness correction ÷ submissions | Case records | Definition must be fixed in advance |
| Cost per review | AI + infrastructure + staff review time ÷ reviews | Invoices + time study | Local inference changes the AI cost materially |

### 3.3 Design

- **Baseline:** at least 8 weeks of pre-pilot data, or a matched historical cohort if volume is low.
- **Comparison:** matched case types and complexity; interrupted time series where volume permits. Do not compare a
  simple ADU pilot to a complex commercial baseline.
- **Blinding:** for historical evaluation, reviewers mark issues independently before seeing CivicLayer output.
- **Adjudication:** disagreements are resolved by a senior reviewer with a written rationale.
- **Sample size:** report it everywhere. With 30–60 cases, confidence intervals are wide; do not present a single
  percentage as a precise estimate. Prefer counts ("18 of 42") alongside percentages.
- **Pre-registration:** write the metrics, sample, and success thresholds before the pilot starts.
- **No causal overreach:** a before/after improvement is not proof CivicLayer caused it. State concurrent changes
  (staffing, policy, seasonality) and use a comparison group if possible.

### 3.4 Success thresholds (proposed, to be agreed)

- No critical false negative in the sampled set (critical = life-safety issue that a reviewer would have caught).
- Recall ≥ 80% on the agreed issue taxonomy, with confidence interval reported.
- Citation validity ≥ 98% of emitted findings.
- Reviewer time reduced by ≥ 20% for the pilot case type, measured, not estimated.
- No increase in correction rounds or cycle time.
- No high-severity security or accessibility finding unresolved at the end.

If thresholds are not met, the recommendation is to narrow scope (for example, completeness only), not to lower the
threshold or hide the result.

---

## 4. Shadow-mode safeguards

1. **Read-only:** no writes to the system of record; no status transitions; no applicant notifications.
2. **Separate environment:** synthetic or authorized copies; no production credentials.
3. **No decision influence:** staff complete their normal review first; CivicLayer output is compared afterward.
4. **Visible labelling:** every screen says "Shadow mode — advisory only; not an official determination."
5. **No applicant access:** applicants do not see shadow findings.
6. **Access control:** named pilot users, least privilege, MFA required for the pilot (once implemented).
7. **Logging:** every view of a finding is logged; disagreements are captured.
8. **Stop conditions:** any suspected data leak, cross-tenant access, unsafe finding, or staff concern pauses the pilot
   immediately.
9. **Data return/deletion:** agreed at kickoff, tested before the pilot ends.
10. **No marketing use:** results are not published without the city's written approval.

---

## 5. Data handling

- Tenant data is stored in the city's chosen environment; the demo is local-only.
- Documents are private, versioned, and checksummed. Access is role- and tenant-scoped.
- External AI processing is **off by default**; enabling it requires written authorization, a DPA, and an environment
  flag. Local deterministic processing is available.
- No training on city data without explicit written authorization. Feedback for evaluation is captured only with
  permission.
- Retention and legal hold must be configured and tested before real data; current build has fields but no enforcement.
- Backups and incident response must be agreed; current build has no automated backup.

**Not yet available:** SOC 2, ISO 27001, FedRAMP, StateRAMP, penetration-test report, VPAT/ACR, DPA template reviewed by
counsel, subprocessor list. Do not imply otherwise.

---

## 6. Accessibility statement (draft, unverified)

CivicLayer aims to meet WCAG 2.2 AA for staff and applicant surfaces, with keyboard operation, visible focus, semantic
structure, labelled forms, text alternatives for status, and reduced-motion support. The applicant portal is intended to
be mobile-first with 44 px targets and plain language.

**Known limitations at capture:** no independent audit; no VPAT/ACR; several custom widgets (assistant drawer, command
palette, workflow canvas, planned PDF viewer) are untested with assistive technology; English only; no Spanish
translation; complex tables and drawings may lack complete text alternatives. Do not claim conformance. An independent
audit is required before a pilot that serves the public.

---

## 7. Training guide (outline)

1. **Orientation:** what CivicLayer does, what it does not do, human authority, demo data warning.
2. **Intake:** finding applications, filters, assignment, completeness checklist.
3. **Review:** opening documents, reading a finding, checking the citation and evidence, dispositions, reasoning.
4. **Corrections:** selecting findings, editing wording, grouping by department, sending, tracking responses.
5. **Re-review:** comparing revisions, re-running checks, resolving items, approving/issuing (authorized roles only).
6. **Inspections:** scheduling, recording results, immutability, applicant notification.
7. **Audit and records:** reading the timeline, exporting, retention obligations.
8. **Accessibility:** keyboard shortcuts, zoom, screen-reader tips, reporting a barrier.
9. **Incident reporting:** what to do if data looks wrong or exposed.

Format: 60–90 minute role-based sessions, a sandbox tenant, a quick-reference card, and an office-hours slot. Record
attendance and questions; update the guide from real confusion, not assumptions.

---

## 8. Onboarding and migration checklist

- [ ] Signed pilot agreement, DPA, and security addendum (counsel-reviewed)
- [ ] Named executive sponsor, pilot lead, and IT/security contact
- [ ] Tenant, departments, roles, and users provisioned
- [ ] Permit types, checklists, fees, and SLA targets configured
- [ ] Regulation sources verified and approved; fictional/demo content removed
- [ ] Workflow configured and simulated; human approval gates confirmed
- [ ] Existing-system integration decision (CSV now, API later); data mapping agreed
- [ ] Historical case sample authorized, de-identified if required, and transferred securely
- [ ] Baseline metrics and data sources agreed
- [ ] Accessibility and privacy review completed
- [ ] Training delivered; accounts tested
- [ ] Support channel and escalation path published
- [ ] Backup/restore and export/deletion tested
- [ ] Go/no-go review recorded

---

## 9. Support and responsibilities

| Area | City | CivicLayer |
| --- | --- | --- |
| Policy and legal determinations | Owns | Advises, does not decide |
| Rule content and approval | Approves | Configures, tests, documents |
| User administration | Approves access | Provisions, audits |
| Incident notification | Receives | Detects, contains, notifies per agreement |
| Data retention | Sets policy | Implements once enforcement exists |
| Accessibility | Sets requirements | Fixes product barriers |
| Uptime | Sets expectation | Publishes measured status once hosting exists |

Support hours, response targets, and escalation contacts are **not defined** in this repository and must be agreed in
the pilot contract.

---

## 10. Commercial hypothesis (not an offer)

- Pilot fee: **$15,000–$40,000** for 12 weeks including configuration, training, and evaluation, credited toward an annual
  agreement if the city proceeds.
- Annual pricing hypothesis: Starter **$6k–$15k**, Professional **$25k–$60k**, Enterprise **$100k+**, based on modules,
  permit volume, and support.
- Alternatively, a paid implementation with a no-cost shadow evaluation, to reduce procurement friction.

These are hypotheses. They are not quotes, not validated willingness-to-pay, and not legal terms. Public-sector
procurement may require purchase orders, insurance certificates, and contract vehicles that do not yet exist.

---

## 11. Pilot report template

1. Executive summary and recommendation.
2. Scope, participants, dates, and data used.
3. Method, sample, and limitations.
4. Findings: precision, recall, false negatives, citation validity, extraction accuracy, abstention.
5. Operational impact: reviewer time, correction rounds, cycle time, with comparison design.
6. Staff feedback and usability issues.
7. Security, privacy, and accessibility issues.
8. Incidents and near misses.
9. What CivicLayer should not be used for.
10. Go/no-go decision and remediation plan.
