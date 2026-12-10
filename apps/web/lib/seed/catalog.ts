import type { DocumentCategory, Role } from "@civiclayer/contracts";

/** Seed catalog for the fictional City of Cedarbrook. All data is synthetic. */

export const DEMO_ORG_ID = "org_cedarbrook";
export const DEMO_MUNICIPALITY_ID = "muni_cedarbrook";
export const DEMO_MUNICIPALITY_NAME = "City of Cedarbrook";
export const DEMO_MUNICIPALITY_SLUG = "cedarbrook";
export const DEMO_STATE = "WA";
export const DEMO_DATA_NOTICE =
  "Fictional demonstration data. Cedarbrook is not a real jurisdiction; all addresses, people, regulations, and drawings are synthetic.";

export interface SeedUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  departmentCode?: string;
  photoTone?: string;
}

export const SEED_STAFF: SeedUser[] = [
  {
    id: "user_admin",
    name: "Dana Whitfield",
    email: "dana.whitfield@cedarbrook.gov",
    role: "municipality_admin",
    title: "Building Official",
    departmentCode: "BLD",
    photoTone: "brand",
  },
  {
    id: "user_manager",
    name: "Marcus Lee",
    email: "marcus.lee@cedarbrook.gov",
    role: "department_manager",
    title: "Development Services Manager",
    departmentCode: "BLD",
    photoTone: "info",
  },
  {
    id: "user_reviewer",
    name: "Priya Raman",
    email: "priya.raman@cedarbrook.gov",
    role: "plan_reviewer",
    title: "Senior Plans Examiner",
    departmentCode: "BLD",
    photoTone: "success",
  },
  {
    id: "user_reviewer2",
    name: "Jonah Feld",
    email: "jonah.feld@cedarbrook.gov",
    role: "plan_reviewer",
    title: "Zoning Planner",
    departmentCode: "PLN",
    photoTone: "warning",
  },
  {
    id: "user_tech",
    name: "Tasha Brooks",
    email: "tasha.brooks@cedarbrook.gov",
    role: "permit_technician",
    title: "Permit Technician",
    departmentCode: "BLD",
    photoTone: "brand",
  },
  {
    id: "user_tech2",
    name: "Owen Kim",
    email: "owen.kim@cedarbrook.gov",
    role: "permit_technician",
    title: "Intake Specialist",
    departmentCode: "BLD",
    photoTone: "info",
  },
  {
    id: "user_inspector",
    name: "Elena Ortiz",
    email: "elena.ortiz@cedarbrook.gov",
    role: "inspector",
    title: "Combination Inspector",
    departmentCode: "BLD",
    photoTone: "success",
  },
  {
    id: "user_auditor",
    name: "Ruth Alvarez",
    email: "ruth.alvarez@cedarbrook.gov",
    role: "auditor",
    title: "Records Auditor",
    departmentCode: "CLK",
    photoTone: "neutral",
  },
];

export interface SeedApplicant {
  id: string;
  name: string;
  email: string;
  phone: string;
  company?: string;
  relationship: "owner" | "contractor" | "agent" | "architect";
}

