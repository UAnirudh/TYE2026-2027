# Phase 8 — research

## Status of the competitive cycle

**Not started.** The brief asks for a change-focused update on Govstream, CivCheck, Archistar, GovWell, Accela,
OpenGov, PermitFlow, Clariti, Cloudpermit, Tyler, Granicus, and emerging municipal AI vendors. No vendor page, contract
record, procurement filing, or deployment announcement was retrieved in this milestone, so nothing is recorded here.
Writing it from memory would violate the project rule that research claims need a source URL, retrieval date, and
limitation.

Phase 7 Milestone 1 made the same deferral for the same reason. It is a real gap, not a decision to skip the work: the
comparison is a Milestone 7 input, and it needs live sources when it is done.

What a future cycle must capture per vendor, at minimum: the capability claimed, the page it was read from, the
retrieval date, whether the claim is marketing or independently documented, and whether any public procurement record
names the product.

## Washington public-source review (2026-12-08)

Nine municipalities were selected for concentrated discovery. Four have a recorded public-source review; five have
none. Everything in this section is what a public page states, observed on the retrieval date. It is not a verified
integration, and no municipality was contacted.

### Seattle

- Seattle Services Portal exposes an Accela-style permit search across trade, construction, and land-use records, with a
  long documented record-type list. — <https://services.seattle.gov/portal/Cap/CapHome.aspx?TabName=DPDPermits&module=DPDPermits>
- SDCI's research page describes a permit and site history tool and states the portal holds permit activity from 2005 to
  present, including project documents. — <https://seattle.gov/construction-and-inspections/resources/research-a-project>
- **Not established:** adopted code edition, local amendments, API access, data licence.

### Bellevue

- Development Services describes application, plan review, contractor approval, and inspection stages, a predevelopment
  review service, and a permit search with a published category list. — <https://bellevuewa.gov/city-government/departments/development/permits>
- The open data portal publishes a "Bellevue Permits" feature layer labelled authoritative, with a large record count
  and a recent update timestamp. — <https://data.bellevuewa.gov/datasets/cobgis::bellevue-permits>
- A development-activity page links a permit status site, map viewers, performance reports, and five years of permitting
  data. — <https://bellevuewa.gov/development-activity>
- **Not established:** field semantics, licence, update frequency, completeness; no code edition recorded.

### Renton

- Permit Services lists online services: self-service portal, pre-application meetings, a permit-ready ADU process, and
  zoning compliance letters. — <https://www.rentonwa.gov/City-Services/Permit-Services>
- The Civic Access portal covers applying for and managing permits, scheduling inspections, and related requests.
  — <https://www.rentonwa.gov/City-Services/Permit-Services/Online-Permit-Portal>
- **Not established:** code edition, checklists, datasets; the portal feature list comes from its public landing page,
  not a test account.

### Spokane

- The permit activity map states it holds up to three years of building, planning, and engineering permits, updated
  nightly. — <https://my.spokanecity.org/opendata/gis/permits>
- Accela Citizen Access exposes separate modules for building, engineering, fire, trade licences, planning, and historic
  preservation. — <https://my.spokanecity.org/permits>
- **Not established:** the nightly refresh was not observed — no feed was fetched or parsed; no code edition recorded.

### Redmond, Sammamish, Issaquah, Kirkland, Bothell

No source reviewed. Registry status `research_started`, no URL, no date.

## Implication for pilot scope

The least invasive first measurement is available in Bellevue and Spokane: both publish permit datasets, so a backlog
and workload baseline can be computed without access to any municipal system. That is a shadow-mode input, not a
product claim, and it would still need a data-sharing understanding before it could be called a pilot.

## Limitations of this section

- Pages were read, not parsed as data. Record counts and refresh cadences are the publisher's statements.
- No page was retrieved more than once, so no change detection is claimed.
- No municipal code, ordinance, fee schedule, or checklist document was retrieved, so the registry's `adoptedCode`,
  `localAmendments`, and `approvedSources` arrays are empty for every jurisdiction.
