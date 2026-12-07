# Competitive capability matrix

**Retrieval date: 2026-12-07.** Based on vendor product pages, public case studies, city documents, and secondary
reporting listed in `MARKET_UPDATE.md` and `docs/research/SOURCE_REGISTRY.md`. **This is not an independent product
evaluation.** "Not evidenced publicly" means no public material was found in this research window; it does **not** mean
the capability is absent. Vendor claims are marked.

Legend: ● evidenced in public materials · ◐ partial, scoped, or pilot · ○ not evidenced publicly · — not applicable

---

## 1. Capability matrix

| Capability | Accela | OpenGov | Clariti / CivCheck | GovWell | Tyler | Granicus | PermitFlow | Archistar | Citizenserve | CivicLayer (this build) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Permitting system of record | ● | ● | ● | ● | ● | ◐ | ○ (municipal) | ○ | ● | ◐ demo |
| Applicant portal | ● | ● | ● | ● | ● | ◐ | ● (builder-side) | ◐ | ● | ◐ in progress |
| AI completeness / intake pre-check | ● ePermitHub pilot | ● Pre-Check + Intake | ● CivCheck | ● AutoCheck | ● Automated File Review | ◐ GXA | ● | ● | ● AMIE | ◐ rules + evidence gates |
| AI plan/code review | ◐ pilot | ● AI Plan Review | ● | ◐ | ◐ Staff Assistant | ◐ | ● (submission prep) | ● | ◐ | ◐ narrow text-layer rules |
| Evidence citation to code section | ◐ vendor materials | ◐ vendor materials | ● per Toronto launch | ◐ | ○ | ○ | ○ | ● | ◐ | ● implemented, fictional code |
| Evidence location on drawing | ○ | ◐ annotation demo | ◐ | ○ | ○ | ○ | ○ | ◐ | ○ | ◐ bbox on text, no viewer |
| Revision comparison | ◐ ePermitHub plan room | ◐ plan review | ◐ | ● vendor page | ○ | ○ | ○ | ○ | ◐ | ○ not implemented |
| Configurable local rules | ◐ services | ◐ configuration | ◐ code loading | ◐ | ◐ | ○ | ◐ jurisdiction DB | ● | ◐ | ◐ 16 demo rules, no editor |
| Workflow automation | ● | ● | ● | ● | ● | ◐ | ◐ | ○ | ● | ◐ engine + builder |
| Inspections | ● | ● | ● | ● | ● | ○ | ◐ tracking | ○ | ● | ◐ desktop |
| Licensing | ● | ● | ● | ● | ● | ○ | ◐ | ○ | ● | ○ roadmap |
| 311 / resident services | ◐ | ● | ○ | ◐ | ○ | ● | ○ | ○ | ◐ | ◐ landed, unverified |
| Public records | ○ | ◐ | ○ | ○ | ○ | ● | ○ | ○ | ○ | ○ roadmap |
| Analytics / reporting | ● | ● | ● | ● | ● | ● | ● | ◐ | ● | ◐ operational |
| Legacy integration / API | ● V4 API | ● PLC API | ◐ | ◐ | ◐ | ◐ | ● AHJ portals | ◐ | ◐ | ◐ stubs/unverified |
| Local/private inference | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ○ | ● deterministic local |
| Human-approval guarantee in code | ◐ policy | ◐ policy | ◐ policy | ◐ policy | ◐ policy | ◐ policy | — | ◐ | ◐ policy | ● enforced |
| Audit hash chain | ◐ enterprise audit | ◐ | ◐ | ◐ | ◐ | ◐ | ○ | ○ | ◐ | ● per-tenant chain |
| Published AI accuracy evidence | ◐ product terms | ◐ customer story | ● Seattle, Honolulu, Toronto | ◐ city stories | ○ | ○ | ◐ vendor metrics | ◐ vendor | ○ | ○ synthetic only |
| Public pricing | ○ | ○ | ◐ applicant fee model | ○ | ○ | ○ | ○ | ○ | ○ | ○ |

CivicLayer's ● entries are **implementation facts for a fictional tenant**, not market-validated advantages. Its ○/◐
entries are the honest gaps.

---

## 2. Vendor summaries

### Accela

