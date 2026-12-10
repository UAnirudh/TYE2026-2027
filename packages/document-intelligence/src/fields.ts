import { parseMeasurement } from "@civiclayer/rules-engine";
import type { ExtractedPage } from "./pdf/extract";
import { locatePhrase, type NormalizedBox } from "./pdf/evidence";

export interface ExtractedField {
  fieldKey: string;
  label: string;
  rawValue: string;
  normalizedValue: string;
  unit: string | null;
  pageNo: number;
  excerpt: string;
  bbox: NormalizedBox | null;
  method: "text_rule";
  confidence: "high" | "medium";
}

interface FieldSpec {
  key: string;
  label: string;
  patterns: RegExp[];
  unit: "ft" | "sqft" | "text" | "integer" | "boolean";
  normalize?: (raw: string) => string;
}

/** A measurement line such as FRONT SETBACK: 12'-0" or SIDE SETBACK (N) 4.0 FT. */
function measurementPattern(label: RegExp): RegExp {
  return new RegExp(`${label.source}[^0-9\\n]{0,24}([0-9]+(?:[.,][0-9]+)?\\s*(?:'\\s*[-–]?\\s*[0-9]+(?:\\.[0-9]+)?\\s*"?)?(?:ft|feet|m|cm|sq\\.?\\s*ft|sqft|sf)?)`, "i");
}

