# Phase 2 market update

**Research window: 2025–2026. Retrieval date: 2026-12-07.** Claims are labelled: **P** primary/official, **S** secondary,
**V** vendor marketing or vendor-authored case study. Vendor claims are not independently verified. This document
updates — and does not replace — `docs/research/MARKET_RESEARCH.md` and `COMPETITOR_ANALYSIS.md`.

---

## 1. What changed since the Phase 1 research

### 1.1 AI review became bundled, not a standalone category

The largest incumbents now ship AI pre-check, intake review, and plan review inside their permitting suites:

- **OpenGov** lists AI Pre-Check, AI Intake Review, and AI Plan Review as "now available", with OG Assist rolling out in
  September 2026 and Smart Forms generally available (V, OpenGov Summer 2026 product highlights).
- **Accela** published product terms for **ePermitHub AI Pre-Check** with a stated release status of **Pilot**, effective
  2026-10-28, classified as advisory review functionality (P, Accela product terms). Longmont, Colorado described an
  AI-assisted plan review partnership in October 2026 (V, Accela blog).
- **Tyler Technologies** markets pre-application guidance, Automated File Review, a Staff Assistant for initial
  compliance analysis, and Executive Insights across Enterprise Permitting & Licensing (V, Tyler product page).
- **Citizenserve** markets **AMIE** for plan-review comments, routing suggestions, completeness checks, and inspection/
  code-enforcement report drafting (V, Citizenserve, 2026-07-06).
- **Granicus** launched **Government Experience Agent (GXA)** in 2026, explicitly covering 311, permitting and licensing,
  and public records (V, Granicus, 2026-06-01).