export const SEED_APPLICANTS: SeedApplicant[] = [
  { id: "user_applicant", name: "Jordan Reyes", email: "jordan.reyes@example.com", phone: "(206) 555-0142", relationship: "owner" },
  { id: "user_app2", name: "Amara Osei", email: "amara.osei@example.com", phone: "(206) 555-0188", company: "Osei Design Studio", relationship: "architect" },
  { id: "user_app3", name: "Ben Takeda", email: "ben.takeda@example.com", phone: "(425) 555-0119", company: "Takeda Build", relationship: "contractor" },
  { id: "user_app4", name: "Carla Mendoza", email: "carla.mendoza@example.com", phone: "(425) 555-0164", relationship: "owner" },
  { id: "user_app5", name: "Devon Price", email: "devon.price@example.com", phone: "(206) 555-0170", company: "Northline Construction", relationship: "contractor" },
  { id: "user_app6", name: "Elena Petrova", email: "elena.petrova@example.com", phone: "(206) 555-0126", relationship: "owner" },
  { id: "user_app7", name: "Farah Haddad", email: "farah.haddad@example.com", phone: "(425) 555-0193", company: "Haddad Architecture", relationship: "architect" },
  { id: "user_app8", name: "Gabe Winslow", email: "gabe.winslow@example.com", phone: "(206) 555-0151", relationship: "owner" },
  { id: "user_app9", name: "Hana Sato", email: "hana.sato@example.com", phone: "(425) 555-0107", relationship: "owner" },
  { id: "user_app10", name: "Ibrahim Yusuf", email: "ibrahim.yusuf@example.com", phone: "(206) 555-0135", company: "Cedar & Stone Builders", relationship: "contractor" },
  { id: "user_app11", name: "Jasmine Cole", email: "jasmine.cole@example.com", phone: "(206) 555-0182", relationship: "owner" },
  { id: "user_app12", name: "Kenji Mori", email: "kenji.mori@example.com", phone: "(425) 555-0176", relationship: "owner" },
  { id: "user_app13", name: "Lena Fischer", email: "lena.fischer@example.com", phone: "(206) 555-0148", company: "Fischer Engineering", relationship: "agent" },
  { id: "user_app14", name: "Marcus Bell", email: "marcus.bell@example.com", phone: "(425) 555-0123", relationship: "owner" },
  { id: "user_app15", name: "Nadia Rahman", email: "nadia.rahman@example.com", phone: "(206) 555-0159", company: "Rahman Development", relationship: "contractor" },
  { id: "user_app16", name: "Omar Silva", email: "omar.silva@example.com", phone: "(425) 555-0131", relationship: "owner" },
  { id: "user_app17", name: "Priyanka Desai", email: "priyanka.desai@example.com", phone: "(206) 555-0195", relationship: "owner" },
  { id: "user_app18", name: "Quentin Hale", email: "quentin.hale@example.com", phone: "(425) 555-0168", company: "Hale & Co", relationship: "contractor" },
  { id: "user_app19", name: "Rosa Aquino", email: "rosa.aquino@example.com", phone: "(206) 555-0114", relationship: "owner" },
  { id: "user_app20", name: "Sven Lindqvist", email: "sven.lindqvist@example.com", phone: "(425) 555-0140", company: "Lindqvist Studio", relationship: "architect" },
];

export const SEED_PLATFORM_USER: SeedUser = {
  id: "user_platform",
  name: "Alex Chen",
  email: "alex.chen@civiclayer.example",
  role: "platform_operator",
  title: "Platform Operations",
  photoTone: "neutral",
};

export interface SeedDepartment {
  id: string;
  name: string;
  code: string;
  description: string;
  slaDays: number;
}

export const SEED_DEPARTMENTS: SeedDepartment[] = [
  {
    id: "dept_building",
    name: "Building",
    code: "BLD",
    description: "Structural, life-safety, and building code review and inspections.",
    slaDays: 12,
  },
  {
    id: "dept_planning",
    name: "Planning & Zoning",
    code: "PLN",
    description: "Zoning, setbacks, design standards, and land-use review.",
    slaDays: 10,
  },
  {
    id: "dept_fire",
    name: "Fire & Life Safety",
    code: "FIRE",
    description: "Fire apparatus access, sprinklers, and life-safety review.",
    slaDays: 8,
  },
  {
    id: "dept_pw",
    name: "Public Works",
    code: "PW",
    description: "Stormwater, right-of-way, and utility review.",
    slaDays: 14,
  },
  {
    id: "dept_clerk",
    name: "City Clerk",
    code: "CLK",
    description: "Records, public disclosure, and retention.",
    slaDays: 5,
  },
];

export interface SeedFormField {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "select" | "checkbox";
  required: boolean;
  options?: string[];
  help?: string;
  unit?: string;
  /** Optional administrator-authored condition: this field is required when another answer equals a value. */
  requiredWhen?: { field: string; equals: string };
}

