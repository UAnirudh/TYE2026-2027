# Source registry

**Retrieval date for all entries: 2026-12-07**, unless stated otherwise. This registry records every material external
claim used in the research documents, what it supports, and its limitations. Repository behaviour is not sourced
externally; it is verified against the code and listed in `docs/IMPLEMENTATION_STATUS.md`.

Legend: **P** = primary/official source, **S** = secondary reporting or analysis, **V** = vendor marketing.

| ID | Source | Type | Used for | Limitations |
| --- | --- | --- | --- | --- |
| S01 | Y Combinator, *Requests for Startups* — "AI for City Hall" — https://www.ycombinator.com/rfs | P | YC's framing of the opportunity; the $16B tax-revenue estimate; 19,000 U.S. cities; expansion to 311, records, licensing, inspections | YC publishes no method for the $16B figure. It is a hypothesis about tax revenue, not measured savings or software market size. The page changes over time. |
| S02 | City of Bellevue, *Innovation Partnership with Govstream.ai* — https://bellevuewa.gov/city-government/departments/ITD/innovation-programs/innovation-partnerships/innovation-partnership-govstreamai | P | Bellevue pilot goals and early results: 3× complete first submission, 96% required documents identified, 152 staff hours saved in one month | City-reported, vendor partnership. No control group or methodology appendix on the page. Results are early. |
| S03 | City of Bellevue / Govstream.ai, *Complete Permit Applications the First Time* case study, 2026-08-04 — https://bellevuewa.gov/sites/default/files/media/pdf_document/2026/dsd-08042026-govstreamai-case-study-early-results.pdf | P (city-published, vendor-authored content) | Back-test of 276 real 2025 building permits: complete-first-submission 22% → 67%; 96% document identification; tree-removal test 265 permits, 40% → 76%, 86% document identification after tuning; 152 hours June–July 2026 | A back-test, not a live applicant cohort. "Complete" and "required documents" definitions are not fully specified. Vendor involvement in the case study. |
| S04 | GeekWire, *Uncommon Thinkers: Saf Rabah…*, 2026-11-24 — https://www.geekwire.com/2026/uncommon-thinkers-saf-rabah-wants-to-make-it-easier-to-build-housing-one-permit-at-a-time | S | Context on Govstream's testing and the 152-hour estimate | Secondary reporting; includes vendor claims not independently audited. |
| S05 | Seattle Innovation & Performance / SDCI, *Can AI Speed Up Construction Permitting in Seattle? Insights from the CivCheck Pilot*, 2026-06-17 — https://innovation-hub.seattle.gov/2026/06/17/ai-construction-permitting-seattle-civcheck-study | P | CivCheck pilot: 87% completeness accuracy, 92% design-compliance accuracy; testing period and recommendation; coverage caveat | Small sample; proof of value, not production. City- and vendor-involved. Accuracy is not the same as end-to-end time saved. |
| S06 | City of Seattle, *CivCheck Proof of Value Evaluation Report*, June 2026 — https://www.seattle.gov/documents/Departments/Performance/Publications/2026CivCheckEvaluationReport.pdf | P | Full evaluation report reference; pilot scope and methodology | PDF; not every page was re-read in this pass. Findings are Seattle-specific. |
| S07 | City of Seattle, *How Do You Get a Permit?* — https://www.seattle.gov/construction-and-inspections/permits/how-do-you-get-a-permit | P | Permit lifecycle: submittal, intake, corrections/resubmittal, issuance, inspections | Seattle-specific; page content can change. Not a universal standard. |
| S08 | City of Seattle, *How to Respond to Review Comments* — https://www.seattle.gov/construction-and-inspections/permits/how-to-respond-to-review-comments | P | Correction cycle: wait for all reviews, status must be "Corrections Required", respond to each item, describe changes, consolidate the plan set | Seattle-specific process guidance, not law. |
| S09 | City of Seattle, *Construction Permit Timeline* — https://www.seattle.gov/construction-and-inspections/permits/construction-permit-timeline | P | Multiple review rounds are normal; timeline separates city and applicant time | Illustrative; not a performance benchmark for other cities. |
| S10 | OpenGov Developer Portal, *Permitting & Licensing API* — https://developer.opengov.com/catalog/plc-api | P (vendor documentation) | Existence and scope of an OpenGov permitting API: records, inspections, fees, approvals, documents | Access requires an account and agreement. No API call was made from this repository. |
| S11 | OpenGov Developer Portal, *Quickstart* — https://developer.opengov.com/docs/quickstart | P (vendor documentation) | Integration/API key model and developer-access requirements | Vendor documentation; not tested. |
| S12 | Accela Developer Portal, *V4 API Reference* — https://developer.accela.com/docs/api_reference | P (vendor documentation) | Existence and resource scope of the Accela V4 REST API | Requires app registration/sandbox; no call was made. |
| S13 | Accela Developer Portal, *Civic Platform and Accela API* — https://developer.accela.com/docs/construct-civicPlatformAndConstructApi.html | P (vendor documentation) | OAuth2/CivicID authentication and gateway model | Vendor documentation; not tested. |
| S14 | ArcGIS Developers — https://developers.arcgis.com/ | P (vendor documentation) | Basis for a geocoding/parcel adapter | No credentials; adapter untested. Licensing/attribution obligations vary. |
| S15 | Socrata Developer Portal — https://dev.socrata.com/ | P (vendor documentation) | Basis for a public open-data adapter | No dataset was queried; terms vary by publisher. |
| S16 | ADA.gov, *Fact Sheet: New Rule on the Accessibility of Web Content and Mobile Apps Provided by State and Local Governments* — https://www.ada.gov/resources/2024-03-08-web-rule | P | Title II web/mobile rule; WCAG 2.1 AA standard; April 2026 extension of compliance dates to 2027/2028 | Summary, not the regulation. Dates may change or be litigated. Applies to public entities, not directly to a vendor. |
| S17 | ADA.gov, *State and Local Governments: First Steps…* — https://www.ada.gov/resources/web-rule-first-steps | P | Compliance dates by population: 50,000+ → 2027-04-26; under 50,000 and special districts → 2028-04-26 | Guidance; confirm current status before relying. |
| S18 | Federal Register, *Extension of Compliance Dates…*, 2026-04-20 — https://www.federalregister.gov/documents/2026/04/20/2026-07663/extension-of-compliance-dates-for-nondiscrimination-on-the-basis-of-disability-accessibility-of-web | P | Legal basis for the extended compliance dates | Regulatory text; not legal advice. |
| S19 | eCFR, 28 CFR 35.200 — https://www.ecfr.gov/current/title-28/chapter-I/part-35/subpart-H/section-35.200 | P | Current regulatory text for web/mobile accessibility | Check the current edition before relying. |
| S20 | Washington State Archives, *Local Government Common Records Retention Schedule (CORE) v5.0*, October 2024 — https://www.sos.wa.gov/sites/default/files/2025-06/local-government-common-records-retention-schedule-CORE.PDF | P | Washington local-government retention framework; legal-hold and public-records constraints | 221-page schedule; the specific permit series must be confirmed by the city's records officer. |
| S21 | MRSC, *Public Records Act Basics* — https://mrsc.org/explore-topics/public-records/pra/public-records-act-basics | S | Plain-language summary of chapter 42.56 RCW and retention obligations | Secondary; not legal advice. |
| S22 | NIST, *AI Risk Management Framework* — https://www.nist.gov/itl/ai-risk-management-framework | P | Govern/Map/Measure/Manage framing for responsible AI | Voluntary framework, not a certification or legal requirement. |
| S23 | OWASP, *Top Ten* — https://owasp.org/www-project-top-ten/ | P | Security design checklist categories | A awareness document, not an audit standard. |
| S24 | W3C, *Web Content Accessibility Guidelines (WCAG) 2.2* — https://www.w3.org/TR/WCAG22/ | P | Internal accessibility target (AA intent) | A specification; conformance requires an evaluation, not a code review. |
| S25 | Govstream.ai — https://www.govstream.ai/ | V | Vendor positioning, Bellevue/Louisville mentions, AI assistants for permitting | Marketing claims; not independently verified. |
| S26 | CivCheck — https://www.civcheck.ai/ | V | Vendor positioning: guided AI permit intake and code-compliance review | Marketing claims; the page itself was not re-read in this pass. The Clariti acquisition is reported in the Archistar comparison (S27), not independently verified here. |
| S27 | Archistar, *AI Plan Review Software Compared* — https://www.archistar.ai/compare | V (comparative) | Landscape comparison of Archistar, CivCheck, Blitz, CodeComply, PermitHub, SmartZoning | Vendor-authored comparison; competitor descriptions may be selective. |
| S28 | GovWell — https://govwell.com/ | V | Positioning as a municipal operating system for smaller governments | Listed in the project brief; page not independently re-read in this pass. Marketing. |
| S29 | Civic IQ, *GovWell vs Accela* — https://civiciq.com/blog/govwell-vs-accela | S | Secondary contract-data ranges: GovWell $6,486–$115,000; Accela ~$19,000–$601,594 | Third-party contract summaries; scope and terms unknown; indicative only. |
| S30 | Accela — https://www.accela.com/ | V | Installed-base and end-to-end platform positioning (900+ agencies claim) | Marketing; customer count not verified. |
| S31 | OpenGov — https://opengov.com/ | V | Platform breadth and customer claims (2,000+ governments) | Marketing; customer count not verified. |
| S32 | OpenGov, *Permitting & Licensing* — https://opengov.com/products/permitting-and-licensing | V | Product scope, including AI review and inspections | Marketing. |
| S33 | PermitFlow — https://www.permitflow.com/ | V | Applicant-side AI permitting positioning and claimed results | Marketing; different buyer segment from a municipal system of record. |
| S34 | Crossbeam, *AI Plan Review Software Buyer's Guide* — https://www.crossbeam-permits.com/ai-plan-review-buyers-guide | S | Landscape context for AI plan-review vendors and public deployments | Secondary; vendor/agency claims compiled without independent testing. |
| S35 | Guideflow, *7 best permit management software for 2026* — https://www.guideflow.com/blog/permit-management-software | S | Corroborates Accela/OpenGov positioning and PermitFlow segment | Secondary listicle; commercial incentives possible. |

