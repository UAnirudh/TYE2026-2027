/**
 * Jurisdiction registry.
 *
 * A structured record of which municipalities can be supported, how far their
 * configuration has progressed, and — critically — what has *not* been
 * verified. Research coverage is not operational regulatory support, and this
 * module keeps that distinction in the data rather than in a footnote.
 *
 * Every entry records `lastVerifiedAt` only when a person actually retrieved
 * the cited public source on that date. Entries without it are marked
 * `research_started` and must not be presented as configured.
 */

export type JurisdictionConfigStatus =
  | "research_started"
  | "public_sources_identified"
  | "draft_configuration"
  | "expert_review_required"
  | "approved_configuration"
  | "authorized_pilot"
  | "independently_validated";

export interface PublicSource {
  label: string;
  url: string;
  kind: "permitting" | "open_data" | "code" | "growth_management";
  /** What was observed, not what is assumed. */
  observation: string;
  retrievedAt: string;
}

export interface JurisdictionRecord {
  id: string;
  name: string;
  state: string;
  /** Null when the government form has not been recorded from a source. */
  governmentType: string | null;
  officialWebsite: string | null;
  permittingDepartments: string[];
  /** Public sources a reviewer actually opened, with the date. */
  publicSources: PublicSource[];
  /** Municipal code citations confirmed against a public source. */
  adoptedCode: { codeRef: string; edition: string; sourceUrl: string; verified: boolean }[];
  localAmendments: string[];
  /** True only when an authorised administrator has approved a configuration. */
  approvedSources: string[];
  configurationStatus: JurisdictionConfigStatus;
  lastVerifiedAt: string | null;
  knownLimitations: string[];
  /** Narrow pilot opportunity this research suggests, if any. */
  pilotOpportunity: string | null;
}

export const STATUS_ORDER: JurisdictionConfigStatus[] = [
  "research_started",
  "public_sources_identified",
  "draft_configuration",
  "expert_review_required",
  "approved_configuration",
  "authorized_pilot",
  "independently_validated",
];

export const STATUS_LABELS: Record<JurisdictionConfigStatus, string> = {
  research_started: "Research started",
  public_sources_identified: "Public sources identified",
  draft_configuration: "Draft configuration",
  expert_review_required: "Expert review required",
  approved_configuration: "Approved configuration",
  authorized_pilot: "Authorized pilot",
  independently_validated: "Independently validated deployment",
};

/**
 * `approved_configuration` and above mean CivicLayer may make a statement about
 * what the jurisdiction requires. Everything below is research.
 */
export function isOperational(status: JurisdictionConfigStatus): boolean {
  return (
    status === "approved_configuration" ||
    status === "authorized_pilot" ||
    status === "independently_validated"
  );
}

const RESEARCH_DATE = "2026-12-08";

/**
 * Washington municipalities selected for concentrated customer discovery.
 *
 * Four entries record public sources opened on the research date. The rest are
 * honestly marked `research_started`: no configuration and no source review has
 * been done, and no partnership exists.
 */