const SPECS: FieldSpec[] = [
  {
    key: "property.address",
    label: "Project address on plans",
    patterns: [
      /(?:PROJECT ADDRESS|SITE ADDRESS|PROPERTY ADDRESS)\s*[:#]?\s*([0-9][A-Za-z0-9 .'-]{3,80})/i,
    ],
    unit: "text",
    normalize: (raw) => raw.replace(/\s+/g, " ").replace(/[,.\s]+$/, "").trim(),
  },
  {
    key: "parcel_id",
    label: "Parcel identifier",
    patterns: [/(?:PARCEL(?:\s+ID)?|APN|TAX\s+LOT)\s*[:#]?\s*([0-9][0-9\- ]{4,24})/i],
    unit: "text",
    normalize: (raw) => raw.replace(/\s+/g, "").trim(),
  },
  {
    key: "zoning",
    label: "Zoning district",
    patterns: [/(?:ZONING|ZONE)\s*(?:DISTRICT)?\s*[:#]?\s*([A-Z]{1,4}-?[0-9]{0,2})/i],
    unit: "text",
    normalize: (raw) => raw.toUpperCase().trim(),
  },
  {
    key: "lot_area_sqft",
    label: "Lot area",
    patterns: [measurementPattern(/LOT\s*(?:AREA|SIZE)/i), measurementPattern(/SITE\s*AREA/i)],
    unit: "sqft",
  },
  {
    key: "proposed_building_area_sqft",
    label: "Proposed building area",
    patterns: [
      measurementPattern(/(?:PROPOSED|TOTAL)\s*(?:BUILDING|FLOOR|HOUSE)?\s*AREA/i),
      measurementPattern(/(?:PROPOSED|TOTAL)\s*FLOOR\s*AREA/i),
    ],
    unit: "sqft",
  },
  {
    key: "existing_building_area_sqft",
    label: "Existing building area",
    patterns: [measurementPattern(/EXISTING\s*(?:BUILDING|FLOOR|HOUSE)?\s*AREA/i)],
    unit: "sqft",
  },
  {
    key: "building_footprint_sqft",
    label: "Building footprint",
    patterns: [measurementPattern(/(?:BUILDING\s*)?FOOTPRINT/i), measurementPattern(/GROUND\s*FLOOR\s*AREA/i)],
    unit: "sqft",
  },
  {
    key: "building_height_ft",
    label: "Building height",
    patterns: [measurementPattern(/(?:BUILDING\s*)?(?:OVERALL\s*)?HEIGHT/i)],
    unit: "ft",
  },
  {
    key: "front_setback_ft",
    label: "Front setback",
    patterns: [measurementPattern(/FRONT\s*(?:YARD\s*)?SETBACK/i)],
    unit: "ft",
  },
  {
    key: "side_setback_north_ft",
    label: "North side setback",
    patterns: [
      measurementPattern(/(?:NORTH|N\.?)\s*SIDE\s*(?:YARD\s*)?SETBACK/i),
      measurementPattern(/SIDE\s*SETBACK\s*\(\s*N\s*\)/i),
    ],
    unit: "ft",
  },
  {
    key: "side_setback_south_ft",
    label: "South side setback",
    patterns: [
      measurementPattern(/(?:SOUTH|S\.?)\s*SIDE\s*(?:YARD\s*)?SETBACK/i),
      measurementPattern(/SIDE\s*SETBACK\s*\(\s*S\s*\)/i),
    ],
    unit: "ft",
  },
  {
    key: "rear_setback_ft",
    label: "Rear setback",
    patterns: [measurementPattern(/REAR\s*(?:YARD\s*)?SETBACK/i)],
    unit: "ft",
  },
  {
    key: "floor_count",
    label: "Number of stories",
    patterns: [/(?:STORIES|STORY|FLOORS?)\s*(?:ABOVE\s*GRADE)?\s*[:#]?\s*([0-9]{1,2})\b/i],
    unit: "integer",
  },
  {
    key: "adu_area_sqft",
    label: "ADU floor area",
    patterns: [measurementPattern(/(?:ADU|ACCESSORY\s*DWELLING)\s*(?:FLOOR\s*)?AREA/i)],
    unit: "sqft",
  },
  {
    key: "sheet_number",
    label: "Sheet number",
    patterns: [/(?:SHEET|DWG|DRAWING)\s*(?:NO\.?|NUMBER|#)?\s*[:#]?\s*([A-Z]{1,3}[0-9]{0,2}\.[0-9]{1,2})/i, /\b(A[0-9]\.[0-9])\b/],
    unit: "text",
    normalize: (raw) => raw.toUpperCase().trim(),
  },
  {
    key: "revision_date",
    label: "Revision date",
    patterns: [/(?:REVISION|REV\.?|REVISED)\s*(?:DATE)?\s*[:#]?\s*([0-9]{4}-[0-9]{2}-[0-9]{2}|[0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4})/i],
    unit: "text",
  },
  {
    key: "energy_code_edition",
    label: "Energy code edition",
    // Capture the whole edition string, not only the year. The rule compares the
    // extracted text with the adopted edition, and a bare year can never match.
    patterns: [/((?:19|20)[0-9]{2}\s+(?:(?:CEDARBROOK|WASHINGTON\s+STATE)\s+)?ENERGY\s*CODE)/i],
    unit: "text",
    normalize: (raw) => raw.replace(/\s+/g, " ").trim(),
  },
  {
    key: "smoke_alarms_noted",
    label: "Smoke alarms noted on plans",
    patterns: [/SMOKE\s*ALARMS?/i],
    unit: "boolean",
    normalize: () => "true",
  },
  {
    key: "energy_insulation_r_value",
    label: "Ceiling insulation R-value",
    patterns: [/(?:CEILING|ATTIC)\s*(?:INSULATION)?\s*R[-\s]?([0-9]{1,3})/i],
    unit: "integer",
  },
];

function normalizeValue(spec: FieldSpec, raw: string): { normalized: string; unit: string | null } {
  const text = raw.trim();
  if (spec.unit === "text") {
    return { normalized: spec.normalize ? spec.normalize(text) : text, unit: null };
  }
  if (spec.unit === "boolean") {
    return { normalized: "true", unit: null };
  }
  if (spec.unit === "integer") {
    const value = Number(text.replace(/[^0-9]/g, ""));
    return { normalized: Number.isFinite(value) ? String(value) : text, unit: "count" };
  }
  const parsed = parseMeasurement(text);
  if (!parsed) return { normalized: text, unit: spec.unit };
  if (spec.unit === "ft") {
    return { normalized: parsed.value.toFixed(2), unit: "ft" };
  }
  const sqft = parsed.unit === "sqft" ? parsed.value : parsed.value;
  return { normalized: sqft.toFixed(0), unit: "sqft" };
}

function excerptFor(page: ExtractedPage, needle: string): string {
  const lines = page.text.split("\n");
  const normalisedNeedle = needle.toLowerCase().replace(/\s+/g, " ");
  const line = lines.find((candidate) => candidate.toLowerCase().replace(/\s+/g, " ").includes(normalisedNeedle));
  if (!line) return page.text.slice(0, 160).replace(/\s+/g, " ").trim();
  return line.length > 220 ? `${line.slice(0, 217)}…` : line;
}

/**
 * Extract structured values from plan pages.
 *
 * Every returned value carries the page, the literal excerpt, and (when the
 * phrase can be located) a bounding box. Nothing is inferred: if the phrase is
 * absent, the field is absent.
 */
export function extractFields(pages: ExtractedPage[]): ExtractedField[] {
  const results: ExtractedField[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    if (!page.hasTextLayer) continue;
    const text = page.text;
    for (const spec of SPECS) {
      if (seen.has(spec.key)) continue;
      for (const pattern of spec.patterns) {
        const match = text.match(pattern);
        if (!match) continue;
        const raw = (match[1] ?? match[0]).trim();
        if (!raw || raw.length < 1) continue;
        const { normalized, unit } = normalizeValue(spec, raw);
        if (unit === "ft" && normalized === raw) continue;
        const bbox = locatePhrase(page, raw) ?? locatePhrase(page, match[0]);
        results.push({
          fieldKey: spec.key,
          label: spec.label,
          rawValue: raw,
          normalizedValue: normalized,
          unit,
          pageNo: page.pageNo,
          excerpt: excerptFor(page, match[0]),
          bbox,
          method: "text_rule",
          confidence: bbox ? "high" : "medium",
        });
        seen.add(spec.key);
        break;
      }
    }
  }

  return results;
}

/** Checks whether the drawing set carries sheet numbers on each drawing sheet. */
export function allSheetsNumbered(pages: ExtractedPage[]): boolean {
  if (pages.length === 0) return false;
  return pages.every((page) => /(?:SHEET|DWG)\s*(?:NO\.?|#)?\s*[:#]?\s*[A-Z]{1,3}[0-9]{0,2}\.[0-9]{1,2}|\bA[0-9]\.[0-9]\b/i.test(page.text));
}