export interface SeedPermitType {
  id: string;
  code: string;
  name: string;
  category: string;
  description: string;
  requiresPlans: boolean;
  requiresZoning: boolean;
  slaDays: number;
  feeCents: number;
  requiredDocuments: DocumentCategory[];
  form: SeedFormField[];
}

const COMMON_FORM: SeedFormField[] = [
  {
    key: "relationship",
    label: "Your relationship to the property",
    type: "select",
    required: true,
    options: ["owner", "contractor", "agent", "architect", "tenant"],
  },
  {
    key: "contractor_license",
    label: "Contractor licence number",
    type: "text",
    required: false,
    help: "Required when a contractor applies on behalf of the owner.",
    requiredWhen: { field: "relationship", equals: "contractor" },
  },
  {
    key: "proposed_use",
    label: "Proposed use",
    type: "select",
    required: true,
    options: ["Single-family dwelling", "Accessory dwelling", "Alteration", "Deck / accessory structure", "Commercial tenant improvement"],
  },
];

export const SEED_PERMIT_TYPES: SeedPermitType[] = [
  {
    id: "ptype_sfr",
    code: "SFR",
    name: "Residential new construction",
    category: "Residential",
    description: "New single-family dwelling, including attached garage.",
    requiresPlans: true,
    requiresZoning: true,
    slaDays: 20,
    feeCents: 248000,
    requiredDocuments: ["site_plan", "floor_plan", "energy_documentation", "structural_drawing"],
    form: [
      ...COMMON_FORM,
      { key: "stories", label: "Number of stories", type: "number", required: true, unit: "stories" },
      { key: "bedrooms", label: "Bedrooms", type: "number", required: true, unit: "rooms" },
      {
        key: "proposed_building_area_sqft",
        label: "Proposed building area",
        type: "number",
        required: true,
        unit: "sq ft",
        help: "Must match the area shown on the floor plan.",
      },
      {
        key: "building_height_ft",
        label: "Overall building height",
        type: "number",
        required: true,
        unit: "ft",
        help: "Measured from average finished grade to the highest roof point.",
      },
      { key: "front_setback_ft", label: "Front setback", type: "number", required: true, unit: "ft" },
      { key: "lot_area_sqft", label: "Lot area", type: "number", required: true, unit: "sq ft" },
    ],
  },
  {
    id: "ptype_ralt",
    code: "RALT",
    name: "Residential alteration",
    category: "Residential",
    description: "Interior or exterior alteration to an existing dwelling.",
    requiresPlans: true,
    requiresZoning: false,
    slaDays: 12,
    feeCents: 46500,
    requiredDocuments: ["site_plan", "floor_plan", "energy_documentation"],
    form: [
      ...COMMON_FORM,
      { key: "stories", label: "Number of stories", type: "number", required: true, unit: "stories" },
      {
        key: "proposed_building_area_sqft",
        label: "Area affected by the alteration",
        type: "number",
        required: true,
        unit: "sq ft",
      },
    ],
  },
  {
    id: "ptype_adu",
    code: "ADU",
    name: "Accessory dwelling unit",
    category: "Residential",
    description: "New attached or detached accessory dwelling unit.",
    requiresPlans: true,
    requiresZoning: true,
    slaDays: 15,
    feeCents: 88000,
    requiredDocuments: ["site_plan", "floor_plan", "energy_documentation"],
    form: [
      ...COMMON_FORM,
      { key: "stories", label: "Number of stories", type: "number", required: true, unit: "stories" },
      {
        key: "adu_area_sqft",
        label: "ADU gross floor area",
        type: "number",
        required: true,
        unit: "sq ft",
        help: "The unit may not exceed 1,000 square feet.",
      },
      { key: "building_height_ft", label: "Overall building height", type: "number", required: true, unit: "ft" },
    ],
  },
  {
    id: "ptype_deck",
    code: "DECK",
    name: "Deck / accessory structure",
    category: "Residential",
    description: "Detached deck, shed, or similar accessory structure.",
    requiresPlans: true,
    requiresZoning: true,
    slaDays: 8,
    feeCents: 19500,
    requiredDocuments: ["site_plan", "structural_drawing"],
    form: [...COMMON_FORM, { key: "front_setback_ft", label: "Front setback", type: "number", required: true, unit: "ft" }],
  },
  {
    id: "ptype_com",
    code: "COM",
    name: "Commercial tenant improvement",
    category: "Commercial",
    description: "Tenant improvement within an existing commercial shell.",
    requiresPlans: true,
    requiresZoning: true,
    slaDays: 30,
    feeCents: 186000,
    requiredDocuments: ["site_plan", "floor_plan", "energy_documentation", "structural_drawing"],
    form: [
      ...COMMON_FORM,
      { key: "stories", label: "Number of stories", type: "number", required: true, unit: "stories" },
      { key: "occupant_load", label: "Proposed occupant load", type: "number", required: true, unit: "people" },
      { key: "proposed_building_area_sqft", label: "Area of work", type: "number", required: true, unit: "sq ft" },
    ],
  },
];