export const WASHINGTON_JURISDICTIONS: JurisdictionRecord[] = [
  {
    id: "us-wa-seattle",
    name: "Seattle",
    state: "WA",
    governmentType: null,
    officialWebsite: "https://seattle.gov",
    permittingDepartments: [],
    publicSources: [
      {
        label: "Seattle Services Portal — permit records",
        url: "https://services.seattle.gov/portal/Cap/CapHome.aspx?TabName=DPDPermits&module=DPDPermits",
        kind: "permitting",
        observation:
          "Accela-based portal searches trade, construction, and land-use permit records with a documented record-type list; permit history older than 2005 is directed elsewhere.",
        retrievedAt: RESEARCH_DATE,
      },
      {
        label: "SDCI Research a Project, Permit, or Property",
        url: "https://seattle.gov/construction-and-inspections/resources/research-a-project",
        kind: "permitting",
        observation:
          "Describes a permit and site history research tool and states that the services portal holds permit activity from 2005 to present, including project documents.",
        retrievedAt: RESEARCH_DATE,
      },
    ],
    adoptedCode: [],
    localAmendments: [],
    approvedSources: [],
    configurationStatus: "public_sources_identified",
    lastVerifiedAt: RESEARCH_DATE,
    knownLimitations: [
      "No municipal code edition was confirmed; the adopted Seattle code and its amendments remain unrecorded.",
      "Accela record structures were observed from the public search UI only, not from an authorised API.",
    ],
    pilotOpportunity:
      "Seattle publishes plan documents through its permit portal, which makes a read-only administrative completeness review on authorised historical records the most plausible first scope.",
  },
  {
    id: "us-wa-bellevue",
    name: "Bellevue",
    state: "WA",
    governmentType: null,
    officialWebsite: "https://bellevuewa.gov",
    permittingDepartments: [],
    publicSources: [
      {
        label: "Bellevue Permits",
        url: "https://bellevuewa.gov/city-government/departments/development/permits",
        kind: "permitting",
        observation:
          "Development Services describes application, plan review, contractor approval, and inspection stages, a predevelopment review service, and a permit search with a published category list.",
        retrievedAt: RESEARCH_DATE,
      },
      {
        label: "Bellevue Permits open dataset",
        url: "https://data.bellevuewa.gov/datasets/cobgis::bellevue-permits",
        kind: "open_data",
        observation:
          "Open Data portal publishes a permits feature layer, labelled authoritative, with a record count in the hundreds of thousands and an update timestamp.",
        retrievedAt: RESEARCH_DATE,
      },
      {
        label: "Development Activity",
        url: "https://bellevuewa.gov/development-activity",
        kind: "open_data",
        observation:
          "Links a permit status site, map viewers, performance reports, and permitting data on the open data portal described as covering five years.",
        retrievedAt: RESEARCH_DATE,
      },
    ],
    adoptedCode: [],
    localAmendments: [],
    approvedSources: [],
    configurationStatus: "public_sources_identified",
    lastVerifiedAt: RESEARCH_DATE,
    knownLimitations: [
      "The open dataset was observed from its catalogue page; field semantics, licence, and update frequency were not verified.",
      "No adopted code edition or amendment list was recorded.",
    ],
    pilotOpportunity:
      "An authoritative public permit dataset makes a synthetic back-test of intake completeness rules feasible before any data-sharing agreement.",
  },
  {
    id: "us-wa-renton",
    name: "Renton",
    state: "WA",
    governmentType: null,
    officialWebsite: "https://www.rentonwa.gov",
    permittingDepartments: [],
    publicSources: [
      {
        label: "Permit Services",
        url: "https://www.rentonwa.gov/City-Services/Permit-Services",
        kind: "permitting",
        observation:
          "Lists online services including an online self-service portal, pre-application meeting requests, a permit-ready ADU process, and a zoning compliance letter.",
        retrievedAt: RESEARCH_DATE,
      },
      {
        label: "Civic Access self-service portal",
        url: "https://www.rentonwa.gov/City-Services/Permit-Services/Online-Permit-Portal",
        kind: "permitting",
        observation:
          "Portal covers applying for and managing permits, scheduling inspections, pre-application meetings, pet licences, and zoning compliance letters.",
        retrievedAt: RESEARCH_DATE,
      },
    ],
    adoptedCode: [],
    localAmendments: [],
    approvedSources: [],
    configurationStatus: "public_sources_identified",
    lastVerifiedAt: RESEARCH_DATE,
    knownLimitations: [
      "No code edition, checklist document, or dataset was retrieved.",
      "Portal feature list comes from the public page, not from a test account.",
    ],
    pilotOpportunity: null,
  },
  {
    id: "us-wa-spokane",
    name: "Spokane",
    state: "WA",
    governmentType: null,
    officialWebsite: "https://my.spokanecity.org",
    permittingDepartments: [],
    publicSources: [
      {
        label: "Permit Activity Map",
        url: "https://my.spokanecity.org/opendata/gis/permits",
        kind: "open_data",
        observation:
          "States the permit map holds up to three years of building, planning, and engineering permit data, updated nightly.",
        retrievedAt: RESEARCH_DATE,
      },
      {
        label: "Accela Citizen Access",
        url: "https://my.spokanecity.org/permits",
        kind: "permitting",
        observation:
          "Accela Citizen Access exposes separate modules for building, engineering, fire, trade licences, planning, and historic preservation.",
        retrievedAt: RESEARCH_DATE,
      },
    ],
    adoptedCode: [],
    localAmendments: [],
    approvedSources: [],
    configurationStatus: "public_sources_identified",
    lastVerifiedAt: RESEARCH_DATE,
    knownLimitations: [
      "The nightly-refresh claim is the city's own statement; no feed was retrieved or parsed.",
      "No code edition or local amendment list was recorded.",
    ],
    pilotOpportunity:
      "Nightly permit data supports a no-access workload and backlog baseline, which is the least invasive pilot measurement available.",
  },
  ...(["Redmond", "Sammamish", "Issaquah", "Kirkland", "Bothell"] as const).map(
    (name): JurisdictionRecord => ({
      id: `us-wa-${name.toLowerCase()}`,
      name,
      state: "WA",
      governmentType: null,
      officialWebsite: null,
      permittingDepartments: [],
      publicSources: [],
      adoptedCode: [],
      localAmendments: [],
      approvedSources: [],
      configurationStatus: "research_started",
      lastVerifiedAt: null,
      knownLimitations: ["No public source has been reviewed or recorded for this jurisdiction."],
      pilotOpportunity: null,
    }),
  ),
];

export interface JurisdictionFilter {
  state?: string;
  status?: JurisdictionConfigStatus;
  /** Minimum stage in STATUS_ORDER. */
  atLeast?: JurisdictionConfigStatus;
  query?: string;
}

export function listJurisdictions(
  records: JurisdictionRecord[],
  filter: JurisdictionFilter = {},
): JurisdictionRecord[] {
  const minimum = filter.atLeast ? STATUS_ORDER.indexOf(filter.atLeast) : -1;
  const query = filter.query?.trim().toLowerCase() ?? "";
  return records.filter((record) => {
    if (filter.state && record.state !== filter.state) return false;
    if (filter.status && record.configurationStatus !== filter.status) return false;
    if (minimum >= 0 && STATUS_ORDER.indexOf(record.configurationStatus) < minimum) return false;
    if (query && !`${record.name} ${record.id}`.toLowerCase().includes(query)) return false;
    return true;
  });
}

/**
 * What the registry may and may not be used to claim. Returned with any listing
 * so a screen cannot present research as support.
 */
export function registryDisclosure(records: JurisdictionRecord[]): {
  total: number;
  operational: number;
  researchOnly: number;
  statement: string;
} {
  const operational = records.filter((record) => isOperational(record.configurationStatus)).length;
  return {
    total: records.length,
    operational,
    researchOnly: records.length - operational,
    statement:
      operational === 0
        ? "No jurisdiction has an approved regulatory configuration. Every entry is research only."
        : `${operational} of ${records.length} jurisdictions have an approved configuration; the rest are research only.`,
  };
}