Established system of record across permitting, licensing, inspections, and assets, with a published V4 REST API and
OAuth2/CivicID developer model. In 2026 it published ePermitHub AI Pre-Check terms with a **pilot** status and an
"advisory" decision-impact classification, and described an AI-assisted plan review partnership with Longmont. Its
strength is procurement trust and breadth; its AI is being added rather than native from the start.

**Threat to CivicLayer:** high in large agencies; low as a direct replacement for a small city, where cost and
implementation burden are barriers.

### OpenGov

Broad AI-native public-service platform spanning finance, procurement, permitting, and 311. 2026 releases list AI
Pre-Check, AI Intake Review, AI Plan Review, Smart Forms, and OG Assist as available/rolling, plus a customer story
claiming 50% faster approvals. Its API covers records, inspections, fees, approvals, documents, and webhooks.

**Threat:** very high — it can bundle review into an existing platform contract. **Opportunity:** integration into its
permitting API for cities that will not switch.

### Clariti / CivCheck

Permitting platform plus guided AI plan review. CivCheck was acquired by Clariti in October 2025 and has public
deployments in Seattle (proof of value), Honolulu (vendor-reported 55% faster), Toronto (2026 pilot), and Denver (2026).
Seattle's report is the most methodologically detailed public evidence in the category, including its limitation that
most checks received no reviewer feedback and were treated as agreement.

**Threat:** high — the closest analogue to CivicLayer's evidence-linked review, backed by a system of record and public
city evidence.

### GovWell

AI operating system for smaller governments: permitting, licensing, planning/zoning, code enforcement, inspections, a
24/7 community assistant, and AI AutoCheck. Raised $25M Series A in May 2026; claims 150+ agencies/35 states, while a
city agenda item describes 300+ communities/40 states. Fast deployment stories (Macon County: 62 days to online
permitting) and per-module expansion make it a direct competitor for CivicLayer's target segment.

**Threat:** very high — it owns the workflow and can bundle AI at low marginal cost.

### Tyler Technologies

Enterprise permitting and licensing with AI pre-application guidance, Automated File Review, a Staff Assistant for
initial compliance analysis, and Executive Insights. Deep installed base and procurement entrenchment; AI is embedded
in existing products rather than sold as a separate review tool.

**Threat:** medium for small cities; high for enterprise deals.

### Granicus

Government experience and communications platform; GXA (2026) spans 311, permitting/licensing, and public records. Its
advantage is the resident-facing channel and communications graph, not deep plan review.

**Threat:** medium — likely a partner or channel competitor rather than a plan-review winner.

### PermitFlow

Applicant-side AI agents that research requirements, prepare, submit, and track permits for builders (Amazon, Lennar,
IKEA, Toll Brothers claimed). $54M Series B, $90.5M total, 100,000+ projects/year, 7,000+ jurisdictions claimed. In 2026
it began offering a municipal visibility product.

**Threat:** medium — different buyer, but it could become a channel for better applications or expand into municipal
review. It validates that jurisdictional requirement data is valuable.

### Archistar

AI PreCheck for zoning/planning and building-code compliance, with 2D/3D submissions, white-labelling, and agency
analytics. Claims 30+ governments including Austin, Los Angeles, Vancouver, and New York City (vendor claim). Strong in
zoning and large-jurisdiction configuration.

**Threat:** high for rule coverage; less direct for small-city workflow.

### Citizenserve

Community-development suite with AMIE for plan-review comments, routing suggestions, completeness checks, and
inspection/code-enforcement drafting. Targets mid-to-large municipalities with an embedded assistant rather than a
separate AI product.

**Threat:** medium-high in its segment.

### Emerging specialists

- **SwiftGov (Swiftbuild.ai):** jurisdiction-configured plan review; reported contracts $50k–$2M; Hernando County
  backlog story; Jacksonville pilot ~93% accuracy (secondary case study). Direct competitor for residential review.
- **Blitz AI:** completeness and code diagnostics with sheet-level citations; Naples approved $514,096 in June 2026.
- **CodeComply.AI:** ICC/NFPA/ADA/FHA checks, VersionVue revision comparison, Plan Chat; SOC 2 claimed.
- **Polimorphic / Citibot:** resident-facing assistants, not plan review.
- **Common Sense / Madison AI / Brandeis:** public-records AI with redaction and exemption citations; relevant to the
  records module, not permitting.
