import type { DocumentCategory } from "@civiclayer/contracts";

interface ClassificationInput {
  filename: string;
  pageTexts: string[];
  pageCount: number;
}

export interface Classification {
  category: DocumentCategory;
  confidence: "high" | "medium" | "low";
  method: "filename" | "content" | "combined" | "default";
  signals: string[];
}

const FILENAME_SIGNALS: { category: DocumentCategory; patterns: RegExp[] }[] = [
  { category: "site_plan", patterns: [/site[-_ ]?plan/i, /\bA1[._-]?0\b/i, /survey/i, /plot[-_ ]?plan/i] },
  { category: "floor_plan", patterns: [/floor[-_ ]?plan/i, /\bA2[._-]?0\b/i, /plan[-_ ]?set/i] },
  { category: "elevation", patterns: [/elevation/i, /\bA3[._-]?0\b/i] },
  { category: "building_section", patterns: [/section/i, /\bA4[._-]?0\b/i] },
  { category: "structural_drawing", patterns: [/structural/i, /\bS[1-9][._-]?\d?\b/i, /foundation/i] },
  { category: "application_form", patterns: [/application/i, /form/i, /intake/i] },
  { category: "engineering_report", patterns: [/report/i, /calculation/i, /geotech/i, /drainage/i] },
  { category: "energy_documentation", patterns: [/energy/i, /wsec/i, /compliance[-_ ]?form/i, /insulation/i] },
];

const CONTENT_SIGNALS: { category: DocumentCategory; patterns: RegExp[]; weight: number }[] = [
  {
    category: "site_plan",
    patterns: [/property line/i, /setback/i, /\blot\b/i, /parcel/i, /north arrow/i, /plat/i],
    weight: 3,
  },
  { category: "floor_plan", patterns: [/floor plan/i, /bedroom/i, /bath/i, /kitchen/i, /living room/i, /garage/i], weight: 2 },
  { category: "elevation", patterns: [/elevation/i, /finish floor/i, /roof pitch/i, /eave/i], weight: 2 },
  { category: "building_section", patterns: [/building section/i, /wall section/i, /detail/i], weight: 2 },
  { category: "structural_drawing", patterns: [/structural/i, /footing/i, /beam/i, /joist/i, /shear/i], weight: 2 },
  { category: "energy_documentation", patterns: [/energy code/i, /wsec/i, /u-factor/i, /insulation/i, /r-value/i], weight: 3 },
  { category: "application_form", patterns: [/application for/i, /applicant name/i, /signature/i, /permit number/i], weight: 2 },
  { category: "engineering_report", patterns: [/engineering report/i, /calculations/i, /stormwater/i, /geotechnical/i], weight: 2 },
];

export function classifyDocument(input: ClassificationInput): Classification {
  const filename = input.filename.toLowerCase();
  const text = input.pageTexts.join("\n").toLowerCase();
  const signals: string[] = [];

  let filenameMatch: DocumentCategory | null = null;
  let filenameHits = 0;
  for (const { category, patterns } of FILENAME_SIGNALS) {
    const hits = patterns.filter((pattern) => pattern.test(filename)).length;
    if (hits > filenameHits) {
      filenameHits = hits;
      filenameMatch = category;
    }
    const matched = patterns.filter((pattern) => pattern.test(filename));
    if (matched.length > 0) signals.push(`filename matched ${matched[0].source}`);
  }

  const scores = new Map<DocumentCategory, number>();
  for (const { category, patterns, weight } of CONTENT_SIGNALS) {
    const hits = patterns.filter((pattern) => pattern.test(text)).length;
    if (hits > 0) {
      scores.set(category, (scores.get(category) ?? 0) + hits * weight);
      signals.push(`${category}: ${hits} content signal${hits === 1 ? "" : "s"}`);
    }
  }

  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const contentWinner = ranked[0];
  const contentScore = contentWinner?.[1] ?? 0;

  if (filenameMatch && (!contentWinner || filenameHits >= 1)) {
    return {
      category: filenameMatch,
      confidence: input.pageCount > 0 && text.length > 200 ? "high" : "medium",
      method: "combined",
      signals,
    };
  }
  if (contentWinner && contentScore >= 4) {
    const second = ranked[1]?.[1] ?? 0;
    return {
      category: contentWinner[0],
      confidence: contentScore >= second + 3 ? "high" : "medium",
      method: "content",
      signals,
    };
  }
  if (filenameMatch) {
    return { category: filenameMatch, confidence: "low", method: "filename", signals };
  }
  return { category: "unknown", confidence: "low", method: "default", signals: signals.slice(0, 4) };
}
