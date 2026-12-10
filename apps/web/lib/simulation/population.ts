import type { DocumentCategory } from "@civiclayer/contracts";
import { SEED_PERMIT_TYPES } from "../seed/catalog";

/**
 * Deterministic synthetic municipal population.
 *
 * The generator is pure: the same seed, application count, and `asOf` date
 * always produce the same applicants, properties, applications, and document
 * plans. It creates intents only. The simulation runner sends those intents
 * through the real application, document, review, correction, and inspection
 * services.
 *
 * All people, addresses, and drawings are fictional. No generated record may be
 * presented as a real application.
 */

export const SIMULATION_SCENARIOS = [
  "complete",
  "missing_document",
  "wrong_document_type",
  "conflicting_information",
  "multiple_corrections",
  "multiple_departments",
  "processing_failure",
  "reviewer_reassignment",
  "withdrawn",
] as const;

export type SimulationScenario = (typeof SIMULATION_SCENARIOS)[number];

/**
 * Exact 100-application mix. The runner repeats this cycle, so 100 and 2,000
 * applications get the same proportions rather than a random drift.
 */
const SCENARIO_CYCLE: SimulationScenario[] = [
  ...Array<SimulationScenario>(40).fill("complete"),
  ...Array<SimulationScenario>(12).fill("missing_document"),
  ...Array<SimulationScenario>(10).fill("wrong_document_type"),
  ...Array<SimulationScenario>(12).fill("conflicting_information"),
  ...Array<SimulationScenario>(8).fill("multiple_corrections"),
  ...Array<SimulationScenario>(6).fill("multiple_departments"),
  ...Array<SimulationScenario>(5).fill("processing_failure"),
  ...Array<SimulationScenario>(4).fill("reviewer_reassignment"),
  ...Array<SimulationScenario>(3).fill("withdrawn"),
];

export const PERMIT_CODES = ["SFR", "RALT", "ADU", "DECK", "COM"] as const;
export type SimulatedPermitCode = (typeof PERMIT_CODES)[number];

export interface PopulationApplicant {
  name: string;
  email: string;
  phone: string;
  relationship: "owner" | "contractor" | "agent" | "architect";
  company: string | null;
  isReturning: boolean;
}

export interface PopulationProperty {
  addressLine1: string;
  city: string;
  postalCode: string;
  parcelId: string;
  zoning: "R-1" | "R-2" | "MU";
  lotAreaSqft: number;
  latitude: number;
  longitude: number;
}

export interface PopulationDrawing {
  footprintSqft: number;
  proposedAreaSqft: number;
  heightFt: number;
  stories: number;
  frontSetbackFt: number;
  northSetbackFt: number;
  southSetbackFt: number;
  rearSetbackFt: number;
  aduAreaSqft: number | null;
  revisionDate: string;
  staleRevisionDate: string;
}

export interface PopulationApplication {
  index: number;
  scenario: SimulationScenario;
  permitCode: SimulatedPermitCode;
  applicant: PopulationApplicant;
  property: PopulationProperty;
  description: string;
  valuationCents: number;
  answers: Record<string, string | number>;
  drawing: PopulationDrawing;
  requiredCategories: DocumentCategory[];
  /** A required slot is filled with the wrong file, so the classifier files it elsewhere. */
  wrongFileFor: { required: DocumentCategory; fileFrom: DocumentCategory } | null;
  /** Not uploaded on the first attempt. */
  omitCategory: DocumentCategory | null;
  /** Uploaded with bytes that pass the signature check but fail extraction. */
  corruptCategory: DocumentCategory | null;
  /** Declared area differs from the drawing, then the revision matches it. */
  declaredAreaMismatch: boolean;
  /** The first correction response includes a stale floor plan. */
  staleRevisionAfterCorrection: boolean;
  /** Two staff assignments in different departments. */
  multiDepartment: boolean;
  /** The permit is reassigned between two reviewers. */
  reassignReviewer: boolean;
  /** The applicant withdraws after review starts. */
  withdraw: boolean;
}

export interface Population {
  seed: number;
  requested: number;
  asOf: string;
  applications: PopulationApplication[];
  scenarioCounts: Record<SimulationScenario, number>;
}

