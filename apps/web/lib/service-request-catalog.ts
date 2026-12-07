/** Shared vocabulary for the 311 module. Safe to import from client components. */

export const SERVICE_REQUEST_STATUSES = [
  "submitted",
  "triaged",
  "assigned",
  "in_progress",
  "resolved",
  "closed",
  "rejected",
] as const;

export type ServiceRequestStatus = (typeof SERVICE_REQUEST_STATUSES)[number];

export const SERVICE_REQUEST_STATUS_LABELS: Record<ServiceRequestStatus, string> = {
  submitted: "Submitted",
  triaged: "Triaged",
  assigned: "Assigned",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
  rejected: "Rejected",
};

/** Allowed staff transitions. Terminal states are intentionally final. */
export const SERVICE_REQUEST_TRANSITIONS: Record<ServiceRequestStatus, ServiceRequestStatus[]> = {
  submitted: ["triaged", "assigned", "rejected"],
  triaged: ["assigned", "in_progress", "rejected"],
  assigned: ["in_progress", "resolved", "rejected"],
  in_progress: ["resolved", "rejected"],
  resolved: ["closed"],
  closed: [],
  rejected: [],
};

export const SERVICE_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type ServicePriority = (typeof SERVICE_PRIORITIES)[number];

/** Response targets in hours, used for the overdue indicator (not a legal deadline). */
export const PRIORITY_TARGET_HOURS: Record<ServicePriority, number> = {
  urgent: 24,
  high: 72,
  normal: 168,
  low: 336,
};

export interface RequestCategoryDefinition {
  key: string;
  label: string;
  description: string;
  departmentCode: string;
  examples: string;
}

export const REQUEST_CATEGORIES: RequestCategoryDefinition[] = [
  {
    key: "pothole",
    label: "Pothole or road damage",
    description: "Holes, cracking, or failing pavement in a public street.",
    departmentCode: "PW",
    examples: "Pothole in the travel lane, broken curb, sinking utility patch",
  },
  {
    key: "streetlight",
    label: "Streetlight or signal",
    description: "A streetlight that is out, flickering, or damaged, or a signal problem.",
    departmentCode: "PW",
    examples: "Light out on a residential block, damaged pedestrian signal",
  },
  {
    key: "sidewalk",
    label: "Sidewalk or ramp",
    description: "Broken pavement, trip hazards, or a blocked pedestrian route.",
    departmentCode: "PW",
    examples: "Raised sidewalk panel, blocked ramp, missing curb ramp",
  },
  {
    key: "graffiti",
    label: "Graffiti",
    description: "Graffiti on public property or in a public right-of-way.",
    departmentCode: "PW",
    examples: "Tagging on a utility box, paint on a park restroom",
  },
  {
    key: "illegal_dumping",
    label: "Illegal dumping",
    description: "Furniture, construction debris, or other waste left in a public area.",
    departmentCode: "PW",
    examples: "Mattress in an alley, bags of trash at a trailhead",
  },
  {
    key: "park_maintenance",
    label: "Park or trail maintenance",
    description: "Broken play equipment, damaged benches, or trail hazards in a public park.",
    departmentCode: "PW",
    examples: "Broken swing, downed branch on a trail, damaged picnic table",
  },
  {
    key: "tree_hazard",
    label: "Tree or vegetation hazard",
    description: "A publicly maintained tree or branch that is damaged or blocking a route.",
    departmentCode: "PW",
    examples: "Branch over the roadway, leaning street tree, sight-line obstruction",
  },
  {
    key: "other",
    label: "Something else",
    description: "A non-emergency issue that does not fit another category.",
    departmentCode: "PW",
    examples: "Abandoned shopping cart, public furniture damage",
  },
];

export function categoryLabel(key: string): string {
  return REQUEST_CATEGORIES.find((category) => category.key === key)?.label ?? key.replace(/_/g, " ");
}

export function statusLabel(status: string): string {
  return SERVICE_REQUEST_STATUS_LABELS[status as ServiceRequestStatus] ?? status.replace(/_/g, " ");
}