- **Civic Kernel:** small-city permitting/311/licensing with source-cited answers, a direct low-end competitor.
- **GreenLite:** developer-side plan review; municipal offering uncertain after a 2026 repositioning.

---

## 3. Where CivicLayer can be meaningfully different

| Claim | Why it could matter | What is still required to prove it |
| --- | --- | --- |
| **Every finding traceable to section + page + region + excerpt** | Buyers increasingly ask for citations; few publish region-level traceability | Workbench UI, coordinate accuracy tests, coverage on real drawings |
| **Coverage disclosure ("checks not performed")** | Counters overconfidence and San Mateo-style disappointment | A coverage model, UI, report export, and evaluation |
| **Deterministic rules separate from AI explanation** | Defensible, reproducible pass/fail; AI explains rather than decides | Rule authoring, validation, versioning, local-amendment support |
| **Human authority enforced in code** | Procurement asks for it; policy alone is weak | Tests proving no AI path to transition; workflow approval invariant |
| **Local inference by default** | Cities with data-residency constraints; no document egress | External provider security review; local model quality evidence |
| **Audit hash chain + reviewer feedback loop** | Trust and continuous improvement | External anchoring; feedback dataset with authorization; regression gates |
| **Integration-first** | Cities will not replace incumbents for a pilot | At least one tested sandbox integration (Accela/OpenGov/ArcGIS) |

None of these is a moat by itself. The durable advantage is the combination plus the data generated by reviewer
dispositions — if cities authorize its use and the evaluation is credible.

---

## 4. Pricing signals (indicative only)

| Data point | Amount | Scope | Source / caveat |
| --- | --- | --- | --- |
| Naples, FL / Blitz AI | $514,096 | Licence + integration to CityView, approved June 2026 | S, Florida League of Cities; scope details unknown |
| Miami / Oracle AI permitting | >$18M | Five-year renewable contract, city estimate | S, FLC citing Axios/Oracle; large-jurisdiction scope |
| SwiftGov contracts | ~$50k–$2M | Jurisdiction size dependent, vendor-reported | S/V, FLC guide |
| GovWell vs Accela contract ranges | $6,486–$115,000 vs ~$19,000–$601,594 | Secondary contract-data summaries | S, Civic IQ; scope and terms unknown |
| CivCheck standard model | Free to partner cities; applicants pay per-application prescreening fee (city may absorb) | Per FLC buyer's guide | S; fee schedule compatibility is a political issue |
| Proposed CivicLayer tiers (Phase 1 hypothesis) | $6k–$15k Starter; $25k–$60k Professional; $100k+ Enterprise | Not validated | Internal hypothesis, not market evidence |

**Do not quote these as market rates.** They illustrate that ACV varies by an order of magnitude with scope and that
per-application fees can be politically sensitive.

---

## 5. Competitive strategy

1. **Do not compete as a system of record.** Integrate with Accela/OpenGov/Tyler/Clariti or run in parallel. Win the
   review loop, then expand.
2. **Win the evidence argument.** Publish a coverage report for every review, including what was not checked and why.
   Make this visible in the demo and the pilot evaluation.
3. **Be honest about AI.** Position deterministic checks as the reliable core and AI as an assistant for retrieval,
   explanation, and drafting. This is defensible when a competitor overpromises.
4. **Target the correction cycle.** Public evidence shows the back-and-forth, not the first review, is the time sink.
   Correction composition, applicant response, re-check, and resolution are the highest-value workflow.
5. **Local inference as a wedge for constrained cities**, not as a universal claim of superiority.
6. **Build switching costs through configuration and evaluation data**, not through proprietary model access.
7. **Partner for distribution** with regional system integrators and incumbents that lack review depth.

---

## 6. What would change this analysis

- An incumbent shipping region-level evidence and coverage disclosure at no extra cost.
- A public, multi-city, methodologically sound benchmark showing high precision and recall across drawing types.
- A state mandating AI review or standardising plan-review data.
- A major acquisition that removes an independent integration path.
- Pricing collapse: AI review bundled free with every permitting renewal.

Re-check this matrix quarterly; the 2026 pace of announcements makes a static comparison stale quickly.