export const SEED_ADDRESSES: { line1: string; city: string; postal: string; parcel: string; zoning: string; lotArea: number; lat: number; lng: number }[] = [
  { line1: "1420 Cedar Avenue", city: "Cedarbrook", postal: "98052", parcel: "042-118-0033", zoning: "R-1", lotArea: 7200, lat: 47.6712, lng: -122.1219 },
  { line1: "1424 Cedar Avenue", city: "Cedarbrook", postal: "98052", parcel: "042-118-0034", zoning: "R-1", lotArea: 6800, lat: 47.6716, lng: -122.1215 },
  { line1: "880 Alder Street", city: "Cedarbrook", postal: "98052", parcel: "042-120-0112", zoning: "R-1", lotArea: 8400, lat: 47.6724, lng: -122.1198 },
  { line1: "912 Alder Street", city: "Cedarbrook", postal: "98052", parcel: "042-120-0113", zoning: "R-1", lotArea: 7950, lat: 47.6727, lng: -122.1194 },
  { line1: "1533 Birch Lane", city: "Cedarbrook", postal: "98052", parcel: "042-122-0047", zoning: "R-2", lotArea: 6200, lat: 47.674, lng: -122.1236 },
  { line1: "1541 Birch Lane", city: "Cedarbrook", postal: "98052", parcel: "042-122-0048", zoning: "R-2", lotArea: 6050, lat: 47.6743, lng: -122.1232 },
  { line1: "2210 Douglas Way", city: "Cedarbrook", postal: "98053", parcel: "042-131-0021", zoning: "R-1", lotArea: 9100, lat: 47.6758, lng: -122.1157 },
  { line1: "2214 Douglas Way", city: "Cedarbrook", postal: "98053", parcel: "042-131-0022", zoning: "R-1", lotArea: 8900, lat: 47.6761, lng: -122.1153 },
  { line1: "705 Fir Court", city: "Cedarbrook", postal: "98052", parcel: "042-140-0068", zoning: "R-1", lotArea: 7650, lat: 47.6701, lng: -122.1174 },
  { line1: "709 Fir Court", city: "Cedarbrook", postal: "98052", parcel: "042-140-0069", zoning: "R-1", lotArea: 7520, lat: 47.6704, lng: -122.117 },
  { line1: "3308 Hemlock Drive", city: "Cedarbrook", postal: "98053", parcel: "042-155-0084", zoning: "MU", lotArea: 12500, lat: 47.6782, lng: -122.1108 },
  { line1: "3312 Hemlock Drive", city: "Cedarbrook", postal: "98053", parcel: "042-155-0085", zoning: "MU", lotArea: 11800, lat: 47.6785, lng: -122.1104 },
  { line1: "1840 Juniper Place", city: "Cedarbrook", postal: "98052", parcel: "042-160-0019", zoning: "R-1", lotArea: 7100, lat: 47.669, lng: -122.125 },
  { line1: "1844 Juniper Place", city: "Cedarbrook", postal: "98052", parcel: "042-160-0020", zoning: "R-1", lotArea: 7000, lat: 47.6693, lng: -122.1246 },
  { line1: "455 Larch Street", city: "Cedarbrook", postal: "98052", parcel: "042-166-0055", zoning: "R-2", lotArea: 5800, lat: 47.6672, lng: -122.1141 },
  { line1: "459 Larch Street", city: "Cedarbrook", postal: "98052", parcel: "042-166-0056", zoning: "R-2", lotArea: 5700, lat: 47.6675, lng: -122.1137 },
  { line1: "2701 Maple Avenue", city: "Cedarbrook", postal: "98053", parcel: "042-171-0090", zoning: "R-1", lotArea: 8800, lat: 47.6801, lng: -122.1183 },
  { line1: "2705 Maple Avenue", city: "Cedarbrook", postal: "98053", parcel: "042-171-0091", zoning: "R-1", lotArea: 8650, lat: 47.6804, lng: -122.1179 },
  { line1: "1180 Pinecrest Road", city: "Cedarbrook", postal: "98052", parcel: "042-178-0038", zoning: "R-1", lotArea: 10400, lat: 47.6733, lng: -122.1271 },
  { line1: "1184 Pinecrest Road", city: "Cedarbrook", postal: "98052", parcel: "042-178-0039", zoning: "R-1", lotArea: 10200, lat: 47.6736, lng: -122.1267 },
  { line1: "640 Spruce Street", city: "Cedarbrook", postal: "98052", parcel: "042-182-0007", zoning: "MU", lotArea: 9600, lat: 47.6682, lng: -122.1213 },
  { line1: "644 Spruce Street", city: "Cedarbrook", postal: "98052", parcel: "042-182-0008", zoning: "MU", lotArea: 9400, lat: 47.6685, lng: -122.1209 },
  { line1: "1955 Willow Bend", city: "Cedarbrook", postal: "98053", parcel: "042-190-0026", zoning: "R-2", lotArea: 6600, lat: 47.6769, lng: -122.1086 },
  { line1: "1959 Willow Bend", city: "Cedarbrook", postal: "98053", parcel: "042-190-0027", zoning: "R-2", lotArea: 6500, lat: 47.6772, lng: -122.1082 },
];

