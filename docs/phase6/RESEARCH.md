# Phase 6 — research

Retrieved 2026-12-08. Phase 5 established the measured baseline (Seattle's CivCheck evaluation). This
cycle looks at what changed during 2026 and what it implies.

Every figure below is attributed. Vendor announcements are labelled as such. The forecasts in section 4
are **projections with stated assumptions**, not established facts.

## 1. New public evidence from 2026

| Date | Development | Source |
| --- | --- | --- |
| 2026-08-27 | Toronto launched a Building Permit Application Pre-Check as a one-year pilot: drawing and document completeness plus basic zoning and building-code compliance | <https://www.toronto.ca/news/city-of-toronto-launches-building-permit-application-pre-check-to-support-faster-reviews/>, <https://www.toronto.ca/city-government/accountability-operations-customer-service/ai-register/building-permit-application-precheck> |
| 2026-09-17 | Archistar states 30+ municipalities in production; Markham integrated pre-check into its existing ePLAN portal | <https://www.archistar.ai/blog/markham-building-permits/> |
| 2026-10-19 | MyGovernmentOnline and Blitz AI announced plan review integrated into MGO Connect, with final decisions retained by government staff | <https://blitzpermits.ai/news/mgo-and-blitz-ai-partner-to-expand-ai-powered-plan> |
| 2026-11-05 | Denver launched an AI intake completeness assistant connected to its E-permits portal | <https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Community-Planning-and-Development/CPD-News-and-Events/CPD-News/2026/New-permit-intake-tool> |
| 2026-11-13 | Long Beach issued RFP DV-26-769 for AI plan review, permitting, and inspections, requiring tailoring to the local municipal code and the ability to update source material when codes change | <https://longbeachbuys.buyspeed.com/bso/external/bidDetail.sda?docId=DV-26-769&downloadFileNbr=37491&mode=download> |
| 2026-11-05 | Archistar reports Burlington (Ontario) achieving roughly 15% efficiency gain on a two-hour process for the relevant Ontario Building Code sections | <https://www.archistar.ai/blog/burlington-ai-building-permit-review> |
| 2026-09-22 | Fayetteville accepted a $1,000,000 HUD grant for implementation **and evaluation** of an automated permitting system | <https://cityoffayetteville.legistar.com/ViewReport.ashx?G=209512A3-4DD9-4DD1-A5FC-9CEA7B2794AA&GUID=12466FD8-B0BA-47F1-95AF-A7564E8D8EDC&ID=6987622&M=R&N=Text&Title=Legislation%20Text> |
| 2026-11-19 | Clariti press release: Toronto and Honolulu report residential permits "55% faster"; Denver as latest deployment; cites a survey that more than 70% of planning professionals report staffing shortfalls | <https://www.claritisoftware.com/blog/cities-modernize-community-development-processes-with-clariti-to-speed-up-permitting> |

## 2. What this changes

1. **Intake completeness is becoming a commodity.** Denver, Toronto, Markham, Burlington, and CivCheck
   all ship a pre-submission completeness or pre-check assistant. A product whose only claim is "we
   find missing documents" is competing with incumbents that already have portal integrations.
2. **The procurement language has moved to source fidelity.** Long Beach's RFP asks for code that is
   tailored to the local municipal code *and* can be updated when the source changes. That is a
   regulatory-compilation requirement phrased as a procurement line, and it validates the Phase 5
   compiler direction.
3. **Design-compliance depth is where claims get modest.** Burlington's published gain is ~15% on one
   segment of one code, not a headline number. The credible vendors publish narrow scopes; the
   aggressive percentages come from marketing.
4. **Federal money is attached to evaluation.** A HUD grant covering implementation *and* evaluation
   means a buyer may be required to produce measured outcomes. An evaluation harness becomes a sales
   artifact, not an engineering nicety.
5. **Integration beats replacement.** Both MGO and Markham describe embedding into the portal the agency
   already uses. A standalone destination portal is a harder sale.

## 3. Competitive position, stated conservatively

| Dimension | CivicLayer today | Incumbents (public evidence) |
| --- | --- | --- |
| Permit lifecycle with human approval gates | Implemented and end-to-end tested | Assumed mature; not independently assessed here |
| Intake completeness pre-check | Partially (checklist, review plan not wired) | Shipped by several vendors |
| Design compliance checks | Deterministic rules on stated values only | Vendors claim drawing-level checks; methodology not public |
| Regulatory compilation with review gate | Module with tests, no UI | Not publicly evidenced by any vendor |
| Evidence trail and abstention | Implemented and now visible | CivCheck reports reviewer agreement; abstention handling not public |
| Evaluation harness | Deterministic components, 47 cases | Not public |
| Deployments | None | 30+ for Archistar; multiple cities for CivCheck/Clariti |

CivicLayer has no deployment and no customer. Anything implying otherwise would be false.

## 4. Forecasts

Each forecast states the evidence it rests on, its assumptions, and what would falsify it.

### 6 months (to mid-2027)

**Projection.** Completeness/intake assistants keep spreading to mid-size cities, and RFPs begin to
require code-tailoring and update-on-amendment language similar to Long Beach.

- **Evidence:** Denver, Toronto, Markham launches; Long Beach RFP released 2026-11-13.
- **Assumptions:** procurement cycles continue at the observed pace; no major accuracy incident causes
  a pause.
- **Uncertainty:** high on timing, low on direction. A single well-publicised false approval could
  freeze adoption.
- **Technical implication:** source-version management (which code edition, when it changed) becomes a
  hard requirement, not a feature.
- **Product response:** finish the compiler's version and amendment path before building breadth.

### 12 months

**Projection.** Differentiation moves from "finds missing documents" to "explains a design finding with
a citation a reviewer accepts". Products that cannot show evidence will be treated as triage tools.

- **Evidence:** Seattle's measured 6.4% missed-correction rate; Burlington's narrow scoped claim.
- **Assumptions:** buyers keep asking for reviewer agreement rates rather than raw speed.
- **Uncertainty:** moderate. A vendor could ship convincing evidence UX and reset expectations.
- **Technical implication:** evidence localisation and abstention become measurable acceptance criteria.
- **Product response:** make the evidence conditions and dependency links queryable, not just displayed.

### 24 months

**Projection.** Integration into existing permitting suites becomes table stakes; standalone review
products lose deals to embedded ones.

- **Evidence:** MGO/Blitz and Markham/ePLAN integrations; Clariti owning both the suite and CivCheck.
- **Assumptions:** incumbents keep acquiring or partnering rather than rebuilding.
- **Uncertainty:** high. An open standard for plan-review interchange could change the shape.
- **Technical implication:** an adapter layer with provenance, idempotency, and dry-run matters more than
  another module.
- **Product response:** build integration reliability before adding municipal modules.

### 36 months

**Projection.** Evaluated outcomes become a procurement prerequisite, and jurisdictions ask for
reproducible benchmarks against their own historical cases.

- **Evidence:** HUD grant covering implementation and evaluation; Seattle's published methodology.
- **Assumptions:** grant conditions propagate to non-grant procurement.
- **Uncertainty:** high; depends on federal programme continuity.
- **Technical implication:** a per-jurisdiction evaluation pipeline, not a single global benchmark.
- **Product response:** the evaluation harness should accept a tenant's historical cases as a dataset.

## 5. What this research does not establish

- No market size is asserted. Any such number would be a model, not a measurement.
- No competitor's accuracy is independently verified; vendor figures use different denominators.
- No claim is made that CivicLayer is superior on any axis. It has no deployment to compare.
- No customer, partner, or procurement relationship exists.