export interface PopulationOptions {
  applications: number;
  seed?: number;
  /** ISO date used to age drawing revisions. Defaults to the current date. */
  asOf?: Date;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

const FIRST_NAMES = [
  "Avery", "Blake", "Casey", "Drew", "Emerson", "Finley", "Gray", "Harper", "Indigo", "Jules",
  "Kai", "Lane", "Marlow", "Noor", "Oakley", "Parker", "Quinn", "Reese", "Sage", "Tatum",
];

const LAST_NAMES = [
  "Abbott", "Brennan", "Castillo", "Dawson", "Ellis", "Fischer", "Gonzales", "Hughes", "Iverson", "Jensen",
  "Keller", "Larsen", "Mercer", "Nakamura", "Ortega", "Patel", "Quinlan", "Rossi", "Sullivan", "Turner",
];

const STREETS = [
  "Cedar Avenue", "Alder Street", "Birch Lane", "Douglas Way", "Fir Court",
  "Hemlock Drive", "Juniper Place", "Larch Street", "Maple Avenue", "Pinecrest Road",
  "Spruce Street", "Willow Bend",
];

const ZONING: PopulationProperty["zoning"][] = ["R-1", "R-1", "R-1", "R-2", "MU"];
const RELATIONSHIPS: PopulationApplicant["relationship"][] = ["owner", "owner", "contractor", "agent", "architect"];
const COMPANIES = ["Northline Build", "Osei Design Studio", "Cedar & Stone", "Haddad Architecture", "Rahman Development"];

const PERMIT_TYPE_BY_CODE = new Map(SEED_PERMIT_TYPES.map((type) => [type.code, type]));

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function daysBefore(date: Date, days: number): string {
  return isoDate(new Date(date.getTime() - days * 86_400_000));
}

function applicantFor(index: number, random: () => number): PopulationApplicant {
  const first = FIRST_NAMES[index % FIRST_NAMES.length] ?? "Avery";
  const last = LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length] ?? "Abbott";
  const relationship = RELATIONSHIPS[Math.floor(random() * RELATIONSHIPS.length)] ?? "owner";
  const company =
    relationship === "contractor" || relationship === "architect" || relationship === "agent"
      ? COMPANIES[index % COMPANIES.length] ?? null
      : null;
  return {
    name: `${first} ${last}`,
    email: `sim.${index}.${first.toLowerCase()}.${last.toLowerCase()}@cedarbrook.test`,
    phone: `(206) 555-${String(1000 + (index % 8999)).slice(0, 4)}`,
    relationship,
    company,
    isReturning: false,
  };
}

function propertyFor(index: number): PopulationProperty {
  const street = STREETS[index % STREETS.length] ?? "Cedar Avenue";
  const zoning = ZONING[index % ZONING.length] ?? "R-1";
  return {
    addressLine1: `${1200 + index * 6} ${street}`,
    city: "Cedarbrook",
    postalCode: index % 2 === 0 ? "98052" : "98053",
    parcelId: `SIM-${String(index + 1).padStart(5, "0")}`,
    zoning,
    lotAreaSqft: 5800 + ((index * 137) % 5200),
    latitude: Number((47.66 + (index % 400) * 0.00005).toFixed(5)),
    longitude: Number((-122.14 + (index % 300) * 0.00006).toFixed(5)),
  };
}

function descriptionFor(code: SimulatedPermitCode): string {
  switch (code) {
    case "SFR":
      return "New two-storey single-family residence with an attached garage and a covered front porch.";
    case "ADU":
      return "Detached accessory dwelling unit at the rear of the lot with a kitchen, bath, and sleeping loft.";
    case "COM":
      return "Tenant improvement for a ground-floor cafe with new partitions, a service counter, and an accessible restroom.";
    case "DECK":
      return "New 320 square foot deck attached to the rear of the existing dwelling with stairs to grade.";
    default:
      return "Interior remodel of the kitchen and bath, a new window in the north wall, and upgraded insulation.";
  }
}

/**
 * Build one deterministic application. `scenario` and `permitCode` are supplied
 * by the caller so the mix stays fixed across population sizes.
 */