export const SEED_EVALUATION_CASES: {
  name: string;
  category: string;
  facts: Record<string, string | number | boolean | null>;
  rules: string[];
  expected: { failedRequirements: string[]; abstain?: string[] };
  split: "dev" | "holdout";
}[] = [
  {
    name: "Compliant single-family set",
    category: "complete_application",
    facts: {
      "doc.front_setback_ft": 18,
      "doc.side_setback_north_ft": 6,
      "doc.side_setback_south_ft": 7,
      "doc.rear_setback_ft": 20,
      "doc.building_height_ft": 28.5,
      "doc.floor_count": 2,
      "calc.lot_coverage_pct": 38,
      "doc.revision_age_days": 30,
      "project.valuation_cents": 64000000,
      "project.zoning": "R-1",
    },
    rules: [
      "ZONE-FRONT-SETBACK",
      "ZONE-SIDE-SETBACK",
      "ZONE-REAR-SETBACK",
      "ZONE-HEIGHT",
      "ZONE-FLOOR-COUNT",
      "ZONE-LOT-COVERAGE",
      "DOC-REVISION-CURRENT",
      "ADMIN-VALUATION",
    ],
    expected: { failedRequirements: [] },
    split: "dev",
  },
  {
    name: "Side setback too narrow",
    category: "zoning_violation",
    facts: {
      "doc.front_setback_ft": 18,
      "doc.side_setback_north_ft": 4,
      "doc.side_setback_south_ft": 7,
      "doc.rear_setback_ft": 20,
      "project.zoning": "R-1",
    },
    rules: ["ZONE-FRONT-SETBACK", "ZONE-SIDE-SETBACK", "ZONE-REAR-SETBACK"],
    expected: { failedRequirements: ["ZONE-SIDE-SETBACK"] },
    split: "dev",
  },
  {
    name: "Height exceeds district limit",
    category: "zoning_violation",
    facts: { "doc.building_height_ft": 32.5, "doc.floor_count": 2, "project.zoning": "R-1" },
    rules: ["ZONE-HEIGHT", "ZONE-FLOOR-COUNT"],
    expected: { failedRequirements: ["ZONE-HEIGHT"] },
    split: "dev",
  },
  {
    name: "Lot coverage over 45 percent",
    category: "zoning_violation",
    facts: { "calc.lot_coverage_pct": 52, "project.zoning": "R-1" },
    rules: ["ZONE-LOT-COVERAGE"],
    expected: { failedRequirements: ["ZONE-LOT-COVERAGE"] },
    split: "dev",
  },
  {
    name: "ADU over the size limit",
    category: "adu",
    facts: { "doc.adu_area_sqft": 1150, "project.permit_type_code": "ADU" },
    rules: ["ADU-MAX-SIZE"],
    expected: { failedRequirements: ["ADU-MAX-SIZE"] },
    split: "dev",
  },
  {
    name: "ADU within the size limit",
    category: "adu",
    facts: { "doc.adu_area_sqft": 780, "project.permit_type_code": "ADU" },
    rules: ["ADU-MAX-SIZE"],
    expected: { failedRequirements: [] },
    split: "dev",
  },
  {
    name: "Missing side setback measurement",
    category: "missing_information",
    facts: { "doc.front_setback_ft": 18, "doc.rear_setback_ft": 20, "project.zoning": "R-1" },
    rules: ["ZONE-SIDE-SETBACK"],
    expected: { failedRequirements: [], abstain: ["ZONE-SIDE-SETBACK"] },
    split: "holdout",
  },
  {
    name: "Missing valuation",
    category: "missing_information",
    facts: { "project.valuation_cents": null },
    rules: ["ADMIN-VALUATION"],
    expected: { failedRequirements: [], abstain: ["ADMIN-VALUATION"] },
    split: "dev",
  },
  {
    name: "Stale drawing revision",
    category: "documentation",
    facts: { "doc.revision_age_days": 420 },
    rules: ["DOC-REVISION-CURRENT"],
    expected: { failedRequirements: ["DOC-REVISION-CURRENT"] },
    split: "dev",
  },
  {
    name: "Contractor licence missing",
    category: "administrative",
    facts: { "applicant.relationship": "contractor", "applicant.contractor_license": null },
    rules: ["ADMIN-CONTRACTOR-LICENSE"],
    expected: { failedRequirements: [], abstain: ["ADMIN-CONTRACTOR-LICENSE"] },
    split: "holdout",
  },
  {
    name: "Multiple simultaneous violations",
    category: "zoning_violation",
    facts: {
      "doc.front_setback_ft": 8,
      "doc.side_setback_north_ft": 3,
      "doc.side_setback_south_ft": 4,
      "doc.rear_setback_ft": 12,
      "doc.building_height_ft": 34,
      "calc.lot_coverage_pct": 49,
      "project.zoning": "R-1",
    },
    rules: [
      "ZONE-FRONT-SETBACK",
      "ZONE-SIDE-SETBACK",
      "ZONE-REAR-SETBACK",
      "ZONE-HEIGHT",
      "ZONE-LOT-COVERAGE",
    ],
    expected: {
      failedRequirements: ["ZONE-FRONT-SETBACK", "ZONE-SIDE-SETBACK", "ZONE-REAR-SETBACK", "ZONE-HEIGHT", "ZONE-LOT-COVERAGE"],
    },
    split: "holdout",
  },
  {
    name: "Commercial zoning exemptions do not apply",
    category: "ambiguous_applicability",
    facts: {
      "doc.front_setback_ft": 8,
      "doc.side_setback_north_ft": 3,
      "doc.side_setback_south_ft": 3,
      "doc.rear_setback_ft": 10,
      "doc.building_height_ft": 34,
      "project.zoning": "MU",
    },
    rules: ["ZONE-FRONT-SETBACK", "ZONE-SIDE-SETBACK", "ZONE-REAR-SETBACK", "ZONE-HEIGHT"],
    expected: {
      failedRequirements: ["ZONE-FRONT-SETBACK", "ZONE-SIDE-SETBACK", "ZONE-REAR-SETBACK", "ZONE-HEIGHT"],
    },
    split: "dev",
  },
];
