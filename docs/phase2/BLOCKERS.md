# Phase 2 blockers

**Updated: 2026-12-07 after the pilot-readiness pass.** A blocker is an external dependency the repository cannot
resolve by coding alone, or a defect that prevents verification. Resolved items are kept for the record.

---

## External blockers

| ID | Blocker | Impact | Workaround now | Needed |
| --- | --- | --- | --- | --- |
| B-01 | No authorized municipal data | Accuracy, false-negative rates, and time savings cannot be measured on representative cases | Synthetic Cedarbrook fixtures, labelled as such | A design partner with written authorization and a data-processing agreement |
| B-02 | No Accela/OpenGov/ArcGIS/Socrata sandbox credentials | Integration adapters are unverified; no live sync claim possible | Local CSV/fixture providers; adapters labelled unverified | Vendor sandbox access, agency authorization, test records |
| B-03 | No external AI provider key or DPA | OpenAI-compatible path and model routing are untested; vision unused | Deterministic local provider | Authorized endpoint, DPA, data-flow review, budget |
| B-04 | No legal review | Retention, public records, redaction, and AI disclosure cannot be certified for a jurisdiction | Documentation flags the gap | Municipal counsel and records officer |
| B-05 | No independent accessibility audit | No VPAT/ACR; WCAG claims cannot be made | Internal intent and manual checks | Third-party audit with assistive-technology testing |
| B-06 | No penetration test or security certification | Procurement shortlisting blocked; no assurance | Threat model and code review only | Independent pen test; SOC 2/ISO program if pursued |
| B-07 | No hosting authorization or environment | No public deployment, staging, backups, or load test at realistic scale | Loopback demo only | Written authorization, hosting decision, budget |
| B-08 | No real municipal pilot or customer | All commercial and outcome claims remain hypotheses | Synthetic demo and pilot plan | Design partner and signed pilot agreement |
| B-09 | No professional translation/legal review for Spanish | Spanish UI/notices cannot be offered as official | English only | Translator plus legal review per notice type |
| B-10 | No licensed real code texts | Regulations are fictional; no coverage claim is possible | Clearly labelled fictional code | Licensed/authorized code sources and local amendments |

---

## Internal blockers and risks remaining

| ID | Blocker | Impact | Next step |
| --- | --- | --- | --- |
| B-13 | Vitest native Rollup package installed outside the lockfile | A clean Windows ARM64 install can fail to start tests | Add the platform optional dependency in install docs/CI; verify clean install |
| B-14 | No ESLint configuration | Lint script is not meaningful | Add flat config aligned with Next/TS |
| B-15 | No CI | Regressions land unnoticed | Install, typecheck, unit, integration, e2e, build |
| B-16 | No migration tool | Production schema changes are unsafe | Versioned migrations before pilot |
| B-17 | PDF.js worker is a static copied asset | A clean clone without the copy has no viewer | Generate/copy the worker in a postinstall step and check it in CI |
| B-18 | No OCR | Scanned plan sets produce no text and no evidence boxes | Mark as insufficient information; add OCR behind an authorized pipeline |
| B-19 | Revision comparison does not measure geometry | Dimensions and erased vector content require human verification | Keep labels explicit; evaluate a vector/CAD comparison later |
| B-20 | Business licensing and public records are not implemented | Two advertised service modules are unavailable | Build them on the shared permit/document/workflow infrastructure before promoting them |
| B-21 | No forecasting, scenario simulator, ROI, property explorer | Milestone 6 is absent | Implement after pilot data and an evaluation design exist |
| B-22 | No developer API keys, webhooks, or OpenAPI | Platform maturity milestone absent | Add scoped API keys, signed webhooks, and OpenAPI before integration partners |
| B-23 | No security center, AI governance console, or support grants | Administrative controls are incomplete | Add settings, AI feature toggles, activity log, and time-limited support grants |
| B-24 | No CSP/HSTS, MFA, malware scan, retention enforcement | Security review will fail | Address high findings in SECURITY_AUDIT before pilot |
| B-25 | No performance measurement | Cannot state capacity or latency | Add a seed-scale benchmark and publish results |
| B-26 | Single-process job loop / SQLite writer | Concurrency and large PDFs can block requests | Measure; move parsing to a worker; plan Postgres/queue only after evidence |
| B-27 | No licence file | Repository cannot be distributed | Choose a licence with counsel/owner |

---

## Resolved in this pass

| ID | Previously | Resolution |
| --- | --- | --- |
| R-01 | Permit list/detail/workbench absent | Permit list, detail, review workbench, compare, and staff intake implemented; workbench and overlay browser-checked; staff intake is browser-driven from submission to issuance |
| R-02 | Applicant portal absent | Portal dashboard, applications, wizard, documents, corrections, messages, inspections, profile, signup/reset pages implemented; wizard submission, upload, pre-check, correction response, and inspection request browser-checked |
| R-03 | 0 dispositions / 0 corrections | Seed selection corrected; 81 dispositions and 2 notices now seeded |
| R-04 | Vitest could not start | Native Rollup package installed locally; 35 tests pass (see B-13 for clean-install risk) |
| R-05 | No PDF viewer or document file route | PDF.js viewer, evidence overlays, authenticated file route, and overlay comparison implemented |
| R-06 | Login links to missing auth pages | Signup, forgot-password, and reset-password implemented |
| R-07 | Broken `/docs/limitations` link | Limitations page created and rechecked |
| R-08 | `.env.example` template marker and false SMTP claim | Template marker removed; SMTP claim corrected; unverified integrations labelled |
| R-09 | Only one seeded municipality | Brightwater second tenant added; two Playwright tests cover cross-tenant API and page access in both directions |
| R-10 | No Playwright configuration or lifecycle spec | Config plus seven production-build E2E tests; draft-to-issuance and correction-to-issuance lifecycles and four failure paths are browser-driven |

---

## Decisions for blockers

- Do not fake a sandbox integration to unblock a demo; label it and keep the adapter interface.
- Do not use synthetic data to claim real accuracy; label the dataset.
- Do not deploy publicly to satisfy a “live link” request; obtain written authorization.
- Do not weaken evidence or human-authority gates to make a demo flow smoother.
- Do not market licensing or public records until those modules exist.