export const EMERGENCY_NOTICE =
  "This service is not for emergencies. If someone is hurt, a crime is in progress, or there is an immediate danger, call 911. For utilities, call the utility provider directly.";

export const AI_DISCLOSURE =
  "Category, routing, duplicate detection, and summaries below are produced by a deterministic local rule set in this demonstration. They are suggestions only. Staff decide the category, priority, and outcome, and no request is closed automatically.";

/* -------------------------------------------------------------------------- */
/* Deterministic classification (pure; used by server and seed scripts)        */
/* -------------------------------------------------------------------------- */

const CATEGORY_KEYS = new Set(REQUEST_CATEGORIES.map((category) => category.key));

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

/** Great-circle distance in metres. Used only for a duplicate suggestion. */
export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/* -------------------------------------------------------------------------- */
/* Deterministic classification and routing                                     */
/* -------------------------------------------------------------------------- */

const KEYWORD_ROUTES: { category: string; weight: number; words: string[] }[] = [
  { category: "pothole", weight: 3, words: ["pothole", "pavement", "asphalt", "road damage", "sinkhole", "curb"] },
  { category: "streetlight", weight: 3, words: ["streetlight", "street light", "lamp", "signal", "traffic light", "crosswalk signal"] },
  { category: "sidewalk", weight: 2, words: ["sidewalk", "ramp", "trip hazard", "curb ramp", "footpath"] },
  { category: "graffiti", weight: 3, words: ["graffiti", "tagging", "spray paint", "vandalism"] },
  { category: "illegal_dumping", weight: 3, words: ["dumping", "dumped", "mattress", "debris", "trash", "furniture", "waste"] },
  { category: "park_maintenance", weight: 2, words: ["park", "playground", "swing", "bench", "trail", "restroom"] },
  { category: "tree_hazard", weight: 3, words: ["tree", "branch", "limb", "overgrown", "vegetation", "sight line"] },
];

export interface Classification {
  category: string;
  confidence: "rule_match" | "weak_match" | "resident_selected";
  priority: ServicePriority;
  summary: string;
  departmentCode: string;
  matched: string[];
}

export function classifyServiceRequest(description: string, selectedCategory: string, hasCoordinates: boolean): Classification {
  const text = description.toLowerCase();
  let best: { category: string; score: number; matched: string[] } = { category: selectedCategory, score: 0, matched: [] };
  for (const route of KEYWORD_ROUTES) {
    const matched = route.words.filter((word) => text.includes(word));
    const score = matched.length * route.weight;
    if (score > best.score) best = { category: route.category, score, matched };
  }

  const category = best.category && CATEGORY_KEYS.has(best.category) ? best.category : selectedCategory;
  const definition = REQUEST_CATEGORIES.find((entry) => entry.key === category) ?? REQUEST_CATEGORIES[REQUEST_CATEGORIES.length - 1];
  const confidence: Classification["confidence"] =
    best.score >= 3 ? "rule_match" : best.score > 0 ? "weak_match" : category === selectedCategory ? "resident_selected" : "weak_match";

  // Priority is suggested from safety language only. Staff set the final priority.
  const urgent = /(school|child|children|blind|wheelchair|accessib|exposed wire|live wire|flood|sewage|collapse)/.test(text);
  const high = /(traffic|lane|blocked|hazard|injur|night|dark|bus stop)/.test(text);
  const priority: ServicePriority = urgent ? "urgent" : high ? "high" : "normal";

  const firstSentence = description.split(/[.!?]\s/)[0]?.trim() ?? description.trim();
  const summary = `${firstSentence.slice(0, 160)}${firstSentence.length > 160 ? "…" : ""} Suggested routing: ${definition.label.toLowerCase()} (${definition.departmentCode}).`;

  return {
    category,
    confidence,
    priority,
    summary,
    departmentCode: definition.departmentCode,
    matched: best.matched,
  };
}?
