# Phase 5 — research

Retrieved 2026-12-08. Every figure below is attributed to its publisher. Vendor marketing claims and
city evaluations are labelled separately because they use different denominators and are not
comparable.

## 1. Measured municipal results

### Seattle / CivCheck proof of value

The City of Seattle published its own evaluation of CivCheck as a supplemental pre-screening tool for
residential plan review.

| Measure | Value | Source |
| --- | --- | --- |
| Applications | 57 residential | Seattle evaluation report, 2026-06-15 |
| Configured checks | 67 zoning and ordinance/structural | same |
| Checks performed | 1,262 | same |
| Overall agreement with reviewer decisions | 91.7% | same |
| False positive (AI passed, reviewer required correction) | 6.4% | same |
| False negative (AI failed, reviewer approved) | 1.9% | same |

Source: <https://seattle.gov/documents/Departments/Performance/Publications/2026CivCheckEvaluationReport.pdf>

A companion city post reports completeness checks at 87% and design-compliance checks at 92%, based on
20 applicant interviews and more than a dozen staff interviews, with the work running March–October
2025.

Source: <https://innovation-hub.seattle.gov/2026/06/17/ai-construction-permitting-seattle-civcheck-study>

Seattle's quarterly AI reports give operational figures: approximately 50% reduction in average intake
review days and 35% reduction in correction cycles, with 86% of pilot users reporting business value
(Q1 2026); "up to 46 days" of intake screening time (Q2 2026), with the deployment decision still
pending.

Sources: <https://clerk.seattle.gov/~cfpics/cf_323759_q1.pdf>,
<https://clerk.seattle.gov/~cfpics/cf_323759_q2.pdf>

**Limitation.** One jurisdiction, one dwelling segment (middle housing), 67 configured checks, and a
supplemental tool used alongside normal review. It is the strongest public measurement available and it
is still not a general accuracy claim.

### Austin / Archistar

Austin City Council approved a contract in August 2024 for automated pre-checking of single-family
residential submissions against zoning standards. Reporting describes a three-year, $3.5 million
contract with a two-year renewal option totalling $6 million; the vendor announcement describes a
five-year contract, and a buyer's guide summarises the council item as "up to five years, not to
exceed $6,000,000".

Sources: <https://www.kut.org/text/housing/2024-10-11/austin-tx-artificial-intelligence-building-applications-permits-construction>,
<https://www.prnewswire.com/apac/news-releases/archistar-secures-contract-with-the-city-of-austin-for-groundbreaking-ai-powered-automated-building-permit-assessment-platform-302269544.html>

Austin's own June 2026 memorandum records the tool as implemented in September 2025 and being expanded
to additional residential project types.

Source: <https://services.austintexas.gov/edims/document.cfm?id=475645>

### Harris County / Archistar

Commissioners Court approved $1,998,600 for an initial two-year term beginning 2026-08-06, with three
one-year renewals at $754,000 per year, targeting a 50% reduction in permit processing time.

Sources: <https://harriscountytx.legistar.com/LegislationDetail.aspx?FullText=1&GUID=3D7C2187-17E0-4879-BEC5-13C9335523D1&ID=8158177>,
<https://www.houstonpublicmedia.org/articles/news/harris-county/2026/08/11/559026/commissioners-earmark-funds-for-ai-program-responsible-for-ensuring-new-county-builds-comply-with-regulations/>

## 2. Vendor claims (not independently measured)

- **Clariti / CivCheck.** Clariti acquired CivCheck on 2025-10-08. The announcement claims "97%+
  accuracy" and "reduce permit approval times by 80% or more". These figures are not the city's measured
  91.7%, and the denominators are not stated.
  <https://www.businesswire.com/news/home/20251008364671/en/Clariti-Acquires-CivCheck-to-Accelerate-Permit-Approvals-with-AI>
- **Archistar.** The vendor site states "30+ governments", "130,000+ users", and "1,000+ property
  firms", with a logo list including Los Angeles, Austin, Nashville, Portland, and Harris County.
  <https://www.archistar.ai/us/for-government>
- **Govstream.ai.** Listed as serving agencies with a phased permit assistant and pre-submission triage,
  deployed with the City of Bellevue, WA, via an innovation partnership with a published case study.
  This is reported through a competitor's buyer's guide rather than a Bellevue primary source.
  <https://www.crossbeam-permits.com/ai-plan-review-buyers-guide>

## 3. What the evidence implies for CivicLayer

1. **Agreement in the low 90s is the published state of the art** for a configured residential
   pre-screen, and the residual is mostly missed corrections (6.4%) rather than false alarms (1.9%).
   A product that cannot show its abstentions and its reviewer dispositions is not differentiating; it
   is reproducing the failure mode the Seattle numbers quantify.
2. **Configuration is the service.** Every deployment above is scoped to a jurisdiction and a project
   segment, with checks configured by the vendor. The compiler and approval workbench target that cost,
   which is why they were prioritised over additional review features.
3. **Procurement asks for evidence, not demos.** The evaluation harness and the regression gate exist
   because a buyer will ask what was measured and on what corpus. Today's answer is narrow and the
   benchmark says so in its own output.
4. **Published cycle-time savings are modelled or self-reported.** Seattle's own reports describe
   modelled and pilot-observed time savings, not a controlled trial. CivicLayer should not quote them as
   its own expected outcome.

## 4. What this research does not establish

- No pricing, contract, or procurement detail beyond the figures above.
- No assessment of any competitor's security posture, data handling, or accessibility.
- No independent verification of any vendor claim; all city figures are as published by that city.
- No market-size estimate is asserted here. Any such figure would be someone's model, not a measurement.
