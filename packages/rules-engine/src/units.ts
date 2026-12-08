/** Unit handling for measurements. All comparisons happen in canonical units. */

export const LENGTH_TO_FEET: Record<string, number> = {
  ft: 1,
  feet: 1,
  "'": 1,
  in: 1 / 12,
  inch: 1 / 12,
  inches: 1 / 12,
  m: 3.280839895,
  meter: 3.280839895,
  meters: 3.280839895,
  cm: 0.03280839895,
};

export const AREA_TO_SQFT: Record<string, number> = {
  sqft: 1,
  "sq ft": 1,
  sf: 1,
  ft2: 1,
  sqm: 10.76391042,
  "sq m": 10.76391042,
  m2: 10.76391042,
  acres: 43560,
  acre: 43560,
};

export function toFeet(value: number, unit?: string): number {
  const factor = unit ? LENGTH_TO_FEET[unit.toLowerCase()] : 1;
  return value * (factor ?? 1);
}

export function toSquareFeet(value: number, unit?: string): number {
  const factor = unit ? AREA_TO_SQFT[unit.toLowerCase()] : 1;
  return value * (factor ?? 1);
}

/**
 * Parse a measurement written the way plans usually write it:
 *  5'-0"   5'   5 ft   1.5m   2 850 sq ft   7,200 SF
 */
export function parseMeasurement(
  raw: string,
): { value: number; unit: "ft" | "sqft" | null } | null {
  const text = raw.trim().replace(/,/g, "");
  const feetInches = text.match(/^(\d+(?:\.\d+)?)\s*'\s*[-–]?\s*(\d+(?:\.\d+)?)?\s*"?$/);
  if (feetInches) {
    const feet = Number(feetInches[1]);
    const inches = feetInches[2] ? Number(feetInches[2]) : 0;
    return { value: feet + inches / 12, unit: "ft" };
  }
  const area = text.match(/^(\d+(?:\.\d+)?)\s*(sq\.?\s*ft|sqft|sf|square feet|m2|sq\.?\s*m)$/i);
  if (area) {
    const unit = /m/.test(area[2]) ? "sqm" : "sqft";
    return { value: Number(area[1]) * (unit === "sqm" ? AREA_TO_SQFT.sqm : 1), unit: "sqft" };
  }
  const metricLength = text.match(/^(\d+(?:\.\d+)?)\s*(m|meters?|cm)$/i);
  if (metricLength) {
    return { value: toFeet(Number(metricLength[1]), metricLength[2]), unit: "ft" };
  }
  const plainFeet = text.match(/^(\d+(?:\.\d+)?)\s*(ft|feet|')$/i);
  if (plainFeet) return { value: Number(plainFeet[1]), unit: "ft" };
  const plain = text.match(/^(\d+(?:\.\d+)?)$/);
  if (plain) return { value: Number(plain[1]), unit: null };
  return null;
}

export function formatFeetInches(feet: number): string {
  const whole = Math.floor(feet);
  const inches = Math.round((feet - whole) * 12);
  if (inches === 12) return `${whole + 1}'-0"`;
  return `${whole}'-${inches}"`;
}

export function isNumeric(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Coerce a fact value to a number, tolerating strings like "2,850". */
export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = parseMeasurement(value);
    if (parsed) return parsed.value;
    const digits = value.replace(/[^0-9.-]/g, "");
    // A string with no digits is not zero. Treating it as zero would let a
    // value like "tall" silently satisfy or fail a numeric rule.
    if (digits.replace(/[.-]/g, "") === "") return null;
    const cleaned = Number(digits);
    return Number.isFinite(cleaned) ? cleaned : null;
  }
  return null;
}