---

## Internal verification (not external sources)

The following claims are verified against repository files, not the web:

| Claim | Where verified |
| --- | --- |
| 126 seeded permits; 25 regulations; 16 rules; 12 evaluation cases; 20 applicants; 8 staff + platform operator; 5 departments; 5 permit types | `apps/web/lib/seed/catalog.ts`, `apps/web/lib/seed/regulations.ts`, `packages/rules-engine/src/library.ts`, `STATUS_PLAN` in `apps/web/lib/seed/index.ts` |
| SQLite via `node:sqlite`; no Postgres/pgvector/PostGIS | `packages/database/src/db.ts`, `packages/database/src/schema.ts` |
| In-process durable jobs; no Redis/BullMQ | `apps/web/lib/jobs.ts`, `packages/database/src/repository.ts` |
| No Python FastAPI service | absence of `apps/ai-service`; `package.json` workspaces |
| No OCR | `packages/document-intelligence/src/pdf/extract.ts` |
| No tests/runner configs | absence of `**/*.test.ts`, `vitest.config.*`, `playwright.config.*` |
| PDF.js and MapLibre are unused; React Flow is used only by the workflow canvas; Recharts by the dashboard | import search in `apps/web` |
| SMTP throws "not configured" | `packages/integrations/src/email.ts` |
| S3/ArcGIS adapters are untested | `packages/integrations/src/storage.ts`, `property.ts`; no credentials or tests |
| Accela/OpenGov are unconfigured stubs | `UnconfiguredLegacyAdapter` in `packages/integrations/src/property.ts` |
| Audit hash chain | `appendAuditEvent` / `verifyAuditChain` in `packages/database/src/repository.ts` |

---

## Source-handling rules for future research

1. Record the URL, retrieval date, and whether the source is primary, secondary, or vendor marketing.
2. Quote numbers with their denominator and method when available. If the method is not published, say so.
3. Do not turn a vendor's claim into a CivicLayer claim.
4. Do not use a source for a legal conclusion without local counsel.
5. Prefer the current official page over a search snippet; update the retrieval date when re-checked.
6. If a previously recorded fact changes (for example, the ADA compliance dates), update every document that repeats it.
