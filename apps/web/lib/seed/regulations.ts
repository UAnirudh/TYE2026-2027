/**
 * Fictional regulations for the fictional City of Cedarbrook.
 *
 * Every citation, section number, and numeric standard in this file is invented
 * for the demonstration environment. Nothing here is legal advice and nothing
 * reproduces a real municipal code. The UI labels these records as fictional.
 */

export interface SeedSection {
  sectionNo: string;
  heading: string;
  text: string;
  keywords: string;
}

export interface SeedRegulation {
  codeRef: string;
  title: string;
  category: string;
  authorityLevel: "code" | "administrative_rule" | "guidance" | "form" | "policy";
  sourceUrl: string | null;
  sourceName: string;
  effectiveFrom: string;
  status: "approved" | "draft" | "superseded";
  version: number;
  notes: string;
  sections: SeedSection[];
}

export const SEED_REGULATIONS: SeedRegulation[] = [
  {
    codeRef: "CMC 18.08.010",
    title: "Zoning districts established",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.08.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 3,
    notes: "Fictional demonstration text. Not a real municipal code.",
    sections: [
      {
        sectionNo: "18.08.010",
        heading: "Zoning districts established",
        text:
          "The city is divided into residential, mixed-use, commercial, and public districts as shown on the official zoning map. The R-1 district is a low-density residential district permitting one detached dwelling per lot together with permitted accessory uses. Where a parcel carries more than one district, the most restrictive standard applies to the portion of the parcel in that district.",
        keywords: "zoning district R-1 R-2 MU map parcel residential",
      },
    ],
  },
  {
    codeRef: "CMC 18.14.030",
    title: "Residential yard and setback standards",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.14.030",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 2,
    notes: "Fictional standards used by the deterministic rule set.",
    sections: [
      {
        sectionNo: "18.14.030(A)",
        heading: "Front yard setback",
        text:
          "In the R-1, R-2, and R-3 districts, no structure may be located closer than 10 feet to the front property line. On a corner lot, the front setback applies to both street frontages. Uncovered porches not exceeding 30 square feet and located at least 5 feet from the front property line may encroach into the required front yard where shown on an approved site plan.",
        keywords: "front setback 10 feet yard property line corner lot encroachment",
      },
      {
        sectionNo: "18.14.030(B)",
        heading: "Side yard setbacks",
        text:
          "In the R-1, R-2, and R-3 districts, no structure may be located closer than 5 feet to an interior side property line. The required side setback applies separately to each side yard and is measured from the property line to the closest projecting element of the structure, excluding eaves of up to 24 inches.",
        keywords: "side setback 5 feet interior property line eaves",
      },
      {
        sectionNo: "18.14.030(C)",
        heading: "Rear yard setback",
        text:
          "In the R-1, R-2, and R-3 districts, no structure may be located closer than 15 feet to the rear property line. Detached accessory structures of 200 square feet or less may be located at least 5 feet from the rear property line where the structure does not exceed 12 feet in height.",
        keywords: "rear setback 15 feet accessory structure",
      },
    ],
  },
  {
    codeRef: "CMC 18.14.040",
    title: "Height and story limits",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.14.040",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "18.14.040(A)",
        heading: "Maximum building height",
        text:
          "No building in the R-1 district may exceed 30 feet in height, measured from average finished grade to the highest point of the roof surface, excluding chimneys and required vent stacks. Height must be dimensioned on the elevation sheet for every new structure.",
        keywords: "height 30 feet grade roof elevation dimension R-1",
      },
      {
        sectionNo: "18.14.040(B)",
        heading: "Story limit",
        text:
          "No building in the R-1 district may contain more than two stories above grade. A basement is not counted as a story when more than half of its floor-to-ceiling height is below average finished grade.",
        keywords: "stories two above grade basement",
      },
    ],
  },
  {
    codeRef: "CMC 18.14.050",
    title: "Lot coverage",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.14.050",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "18.14.050",
        heading: "Maximum lot coverage",
        text:
          "Total building footprint, including all roofed structures and covered porches, may not exceed 45 percent of the total lot area. Lot coverage is calculated from the dimensions shown on the site plan; unroofed decks, driveways, and patios are not counted as building coverage.",
        keywords: "lot coverage 45 percent footprint lot area calculation",
      },
    ],
  },
  {
    codeRef: "CMC 18.20.020",
    title: "Off-street parking",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.20.020",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Advisory for the demonstration; not yet automated as a rule.",
    sections: [
      {
        sectionNo: "18.20.020",
        heading: "Off-street parking required",
        text:
          "Two off-street parking spaces are required for each detached dwelling, and one additional space is required for an accessory dwelling unit when the lot has direct alley access. Parking areas must be surfaced and drained so that water does not cross the property line. Dimensions of parking spaces must be shown on the site plan.",
        keywords: "parking two spaces dwelling ADU alley driveway",
      },
    ],
  },
  {
    codeRef: "CMC 18.22.030",
    title: "Accessory dwelling units",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.22.030",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-06-01",
    status: "approved",
    version: 2,
    notes: "Fictional demonstration text reflecting a small-unit allowance.",
    sections: [
      {
        sectionNo: "18.22.030",
        heading: "Accessory dwelling unit standards",
        text:
          "An accessory dwelling unit may be attached or detached and may not exceed 1,000 square feet of gross floor area. One parking space is required unless the site is within one-half mile of a transit stop. The unit must be served by its own entrance and by smoke alarms interconnected with the primary dwelling.",
        keywords: "ADU accessory dwelling 1000 square feet parking smoke alarms entrance",
      },
    ],
  },
  {
    codeRef: "CMC 18.26.040",
    title: "Tree retention",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.26.040",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text; not automated in the deterministic rules.",
    sections: [
      {
        sectionNo: "18.26.040",
        heading: "Retention of significant trees",
        text:
          "Significant trees with a trunk diameter of six inches or more measured at four and one-half feet above grade must be retained where practicable. Removal must be shown on the site plan with a replacement plan providing an equivalent canopy area on site or through a fee in lieu.",
        keywords: "tree retention significant diameter canopy replacement site plan",
      },
    ],
  },
  {
    codeRef: "CMC 18.30.020",
    title: "Landscaping and screening",
    category: "zoning",
    authorityLevel: "guidance",
    sourceUrl: "https://example.gov/cedarbrook/guidance/landscaping",
    sourceName: "Cedarbrook planning guidance (fictional)",
    effectiveFrom: "2024-03-01",
    status: "approved",
    version: 1,
    notes: "Guidance, not binding code. Labelled as guidance in the knowledge base.",
    sections: [
      {
        sectionNo: "18.30.020",
        heading: "Landscaping expectations",
        text:
          "Applicants are encouraged to provide street-facing landscaping that screens parking and utilities from adjacent residential uses. Drought-tolerant species native to the region are preferred. This section is guidance only and does not create an approval requirement.",
        keywords: "landscaping screening parking native drought tolerant guidance",
      },
    ],
  },
  {
    codeRef: "CMC 18.34.010",
    title: "Sign permits",
    category: "zoning",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/18.34.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text; separate permit type.",
    sections: [
      {
        sectionNo: "18.34.010",
        heading: "Sign permit required",
        text:
          "A sign permit is required before erecting any sign visible from a public right-of-way. Total sign area for a residential use may not exceed six square feet. Signs in the public right-of-way require a separate right-of-way use approval.",
        keywords: "sign permit area six square feet right-of-way",
      },
    ],
  },
  {
    codeRef: "CMC 16.20.020",
    title: "Submittal requirements for construction permits",
    category: "administrative",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.20.020",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 4,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "16.20.020(A)",
        heading: "Site plan required",
        text:
          "A scaled site plan is required for any application that adds or alters a structure. The site plan must show property lines, dimensions, required setbacks, the proposed footprint, the location of existing structures, and a north arrow. Plans must identify the project address, parcel number, and the zoning district.",
        keywords: "site plan required property lines dimensions setbacks footprint north arrow address parcel zoning",
      },
      {
        sectionNo: "16.20.020(B)",
        heading: "Floor plans and elevations required",
        text:
          "Floor plans drawn to a stated scale are required for all habitable construction. Floor plans must identify room uses, the area of each floor, the number of stories, and the location of smoke alarms and egress windows. Elevations must show the overall building height and finish grade.",
        keywords: "floor plan scale habitable rooms area stories smoke alarms egress elevation height",
      },
    ],
  },
  {
    codeRef: "CMC 16.24.010",
    title: "Energy code documentation",
    category: "energy",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.24.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 2,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "16.24.010",
        heading: "Energy compliance form required",
        text:
          "A completed energy code compliance form must accompany every application for conditioned space. The form must list envelope insulation values, window performance, and the heating system type. Applications without the form are incomplete and may not be routed for plan review.",
        keywords: "energy code compliance form conditioned space insulation windows heating",
      },
    ],
  },
  {
    codeRef: "CMC 16.24.020",
    title: "Adopted energy code edition",
    category: "energy",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.24.020",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional edition name for the demonstration.",
    sections: [
      {
        sectionNo: "16.24.020",
        heading: "Adopted edition",
        text:
          "The 2021 Cedarbrook Energy Code is adopted by reference. Compliance documentation referencing an earlier edition is not accepted for new applications. Where an applicant proposes an alternative compliance path, the analysis must be prepared by a qualified professional and stamped.",
        keywords: "2021 Cedarbrook Energy Code edition adopted alternative compliance",
      },
    ],
  },
  {
    codeRef: "CMC 16.12.030",
    title: "Fees and declared valuation",
    category: "administrative",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.12.030",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 2,
    notes: "Fictional fee schedule reference.",
    sections: [
      {
        sectionNo: "16.12.030",
        heading: "Declared construction valuation",
        text:
          "Each application must declare a good-faith construction valuation. The declared valuation may not be less than the published minimum for the permit type and is used to calculate the plan review fee. Staff may request documentation supporting the valuation where it appears inconsistent with the scope described.",
        keywords: "valuation fee declared construction good faith minimum scope",
      },
    ],
  },
  {
    codeRef: "CMC 16.28.020",
    title: "Structural drawings",
    category: "building",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.28.020",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text. The product does not perform structural engineering.",
    sections: [
      {
        sectionNo: "16.28.020",
        heading: "Structural drawings required",
        text:
          "Structural drawings prepared by a licensed engineer are required for new foundations, alterations to load-bearing elements, and structures over 400 square feet. Drawings must show footing sizes, beam and joist spans, and connection details. Review of structural adequacy is performed by a qualified plans examiner, not by automated checks.",
        keywords: "structural drawings licensed engineer foundation footing beam joist spans",
      },
    ],
  },
  {
    codeRef: "CMC 16.32.010",
    title: "Smoke alarms and egress",
    category: "building",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.32.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "16.32.010",
        heading: "Smoke alarms and emergency egress",
        text:
          "Smoke alarms must be shown on the floor plan for each sleeping room and on each story. Every sleeping room must have an emergency escape opening with a clear opening of at least 5.7 square feet and a minimum width of 20 inches. Habitable basements require two means of egress where only one stair serves the level.",
        keywords: "smoke alarms egress sleeping room escape opening 5.7 square feet",
      },
    ],
  },
  {
    codeRef: "CMC 16.40.010",
    title: "Floodplain review",
    category: "building",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.40.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text; parcel-level flood data is not modelled.",
    sections: [
      {
        sectionNo: "16.40.010",
        heading: "Floodplain development permit",
        text:
          "Development within a special flood hazard area requires a separate floodplain development permit. Applications must include the base flood elevation and the lowest floor elevation. The city must retain elevation certificates for the life of the structure.",
        keywords: "floodplain base flood elevation lowest floor certificate",
      },
    ],
  },
  {
    codeRef: "CMC 16.44.020",
    title: "Stormwater management",
    category: "building",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.44.020",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "16.44.020",
        heading: "Stormwater plan required for new impervious area",
        text:
          "Projects creating more than 500 square feet of new impervious surface must submit a stormwater management plan. Infiltration facilities must be set back at least 10 feet from property lines and 5 feet from foundations. Simple roof downspout disconnection is exempt.",
        keywords: "stormwater impervious infiltration setback downspout",
      },
    ],
  },
  {
    codeRef: "CMC 17.04.030",
    title: "Fire apparatus access",
    category: "fire",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/17.04.030",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text. Reviewed by the Fire Department.",
    sections: [
      {
        sectionNo: "17.04.030",
        heading: "Fire apparatus access roads",
        text:
          "Approved fire apparatus access must extend to within 150 feet of all portions of the exterior wall of the first story. Access roads must be at least 20 feet wide and capable of supporting a 75,000 pound vehicle. Turnarounds are required where the access road exceeds 150 feet in length.",
        keywords: "fire apparatus access 150 feet width turnaround",
      },
    ],
  },
  {
    codeRef: "AR-1.6",
    title: "Contractor licensing at application",
    category: "administrative",
    authorityLevel: "administrative_rule",
    sourceUrl: "https://example.gov/cedarbrook/rules/AR-1.6",
    sourceName: "Cedarbrook Administrative Rules (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional administrative rule.",
    sections: [
      {
        sectionNo: "AR-1.6",
        heading: "Contractor licence verification",
        text:
          "When a contractor applies on behalf of a property owner, the application must include the contractor's state licence number and a signed owner authorisation. Intake staff verify the licence through the state lookup before routing the application. A licence that has expired may not be used to pull a permit.",
        keywords: "contractor license number owner authorization intake verification",
      },
    ],
  },
  {
    codeRef: "AR-2.1",
    title: "Address consistency across documents",
    category: "administrative",
    authorityLevel: "administrative_rule",
    sourceUrl: "https://example.gov/cedarbrook/rules/AR-2.1",
    sourceName: "Cedarbrook Administrative Rules (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional administrative rule.",
    sections: [
      {
        sectionNo: "AR-2.1",
        heading: "Consistent project address",
        text:
          "The project address on the application must match the address shown in the title block of every drawing sheet. Where a parcel has more than one address, the address assigned by the county assessor controls. Staff must resolve address discrepancies before plan review is complete.",
        keywords: "project address title block consistency parcel county assessor",
      },
    ],
  },
  {
    codeRef: "AR-4.2",
    title: "Sheet numbering",
    category: "administrative",
    authorityLevel: "administrative_rule",
    sourceUrl: "https://example.gov/cedarbrook/rules/AR-4.2",
    sourceName: "Cedarbrook Administrative Rules (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional administrative rule.",
    sections: [
      {
        sectionNo: "AR-4.2",
        heading: "Drawing sheet identification",
        text:
          "Every drawing sheet must carry a unique sheet number in the title block. Sheet numbers must remain stable across revisions so that review comments can reference a specific sheet. Unnumbered sheets are returned to the applicant without review.",
        keywords: "sheet number title block revisions comments",
      },
    ],
  },
  {
    codeRef: "AR-4.5",
    title: "Revision currency",
    category: "administrative",
    authorityLevel: "administrative_rule",
    sourceUrl: "https://example.gov/cedarbrook/rules/AR-4.5",
    sourceName: "Cedarbrook Administrative Rules (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional administrative rule.",
    sections: [
      {
        sectionNo: "AR-4.5",
        heading: "Current drawings required",
        text:
          "Submitted drawings must reflect the current design and carry a revision date within the previous 12 months. Where a permit has been dormant for more than 180 days, staff must confirm that the drawings still match the proposed scope before resuming review.",
        keywords: "revision date current drawings 12 months dormant 180 days",
      },
    ],
  },
  {
    codeRef: "CMC 20.04.020",
    title: "Administrative appeals",
    category: "administrative",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/20.04.020",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional demonstration text.",
    sections: [
      {
        sectionNo: "20.04.020",
        heading: "Appeal of a permit decision",
        text:
          "An applicant may appeal a denial or a correction notice within 21 calendar days of the decision. The appeal must state the specific determination being appealed and the relief requested. Filing an appeal stays further processing until the hearing examiner issues a decision.",
        keywords: "appeal denial correction notice 21 days hearing examiner",
      },
    ],
  },
  {
    codeRef: "CMC 20.06.010",
    title: "Records retention",
    category: "administrative",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/20.06.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "approved",
    version: 1,
    notes: "Fictional retention schedule used by the settings screen.",
    sections: [
      {
        sectionNo: "20.06.010",
        heading: "Retention of permit records",
        text:
          "Permit records, including all drawing revisions and inspection results, must be retained for the life of the structure. Records subject to a public records request or legal hold may not be destroyed until the hold is released in writing. Retention schedules are published annually.",
        keywords: "retention permit records life of structure legal hold public records",
      },
    ],
  },
  {
    codeRef: "CMC 16.52.010",
    title: "Expiration of approvals",
    category: "administrative",
    authorityLevel: "code",
    sourceUrl: "https://example.gov/cedarbrook/code/16.52.010",
    sourceName: "Cedarbrook Municipal Code (fictional)",
    effectiveFrom: "2024-01-01",
    status: "superseded",
    version: 1,
    notes:
      "Superseded version retained to demonstrate effective-date handling: the evidence validator must not cite this edition for current applications.",
    sections: [
      {
        sectionNo: "16.52.010",
        heading: "Expiration of approvals (superseded)",
        text:
          "An approval expires 180 days after issuance unless construction has commenced. This section was superseded by the 2026 amendment extending the period to 365 days and is retained for historical applications only.",
        keywords: "expiration approval 180 days construction commencement superseded",
      },
    ],
  },
];

/** Maps each deterministic rule to the section that authorises it. */
export const RULE_SECTION_MAP: Record<string, string> = {
  "DOC-SITE-PLAN": "16.20.020(A)",
  "DOC-FLOOR-PLAN": "16.20.020(B)",
  "DOC-ENERGY-FORM": "16.24.010",
  "DOC-SHEET-NUMBER": "AR-4.2",
  "DOC-ADDRESS-MATCH": "AR-2.1",
  "ZONE-FRONT-SETBACK": "18.14.030(A)",
  "ZONE-SIDE-SETBACK": "18.14.030(B)",
  "ZONE-REAR-SETBACK": "18.14.030(C)",
  "ZONE-HEIGHT": "18.14.040(A)",
  "ZONE-FLOOR-COUNT": "18.14.040(B)",
  "ZONE-LOT-COVERAGE": "18.14.050",
  "ADU-MAX-SIZE": "18.22.030",
  "ADMIN-VALUATION": "16.12.030",
  "ADMIN-CONTRACTOR-LICENSE": "AR-1.6",
  "DOC-REVISION-CURRENT": "AR-4.5",
  "ENERGY-CODE-EDITION": "16.24.020",
};