export function buildApplication(input: {
  index: number;
  scenario: SimulationScenario;
  permitCode: SimulatedPermitCode;
  applicant: PopulationApplicant;
  random: () => number;
  asOf: Date;
}): PopulationApplication {
  const { index, scenario, permitCode, applicant, random, asOf } = input;
  const permitType = PERMIT_TYPE_BY_CODE.get(permitCode);
  if (!permitType) throw new Error(`Unknown permit type code: ${permitCode}`);
  const property = propertyFor(index);
  const stories = permitCode === "COM" ? 1 : 2;
  const proposedAreaSqft =
    permitCode === "ADU" ? 680 + (index % 9) * 20 : permitCode === "DECK" ? 320 : 2200 + (index % 13) * 45;
  const heightFt = permitCode === "COM" ? 22 : 24 + (index % 4);
  const drawing: PopulationDrawing = {
    footprintSqft: Math.round(property.lotAreaSqft * 0.34),
    proposedAreaSqft,
    heightFt,
    stories,
    frontSetbackFt: 18,
    northSetbackFt: 6,
    southSetbackFt: 7,
    rearSetbackFt: 20,
    aduAreaSqft: permitCode === "ADU" ? proposedAreaSqft : null,
    // The multiple-correction scenario starts with an out-of-date revision, so
    // the first review has a cited, evidence-backed finding to correct.
    revisionDate: daysBefore(asOf, scenario === "multiple_corrections" ? 420 : 30),
    staleRevisionDate: daysBefore(asOf, 420),
  };
  const declaredAreaMismatch = scenario === "conflicting_information";
  const declaredArea = declaredAreaMismatch ? proposedAreaSqft + 600 : proposedAreaSqft;

  const answers: Record<string, string | number> = {
    relationship: applicant.relationship,
    proposed_use:
      permitCode === "COM"
        ? "Commercial tenant improvement"
        : permitCode === "ADU"
          ? "Accessory dwelling"
          : permitCode === "DECK"
            ? "Deck / accessory structure"
            : permitCode === "SFR"
              ? "Single-family dwelling"
              : "Alteration",
    stories,
    lot_area_sqft: property.lotAreaSqft,
  };
  if (applicant.relationship === "contractor") answers.contractor_license = `CCB-${500000 + (index % 400000)}`;
  if (permitCode === "SFR" || permitCode === "RALT" || permitCode === "COM") {
    answers.proposed_building_area_sqft = declaredArea;
    answers.front_setback_ft = drawing.frontSetbackFt;
  }
  if (permitCode !== "DECK") {
    answers.building_height_ft = heightFt;
  }
  if (permitCode === "SFR") answers.bedrooms = 3 + (index % 2);
  if (permitCode === "ADU") answers.adu_area_sqft = proposedAreaSqft;
  if (permitCode === "COM") answers.occupant_load = 40 + (index % 30);

  const requiredCategories = permitType.requiredDocuments;
  const omitCategory =
    scenario === "missing_document"
      ? requiredCategories.find((category) => category === "energy_documentation" || category === "structural_drawing") ?? null
      : null;
  const wrongFileFor = (() => {
    if (scenario !== "wrong_document_type") return null;
    const required =
      requiredCategories.find((category) => category === "energy_documentation") ??
      requiredCategories.find((category) => category === "structural_drawing") ??
      requiredCategories[1] ??
      requiredCategories[0];
    if (!required) return null;
    const fileFrom: DocumentCategory = required === "floor_plan" ? "site_plan" : "floor_plan";
    return { required, fileFrom };
  })();

  return {
    index,
    scenario,
    permitCode,
    applicant,
    property,
    description: descriptionFor(permitCode),
    valuationCents: Math.max(120_000, (permitCode === "COM" ? 180_000 : 42_000) + (index % 60) * 3_500) * 100,
    answers,
    drawing,
    requiredCategories,
    wrongFileFor,
    omitCategory,
    corruptCategory: scenario === "processing_failure" ? "site_plan" : null,
    declaredAreaMismatch,
    staleRevisionAfterCorrection: scenario === "multiple_corrections",
    multiDepartment: scenario === "multiple_departments",
    reassignReviewer: scenario === "reviewer_reassignment" || scenario === "multiple_departments",
    withdraw: scenario === "withdrawn",
  };
}

export function generatePopulation(options: PopulationOptions): Population {
  const requested = Math.max(1, Math.trunc(options.applications));
  const seed = options.seed ?? 20261210;
  const asOf = options.asOf ?? new Date();
  const random = mulberry32(seed);
  const cycle = shuffle(SCENARIO_CYCLE, random);
  const applications: PopulationApplication[] = [];
  const scenarioCounts = Object.fromEntries(SIMULATION_SCENARIOS.map((scenario) => [scenario, 0])) as Record<
    SimulationScenario,
    number
  >;

  for (let index = 0; index < requested; index += 1) {
    const scenario = cycle[index % cycle.length] ?? "complete";
    const permitCode = PERMIT_CODES[index % PERMIT_CODES.length] ?? "SFR";
    // Every tenth application in a run is a returning applicant from five
    // applications earlier, so the population exercises account reuse.
    const returning = index >= 5 && index % 10 < 3 ? applications[index - 5]?.applicant : undefined;
    const applicant = returning ? { ...returning, isReturning: true } : applicantFor(index, random);
    const application = buildApplication({ index, scenario, permitCode, applicant, random, asOf });
    applications.push(application);
    scenarioCounts[scenario] += 1;
  }

  return {
    seed,
    requested,
    asOf: asOf.toISOString(),
    applications,
    scenarioCounts,
  };
}
