import type { ComplianceRule } from "./types";

/**
 * A rule library is data: municipalities configure limits and citations, and
 * the evaluator never changes. These defaults model a fictional single-family
 * residential district ("R-1") in the fictional City of Cedarbrook.
 *
 * NOT REAL LAW. See fixtures/regulations/cedarbrook.
 */
export interface RuleLimits {
  frontSetbackFt: number;
  sideSetbackFt: number;
  rearSetbackFt: number;
  maxHeightFt: number;
  maxLotCoverage: number;
  maxFloors: number;
  maxAduSqft: number;
  maxRevisionAgeDays: number;
  minValuationCents: number;
  adoptedEnergyCode: string;
}

export const DEFAULT_LIMITS: RuleLimits = {
  frontSetbackFt: 10,
  sideSetbackFt: 5,
  rearSetbackFt: 15,
  maxHeightFt: 30,
  maxLotCoverage: 0.45,
  maxFloors: 2,
  maxAduSqft: 1000,
  maxRevisionAgeDays: 365,
  minValuationCents: 100_000,
  adoptedEnergyCode: "2021 Cedarbrook Energy Code",
};

export function buildRuleLibrary(limits: RuleLimits = DEFAULT_LIMITS): ComplianceRule[] {
  const residential = { fact: "project.zoning", op: "in" as const, value: ["R-1", "R-2", "R-3", "MU"] };

  return [
    {
      key: "DOC-SITE-PLAN",
      name: "Site plan submitted",
      description: "A legible site plan is required for any project that adds or alters structures.",
      category: "documentation",
      severity: "high",
      requirementKey: "required_site_plan",
      citationHint: "Cedarbrook Municipal Code 16.20.020(A)",
      version: 1,
      logic: {
        requires: ["docs.has_site_plan"],
        all: [{ fact: "docs.has_site_plan", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "A site plan is included in the submission package.",
        failMessage:
          "No site plan was identified. A scaled site plan showing property lines, setbacks, and the proposed footprint is required.",
        reviewerNote: "Classification is performed automatically and should be confirmed at intake.",
      },
    },
    {
      key: "DOC-FLOOR-PLAN",
      name: "Floor plan submitted",
      description: "Floor plans are required to verify use, egress, and room counts.",
      category: "documentation",
      severity: "high",
      requirementKey: "required_floor_plan",
      citationHint: "Cedarbrook Municipal Code 16.20.020(B)",
      version: 1,
      logic: {
        requires: ["docs.has_floor_plan"],
        all: [{ fact: "docs.has_floor_plan", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "A floor plan is included in the submission package.",
        failMessage: "No floor plan was identified in the submission package.",
      },
    },
    {
      key: "DOC-ENERGY-FORM",
      name: "Energy code documentation submitted",
      description: "A completed energy code compliance form is required for conditioned space.",
      category: "energy",
      severity: "medium",
      requirementKey: "required_energy_documentation",
      citationHint: "Cedarbrook Municipal Code 16.24.010",
      version: 1,
      logic: {
        // A deck or other unconditioned structure has no energy compliance form.
        appliesWhen: [
          { fact: "project.permit_type_code", op: "in", value: ["SFR", "RALT", "ADU", "COM"] },
        ],
        requires: ["docs.has_energy_documentation"],
        all: [{ fact: "docs.has_energy_documentation", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "Energy code documentation is present.",
        failMessage:
          "No energy code compliance documentation was identified. Provide the completed compliance form for the adopted code edition.",
      },
    },
    {
      key: "DOC-SHEET-NUMBER",
      name: "Drawing sheets are numbered",
      description: "Every plan sheet must carry a sheet number for review references.",
      category: "documentation",
      severity: "low",
      requirementKey: "sheet_number_present",
      citationHint: "Cedarbrook Administrative Rule AR-4.2",
      version: 1,
      logic: {
        requires: ["docs.sheet_numbers_present"],
        all: [{ fact: "docs.sheet_numbers_present", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "Drawing sheets carry sheet numbers.",
        failMessage: "One or more drawing sheets are missing a sheet number in the title block.",
      },
    },
    {
      key: "DOC-ADDRESS-MATCH",
      name: "Project address matches plans",
      description: "The address in the application must match the address on the title block.",
      category: "administrative",
      severity: "medium",
      requirementKey: "address_match",
      citationHint: "Cedarbrook Administrative Rule AR-2.1",
      version: 1,
      logic: {
        requires: ["docs.address_match"],
        all: [{ fact: "docs.address_match", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "The address on the plans matches the application address.",
        failMessage:
          "The address shown on the title block does not match the application address. Confirm which address is correct and revise the drawing title block.",
      },
    },
    {
      key: "ZONE-FRONT-SETBACK",
      name: "Front setback",
      description: `Structures must be set back at least ${limits.frontSetbackFt} ft from the front property line.`,
      category: "zoning",
      severity: "high",
      requirementKey: "front_setback",
      citationHint: "Cedarbrook Municipal Code 18.14.030(A)",
      params: { min: limits.frontSetbackFt },
      version: 1,
      logic: {
        appliesWhen: [residential],
        requires: ["doc.front_setback_ft"],
        all: [{ fact: "doc.front_setback_ft", op: "gte", value: limits.frontSetbackFt, label: "Front setback" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `The front setback of {doc.front_setback_ft} meets the ${limits.frontSetbackFt} ft minimum.`,
        failMessage: `The front setback of {doc.front_setback_ft} is less than the ${limits.frontSetbackFt} ft minimum required in the R-1 district.`,
        missingMessage:
          "The front setback could not be determined from the submitted drawings. Dimension the front setback from the property line.",
      },
    },
    {
      key: "ZONE-SIDE-SETBACK",
      name: "Side setback",
      description: `Structures must be set back at least ${limits.sideSetbackFt} ft from each interior side property line.`,
      category: "zoning",
      severity: "high",
      requirementKey: "side_setback",
      citationHint: "Cedarbrook Municipal Code 18.14.030(B)",
      params: { min: limits.sideSetbackFt },
      version: 1,
      logic: {
        appliesWhen: [residential],
        requires: ["doc.side_setback_north_ft", "doc.side_setback_south_ft"],
        all: [
          { fact: "doc.side_setback_north_ft", op: "gte", value: limits.sideSetbackFt, label: "North side setback" },
          { fact: "doc.side_setback_south_ft", op: "gte", value: limits.sideSetbackFt, label: "South side setback" },
        ],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `Both side setbacks meet the ${limits.sideSetbackFt} ft minimum.`,
        failMessage: `At least one side setback is below the ${limits.sideSetbackFt} ft minimum (north {doc.side_setback_north_ft}, south {doc.side_setback_south_ft}).`,
      },
    },
    {
      key: "ZONE-REAR-SETBACK",
      name: "Rear setback",
      description: `Structures must be set back at least ${limits.rearSetbackFt} ft from the rear property line.`,
      category: "zoning",
      severity: "high",
      requirementKey: "rear_setback",
      citationHint: "Cedarbrook Municipal Code 18.14.030(C)",
      params: { min: limits.rearSetbackFt },
      version: 1,
      logic: {
        appliesWhen: [residential],
        requires: ["doc.rear_setback_ft"],
        all: [{ fact: "doc.rear_setback_ft", op: "gte", value: limits.rearSetbackFt, label: "Rear setback" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `The rear setback of {doc.rear_setback_ft} meets the ${limits.rearSetbackFt} ft minimum.`,
        failMessage: `The rear setback of {doc.rear_setback_ft} is less than the ${limits.rearSetbackFt} ft minimum.`,
      },
    },
    {
      key: "ZONE-HEIGHT",
      name: "Maximum building height",
      description: `Structures may not exceed ${limits.maxHeightFt} ft in height.`,
      category: "zoning",
      severity: "high",
      requirementKey: "max_height",
      citationHint: "Cedarbrook Municipal Code 18.14.040",
      params: { max: limits.maxHeightFt },
      version: 1,
      logic: {
        appliesWhen: [residential],
        requires: ["doc.building_height_ft"],
        all: [{ fact: "doc.building_height_ft", op: "lte", value: limits.maxHeightFt, label: "Building height" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `The stated height of {doc.building_height_ft} is within the ${limits.maxHeightFt} ft limit.`,
        failMessage: `The stated height of {doc.building_height_ft} exceeds the ${limits.maxHeightFt} ft limit.`,
        missingMessage: "The building height could not be read from the drawings.",
      },
    },
    {
      key: "ZONE-LOT-COVERAGE",
      name: "Lot coverage",
      description: `Total building footprint may not exceed ${Math.round(limits.maxLotCoverage * 100)}% of the lot area.`,
      category: "zoning",
      severity: "medium",
      requirementKey: "lot_coverage",
      citationHint: "Cedarbrook Municipal Code 18.14.050",
      params: { max: Math.round(limits.maxLotCoverage * 100) },
      version: 1,
      logic: {
        appliesWhen: [residential],
        requires: ["calc.lot_coverage_pct"],
        all: [
          {
            fact: "calc.lot_coverage_pct",
            op: "lte",
            value: Math.round(limits.maxLotCoverage * 100),
            label: "Lot coverage (%)",
          },
        ],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `Lot coverage of {calc.lot_coverage_pct}% is within the ${Math.round(limits.maxLotCoverage * 100)}% limit.`,
        failMessage: `Lot coverage of {calc.lot_coverage_pct}% exceeds the ${Math.round(limits.maxLotCoverage * 100)}% limit.`,
        missingMessage:
          "Lot coverage could not be calculated because the building footprint or lot area is missing from the drawings.",
      },
    },
    {
      key: "ZONE-FLOOR-COUNT",
      name: "Story limit",
      description: `Structures may not exceed ${limits.maxFloors} stories.`,
      category: "zoning",
      severity: "medium",
      requirementKey: "max_stories",
      citationHint: "Cedarbrook Municipal Code 18.14.040(B)",
      params: { max: limits.maxFloors },
      version: 1,
      logic: {
        appliesWhen: [residential],
        requires: ["doc.floor_count"],
        all: [{ fact: "doc.floor_count", op: "lte", value: limits.maxFloors, label: "Stories" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `The project has {doc.floor_count} stories, within the ${limits.maxFloors}-story limit.`,
        failMessage: `The project has {doc.floor_count} stories, exceeding the ${limits.maxFloors}-story limit.`,
      },
    },
    {
      key: "ADU-MAX-SIZE",
      name: "Accessory dwelling unit size",
      description: `An ADU may not exceed ${limits.maxAduSqft} sq ft of gross floor area.`,
      category: "zoning",
      severity: "medium",
      requirementKey: "adu_size",
      citationHint: "Cedarbrook Municipal Code 18.22.030",
      params: { max: limits.maxAduSqft },
      version: 1,
      logic: {
        appliesWhen: [{ fact: "project.permit_type_code", op: "eq", value: "ADU" }],
        requires: ["doc.adu_area_sqft"],
        all: [{ fact: "doc.adu_area_sqft", op: "lte", value: limits.maxAduSqft, label: "ADU floor area" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: `The ADU floor area of {doc.adu_area_sqft} is within the ${limits.maxAduSqft} sq ft limit.`,
        failMessage: `The ADU floor area of {doc.adu_area_sqft} exceeds the ${limits.maxAduSqft} sq ft limit.`,
      },
    },
    {
      key: "ADMIN-VALUATION",
      name: "Project valuation stated",
      description: "A good-faith construction valuation is required to calculate fees.",
      category: "administrative",
      severity: "low",
      requirementKey: "valuation_stated",
      citationHint: "Cedarbrook Municipal Code 16.12.030",
      params: { min_cents: limits.minValuationCents },
      version: 1,
      logic: {
        requires: ["project.valuation_cents"],
        all: [
          { fact: "project.valuation_cents", op: "gte", value: limits.minValuationCents, label: "Declared valuation" },
        ],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "A construction valuation is declared.",
        failMessage:
          "The declared construction valuation is missing or implausibly low for the scope described. Fee calculation requires a good-faith valuation.",
      },
    },
    {
      key: "ADMIN-CONTRACTOR-LICENSE",
      name: "Contractor licence on file",
      description: "When a contractor applies on behalf of an owner, a state contractor licence number is required.",
      category: "administrative",
      severity: "medium",
      requirementKey: "contractor_license",
      citationHint: "Cedarbrook Administrative Rule AR-1.6",
      version: 1,
      logic: {
        appliesWhen: [{ fact: "applicant.relationship", op: "eq", value: "contractor" }],
        requires: ["applicant.contractor_license"],
        all: [{ fact: "applicant.contractor_license", op: "exists" }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "A contractor licence number is on file.",
        failMessage: "The applicant identified as a contractor but no licence number was provided.",
      },
    },
    {
      key: "DOC-REVISION-CURRENT",
      name: "Drawing revisions are current",
      description: `Plan revisions older than ${limits.maxRevisionAgeDays} days must be reissued.`,
      category: "documentation",
      severity: "low",
      requirementKey: "revision_current",
      citationHint: "Cedarbrook Administrative Rule AR-4.5",
      params: { max_days: limits.maxRevisionAgeDays },
      version: 1,
      logic: {
        requires: ["doc.revision_age_days"],
        all: [
          { fact: "doc.revision_age_days", op: "lte", value: limits.maxRevisionAgeDays, label: "Revision age (days)" },
        ],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "The drawing revision date is current.",
        failMessage: `The drawings were revised more than ${limits.maxRevisionAgeDays} days ago. Confirm the submitted set is the current revision.`,
      },
    },
    {
      key: "ENERGY-CODE-EDITION",
      name: "Adopted energy code edition",
      description: `Energy documentation must reference the ${limits.adoptedEnergyCode}.`,
      category: "energy",
      severity: "medium",
      requirementKey: "energy_code_edition",
      citationHint: "Cedarbrook Municipal Code 16.24.020",
      version: 1,
      logic: {
        requires: ["doc.energy_code_edition"],
        all: [
          { fact: "doc.energy_code_edition", op: "contains", value: limits.adoptedEnergyCode, label: "Energy code edition" },
        ],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "potential_noncompliance",
        passMessage: "The energy documentation references the adopted code edition.",
        failMessage: `The energy documentation references an edition other than the adopted ${limits.adoptedEnergyCode}.`,
      },
    },
  ];
}

/** Facts the pipeline can derive without a language model. */
export const DERIVED_FACT_KEYS = ["calc.lot_coverage_pct", "docs.sheet_numbers_present", "docs.address_match"] as const;