- **Clariti** (which acquired CivCheck in October 2025) reports AI Pre-check launches in **Denver** (November 2026),
  **Toronto** (August 2026), and prior work in **Honolulu** (V, Clariti; acquisition date per Florida League of Cities
  buyer's guide, S).

**Implication:** "AI review" alone is no longer a differentiated product. A new entrant must win on evidence quality,
review workflow, configurability, auditability, and integration — or be cheaper than an incumbent's bundled module.

### 1.2 Capital concentrated in the workflow/platform layer

- **GovWell** raised a **$25M Series A** led by Insight Partners, announced 2026-05-13, bringing total funding to $35M. The
  company claims 150+ agencies in 35+ states and "up to 95%" faster permit and licence processing (V). A Minnesota city
  agenda item in October 2026 describes "more than 300 communities ... in 40 states" at or below ~20,000 population (S) —
  a materially different count, illustrating why vendor customer numbers should not be repeated as fact.
- **PermitFlow** announced a **$54M Series B** led by Accel (company blog dated 2026-03-13; a secondary company database
  says December 2025 — treat the date as approximate). Total funding is reported at $90.5M. It claims 100,000+ permitting
  projects per year, 7,000+ jurisdictions, and $20B+ in construction value (V). A secondary profile notes it began offering
  a municipal-facing visibility product in 2026 (S).
- **Clariti/CivCheck** is the clearest example of consolidation: an AI point solution acquired by a system-of-record
  platform, then distributed through it (S, Florida League of Cities, 2026-08-26).

**Implication:** the market is consolidating toward platforms that own the workflow and can bundle AI. A standalone
review layer must either integrate deeply or become a platform feature. CivicLayer's strategy should be
integration-first and evidence-depth-first, not "another AI chatbot".

### 1.3 Public evidence is accumulating — and it is mixed

Strong claims exist, but so do failures and methodological caveats.

| Jurisdiction / vendor | Reported result | Source type | Caveat |
| --- | --- | --- | --- |
| Bellevue, WA / Govstream.ai | 3× complete first submissions; 96% required documents identified; 152 staff hours saved in a month; back-test of 276 permits | P (city-published, vendor-authored case study, 2026-08-04) | Back-test, not a live cohort; definitions not fully specified |
| Seattle, WA / CivCheck | 87% completeness accuracy, 92% design-compliance accuracy; recommended production pilot for intake completeness | P (city evaluation report, June 2026) | 57 applications, 67 checks; reviewers gave feedback on only 86 of 1,262 checks (6.8%); the remaining 93.1% were treated as agreement, which is an inference, not a measured pass rate |
| Austin, TX / Noetic | Tool independently identified ~82% of initial site-plan review comments | P (city memorandum, 2026-05-08) | Offline review of prior comments; not a live approval study |
| Honolulu / CivCheck | 55% faster permit decisions; 70% reduction in review time; 3.4 → 1.4 review cycles | V (Clariti case study) | Vendor-published, no control group shown |
| Toronto / CivCheck | Launch of residential pre-check with citations to requirements | P/V (city launch + vendor, Aug 2026) | Pilot scope; results not yet published |
| Naples, FL / Blitz AI | Council approved $514,096 to license and connect to CityView | S (Florida League of Cities buyer's guide, 2026-08) | Procurement fact, not an outcome evaluation |
| Hernando County, FL / SwiftGov | Cleared ~6,000 single-family backlog; review from ~30 days to hours | V/S (vendor + FLC guide) | Post-hurricane emergency context; vendor-reported |
| San Mateo County, CA | **Suspended** an AI plan-review pilot after delays, false positives, and incomplete coverage of California code; ~$40,000 spent | S (local news, 2026-11-19) | One county; vendor unnamed in the summary; a cautionary counterexample, not proof the category fails |

**Implication:** procurement should ask for false-negative rates and coverage, not a single accuracy number. CivicLayer's
"checks not performed" disclosure is a real differentiator if it is implemented and measured, not just documented.

### 1.4 Demand is rising, but readiness is uneven

- **ICMA 2026 survey** (P, published 2026-11-24): 44% call AI a moderate priority and 13% a high priority (a shift from
  2024, when two-thirds rated it low/non-priority); 41% are in exploration and 15% operational; 39% have an
  organisation-wide AI policy; 46% are exploring/piloting AI chatbots and 45% translation.
- **EY 2026 state and local modernization survey** (P, 2026-11-10; 200 decision-makers): 69% have implemented or are
  implementing generative AI; 96% report a benefit; 89% are concerned about dedicated AI funding, 86% about skills/
  infrastructure/data readiness, and 84% about unmonitored shadow AI.
- **Dedale** (S, 2026-09/10; 205 authorities): ~86% of US authorities run AI on under a fifth of workloads; barriers are
  internal (budget, skills, trust, data residency), not vendor capability; authorities expect AI to arrive through
  incumbent contracts rather than as a separate purchase.
- **CivicPlus** (S/V, 2026-11-18): 64% of surveyed officials say their government has taken none of the listed AI
  governance actions; 63% want clear guidance; privacy/security is the top barrier (56%).
- **GovTech 2027 predictions** (S, 2026-12-01): AI will increasingly arrive inside software governments already use,
  making adoption harder to track and govern; human approval and clear responsibility will matter as systems move from
  drafting to taking actions.

**Implication:** the buyer is interested but constrained. A pilot must reduce staff toil without creating a new
governance problem. Local inference, audit logs, and explicit human control are commercially relevant, not just ethical
niceties.

### 1.5 Procurement has become AI-specific

2026 RFPs are no longer satisfied with "we use AI". Observed requirements include:

- **AI disclosure**: functions where AI is used, model type, proprietary/third-party/open-source, whether models are
  shared across tenants (P, Pasadena RFP language, 2026-06-30).
- **Prohibition on training with city data** unless explicitly authorised; disclosure of prompts/outputs/metadata use
  (P, Long Beach RFP DV-26-769, November 2026).
- **AI security controls** for prompt injection, sensitive-information disclosure, insecure output handling, excessive
  autonomous action, supply-chain risk, and model misuse; audit logs and notice of material model changes (P, Long Beach).
- **Accuracy metrics**: annotation completeness, percentage of plan sheets with all required code sections evaluated,
  and code-interpretation accuracy verified by human reviewers (P, Long Beach).
- **Data ownership and retention**, including state records law (P, Washington RFP DS 26-0001, June 2026, citing RCW
  40.14).
- **Disaster recovery, immutable backups, RPO/RTO, ransomware protection**, and AI injection protections (P, Washington
  RFP).
- **Accessibility**: WCAG 2.1 AA as a scored differentiator, VPAT/ACR preferred (P, Brooklyn Park addendum, 2026-11-10).
- **Operational AI requirement**: some cities now refuse proposals without operational AI, or accept roadmap items only
  with dated commitments (P, Edina, MN clarifying answers, 2026-06-24).
- **Security attestations**: FedRAMP is often *not* required, but SOC 2 Type II or ISO 27001 are commonly requested (P,
  Edina).
- **State AI procurement guidance** increasingly asks for bias/fairness testing, explainability, auditability, and
  data-use disclosure (P, Georgia GS-25-002, 2025-07-01).

**Implication:** CivicLayer's current documentation is unusually well aligned with the *questions*, but it lacks the
evidence (tests, VPAT, SOC 2, DPA) that the answers require. The pilot package must be explicit about what is verified
versus planned.

### 1.6 Policy and deadlines create urgency

- **Florida HB 803** (effective 2026-07-01) tightens permit review deadlines, creates a five-business-day review window
  for certain small residential permits, expands private-provider review, and caps some inspection fees; the Florida
  Building Commission must develop standardised residential/commercial applications by 2027-07-01 (S, Florida League of
  Cities buyer's guide).
- **ADA Title II web rule**: WCAG 2.1 AA for public entities, with compliance dates extended to 2027-04-26 for
  populations ≥50,000 and 2028-04-26 for smaller entities (P, ADA.gov / Federal Register, 2026-04-20).
- **Miami/Oracle**: an AI permitting partnership announced March 2026, valued by the city at more than $18M over a
  renewable five-year term (S, FLC guide citing Axios/Oracle).
- **State AI bills**: Florida's AI Bill of Rights (SB 482) passed the Senate but died in the House in 2026; a version is
  likely to return (S, FLC guide). This is a prediction, not law.

---

## 2. What this means for CivicLayer

### 2.1 The wedge is still valid, but narrower

The original thesis — evidence-backed review plus human authority plus workflow — remains differentiated in public
materials. Incumbents advertise AI, but few publish how a finding maps to a specific drawing region and a specific
adopted section, how coverage gaps are disclosed, or how reviewer disagreement feeds evaluation. That is the space
CivicLayer can own.

The thesis that is **not** defensible: "AI reviews plans end-to-end". Public evidence shows partial coverage, false
positives, and at least one suspended pilot. CivicLayer should market *assisted review with disclosed coverage*, not
autonomy.

### 2.2 Buyer and entry point

- **Buyer:** small/mid-sized city (10k–150k population) with a backlog, 3–20 permitting staff, an incumbent system of
  record, and no appetite for a multi-year replacement.
- **Entry:** a narrow workflow — residential completeness and selected zoning/dimension checks — integrated with the
  incumbent or run in parallel, with a shadow-mode evaluation.
- **Expansion:** corrections automation → inspections → licensing/311/records, reusing the same document, workflow,
  audit, and portal infrastructure.

### 2.3 Commercial risks

1. Incumbent bundling at no incremental cost.
2. Procurement cycles longer than runway; pilots that never convert.
3. Accuracy expectations set by vendor marketing, followed by a San Mateo-style suspension.
4. Services burden of codifying local rules; rule maintenance can consume the margin.
5. Security/accessibility evidence gap (SOC 2, VPAT, pen test) blocking shortlisting.
6. Data rights and AI training clauses that a small vendor cannot negotiate away.

---

## 3. Predictions

Confidence labels are subjective and based on the evidence above.

### Next 12 months (2027)

| Prediction | Confidence | Basis |
| --- | --- | --- |
| AI pre-check becomes a standard feature of major permitting suites, often bundled | High | OpenGov, Accela, Tyler, Clariti, GovWell moves |
| Buyers ask for coverage and false-negative evidence, not a single accuracy percentage | Medium-high | Seattle methodology critique, San Mateo suspension, RFP metrics |
| At least one public agency suspends or narrows an AI review deployment | High | Already happened in 2026; hype/evidence gap persists |
| Human-approval and audit-log requirements appear in most AI permitting RFPs | High | Pasadena, Long Beach, Washington, Georgia guidance |
| Local/private inference remains a niche but real requirement for sensitive documents | Medium | Data-residency concerns in surveys; no mass adoption evidence |
| Consolidation continues: another AI point solution is acquired by a platform or consultancy | Medium-high | CivCheck/Clariti template; capital concentration |

### 24 months (2028)

| Prediction | Confidence | Basis |
| --- | --- | --- |
| Permitting AI shifts from "review the plan" to "run the administrative workflow" (intake, routing, notices, status) | Medium-high | Platform roadmaps; GovTech 2027 prediction; buyer pain is back-and-forth |
| Standardised plan-review data exchange or state-level form standards emerge in a few states | Medium | Florida HB 803 standard forms; no national schema yet |
| Evidence-linked findings become a procurement expectation, not a differentiator | Medium | City evaluations emphasize citations; vendors adding them |
| Accessibility conformance (WCAG 2.1 AA) becomes a hard gate for public-facing portals | Medium-high | ADA Title II deadlines 2027/2028 |
| Pricing consolidates toward platform subscriptions; per-application AI fees face political scrutiny | Medium | CivCheck applicant-fee model; fee-cap legislation |

### 36 months (2029)

| Prediction | Confidence | Basis |
| --- | --- | --- |
| The winning vendors own either the system of record or the trusted review/evaluation layer; thin wrappers are squeezed out | Medium | Incumbent bundling + consolidation |
| Measured, audited AI performance (including false negatives) is a standard contract exhibit | Medium | RFP trend; still no universal standard |
| 311, licensing, and records converge into a single resident-service platform with permitting | Medium | OpenGov/Granicus/GovWell breadth; buyer consolidation pressure |
| Fully autonomous permit approval remains rare and legally contested | High | Human-authority requirements, liability, public trust |
| A significant share of AI value comes from administrative automation, not technical code analysis | High | Public evidence of partial code coverage; staff-time savings in intake |

These are hypotheses to test with design partners, not commitments.

---

## 4. Source list for this update

| Source | URL | Date | Type |
| --- | --- | --- | --- |
| GovWell Series A | https://govwell.com/resources/govwell-series-a | 2026-05-13 | V |
| GovWell permitting product | https://govwell.com/solution/permitting | 2026 | V |
| Arden Hills agenda item (GovWell counts) | https://www.cityofardenhills.org/AgendaCenter/ViewFile/Item/14105?fileID=23061 | 2026-10-22 | S |
| PermitFlow Series B | https://www.permitflow.com/blog/permitflow-series-b | 2026-03-13 | V |
| PermitFlow company profile | https://www.aitechscene.com/companies/permitflow | 2026-11-24 | S |
| Florida League of Cities AI permitting buyer's guide | https://www.flcities.com/wp-content/uploads/2026/08/Buyers-Guide-AI-Tools-for-Building-Permitting.pdf | 2026-08-26 | S |
| Seattle CivCheck evaluation report | https://www.seattle.gov/documents/Departments/Performance/Publications/2026CivCheckEvaluationReport.pdf | 2026-06-15 | P |
| Bellevue/Govstream case study | https://bellevuewa.gov/sites/default/files/media/pdf_document/2026/dsd-08042026-govstreamai-case-study-early-results.pdf | 2026-08-04 | P/V |
| Austin site-plan AI memo | https://services.austintexas.gov/edims/document.cfm?id=473190 | 2026-05-08 | P |
| San Mateo pilot suspension | https://citizenportal.ai/articles/12306800/California/San-Mateo-County/El-Granada/County-suspends-AI-plan-review-pilot-after-delays-and-limited-results | 2026-11-19 | S |
| OpenGov summer 2026 permitting highlights | https://opengov.com/product-highlights/summer-2026/permitting-licensing | 2026 | V |
| OpenGov fall 2026 highlights | https://opengov.com/product-highlights-registration/permitting-and-licensing-fall-2026-product-highlights | 2026-11-19 | V |
| Accela ePermitHub AI Pre-Check terms | https://www.accela.com/wp-content/uploads/2026/10/Accela_ePermitHub_Product_Terms_AI_Pre-Check_V1.20261028_FINAL_for_posting.pdf | 2026-10-28 | P |
| Accela Longmont story | https://www.accela.com/blog/blog-permitting-modernization-longmont-colorado | 2026-10-29 | V |
| Tyler AI in permitting | https://www.tylertech.com/products/enterprise-permitting-licensing/ai-in-enterprise-permitting-licensing | 2026 | V |
| Citizenserve AMIE guide | https://www.citizenserve.com/2026-guide-how-mid-to-large-cities-can-use-ai-for-faster-permitting-and-code-enforcement-without-losing-human-oversight | 2026-07-06 | V |
| Granicus GXA | https://granicus.com/gxa | 2026-06-01 | V |
| Clariti 2026 modernization announcement | https://www.claritisoftware.com/blog/cities-modernize-community-development-processes-with-clariti-to-speed-up-permitting | 2026-11-20 | V |
| Toronto CivCheck launch | https://www.claritisoftware.com/blog/city-of-toronto-launches-ai-pre-check-with-clariti-to-speed-up-housing-approvals | 2026-08-31 | V |
| Honolulu CivCheck results | https://www.claritisoftware.com/honolulu-cuts-review-times-by-70-percent-with-civchecks-ai-plan-review-software | 2026 | V |
| ICMA AI in local government 2026 | https://www.icma.org/sites/default/files/2026-11/AI%20in%20Local%20Government%202026%20Survey%20Summary.pdf | 2026-11-24 | P |
| EY modernization survey | https://www.ey.com/en_us/insights/government-public-sector/2026-ey-state-and-local-government-modernization-survey-findings | 2026-11-10 | P |
| Dedale AI in GovTech | https://www.dedale.com/articles/ai-in-govtech-a-low-disruption-market-where-incumbents-hold-the-advantage | 2026-10-20 | S |
| CivicPlus state of AI | https://www.civicplus.com/news/nn/civicplus-releases-the-state-of-ai-in-local-governance-report | 2026-11-18 | S/V |
| GovTech 2027 predictions | https://www.govtech.com/voices/10-predictions-for-2027-whats-next-for-state-and-local-it | 2026-12-01 | S |
| Washington RFP DS 26-0001 | https://omwbe.wa.gov/bid-opportunities/rfp-ds-26-0001-permit-software-upgrade-project | 2026-06-09 | P |
| Edina clarifying answers | https://www.edinamn.gov/DocumentCenter/View/20330/2026-Building-Permit-Software-Clarifying-Questions | 2026-06-24 | P |
| Brooklyn Park addendum | https://www.brooklynpark.org/wp-content/uploads/2026/11/Addendum_2_CD_Software_RFP_Questions_Consolidated.pdf | 2026-11-10 | P |
| Pasadena RFP AI disclosure | https://procurement.opengov.com/portal/pasadena/projects/269899/document?section=2601236 | 2026-06-30 | P |
| Long Beach AI permitting RFP | https://longbeachbuys.buyspeed.com/bso/external/bidDetail.sda?docId=DV-26-769 | 2026-11-10 | P |
| Georgia AI procurement guidelines | https://gta-psg.georgia.gov/psg/procurement-ai-tools-guidelines-responsible-use-gs-25-002 | 2025-07-01 | P |

---

## 5. Limitations

- Vendor sites and case studies are marketing artifacts; no vendor was interviewed or tested.
- Customer counts and time savings are self-reported and definitions vary.
- Public pilot samples are small and jurisdiction-specific.
- Pricing is rarely public and contract scope is unknown.
- Predictions are judgment calls, not forecasts with a validated model.
- The market changes quickly; re-check every source before using it in a proposal.
