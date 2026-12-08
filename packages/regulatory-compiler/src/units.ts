/** Unit labels used by the regulatory compiler and the rules engine. */

const UNIT_ALIASES: Record<string, string> = {
  ft: "ft",
  foot: "ft",
  feet: "ft",
  in: "in",
  inch: "in",
  inches: "in",
  m: "m",
  meter: "m",
  meters: "m",
  cm: "cm",
  sqft: "sqft",
  sf: "sqft",
  "sq ft": "sqft",
  "sq. ft": "sqft",
  "square feet": "sqft",
  m2: "sqm",
  sqm: "sqm",
  acre: "acre",
  acres: "acre",
  "%": "%",
  percent: "%",
  days: "days",
  stories: "stories",
  cents: "cents",
};

export function normalizeUnit(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = raw.trim().replace(/\.$/, "").toLowerCase().replace(/\s+/g, " ");
  return UNIT_ALIASES[key] ?? key;
}

export function unitsCompatible(a: string | null | undefined, b: string | null | undefined): boolean {
  const left = normalizeUnit(a);
  const right = normalizeUnit(b);
  return left === null || right === null || left === right;
}
