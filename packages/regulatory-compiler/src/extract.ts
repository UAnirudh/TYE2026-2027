import type {
  CompilerAmbiguity,
  ExtractedApplicability,
  ExtractedDefinition,
  ExtractedRequirement,
  ExtractedThreshold,
  ProvisionExtraction,
  RegulationExtraction,
  RequirementKind,
  RequirementModality,
  SourceSpan,
} from "./types";
import { normalizeUnit } from "./units";

/**
 * Deterministic provision extraction.
 *
 * This is deliberately rule-based, not a language model. A labelled benchmark
 * can measure it, a reviewer can reproduce it, and a change in behaviour is a
 * diff instead of a different sample from a sampler. Where the text is
 * ambiguous, the extractor records the ambiguity rather than guessing.
 */

const MODAL = /\b(shall|must|may|is required to|are required to|is prohibited|are prohibited)\b/i;

const THRESHOLD =
  /\b(at least|at most|no more than|no less than|not less than|not more than|in excess of|minimum of|maximum of|not exceed|exceed(?:s|ing)?|greater than|less than)\s+(\d+(?:\.\d+)?)\s*(sq\.?\s*ft|sqft|sf|square feet|percent|%|feet|foot|ft|days|stories|acres?|meters?|m2)\b/i;

const BARE_THRESHOLD =
  /\b(at least|at most|no more than|no less than|not less than|not more than|minimum of|maximum of|not exceed|exceed(?:s|ing)?|greater than|less than)\s+(\d+(?:\.\d+)?)\b/i;

// "Shall be 20 feet" states a value without naming a direction. It is extracted
// as exact equality and flagged, because a person has to confirm whether the
// code intends a minimum, a maximum, or an exact dimension.
const EQUALS_THRESHOLD =
  /\b(?:shall|must)\s+be\s+(?:exactly\s+)?(\d+(?:\.\d+)?)\s*(sq\.?\s*ft|sqft|sf|square feet|percent|%|feet|foot|ft|days|stories|acres?|meters?|m2)\b/i;

const EQUALS_BARE = /\b(?:shall|must)\s+be\s+(?:exactly\s+)?(\d+(?:\.\d+)?)\b/i;

const CONDITIONAL_START = /^(if|when|where|unless|for|within|in the case)\b/i;
const CONDITIONAL_CLAUSE = /\b(?:if|when|where|unless|for)\s+([^,]{4,160}),/i;
const EXCEPTION = /\b(except|unless|provided that|other than)\b/i;
const DEFINITION =
  /^["“]?([A-Z][A-Za-z0-9 /-]{1,48})["”]?\s+(?:means|refers to|is defined as)\s+(.{4,})$/;
const VAGUE =
  /\b(reasonable|adequately|adequate|sufficient|satisfactory|substantial(?:ly)?|appropriate|as determined by|to the satisfaction of|as needed)\b/i;
const CROSS_REFERENCE = /(§\s*\d|section\s+\d|chapter\s+\d|article\s+\d)/i;
const DISCRETIONARY = /\bmay\b/i;

function normaliseUnitLabel(raw: string): string | null {
  return normalizeUnit(raw);
}

function operatorFor(phrase: string, context: string): ExtractedThreshold["operator"] {
  const value = phrase.toLowerCase().trim();
  // "No structure may exceed 30 ft" states a maximum even though the verb is
  // "exceed". The negation belongs to the sentence, not the matched phrase.
  if ((value === "exceed" || value === "exceeds" || value === "exceeding") && /\bno\b[^.]{0,80}$/i.test(context)) {
    return "<=";
  }
  if (value.includes("not exceed") || value.includes("at most") || value.includes("no more than") || value.includes("maximum")) {
    return "<=";
  }
  if (value.includes("not less") || value.includes("at least") || value.includes("no less") || value.includes("minimum")) {
    return ">=";
  }
  if (value.includes("greater") || value.includes("excess") || value.includes("exceed")) return ">";
  return "<";
}

function modalFor(text: string): RequirementModality {
  if (/^\s*no\b[^.]{0,80}\b(may|shall|must)\b/i.test(text)) return "prohibited";
  if (/\b(shall not|must not|may not|is prohibited|are prohibited)\b/i.test(text)) return "prohibited";
  if (/\b(shall|must|is required to|are required to)\b/i.test(text)) return "required";
  if (/\bmay\b/i.test(text)) return "permitted";
  return "none";
}

function kindFor(text: string, threshold: ExtractedThreshold | null): RequirementKind {
  if (threshold) return "numerical_threshold";
  if (EXCEPTION.test(text)) return "exception";
  if (CONDITIONAL_START.test(text)) return "conditional";
  if (/\b(shall not|must not|may not|is prohibited|are prohibited)\b/i.test(text)) return "prohibition";
  return "mandatory";
}

function subjectFor(text: string): string | null {
  const beforeModal = text.split(MODAL)[0]?.trim() ?? "";
  if (beforeModal.length >= 3) return beforeModal.replace(/[.,;]$/, "");
  const beforeOperator = text.split(THRESHOLD)[0]?.trim() ?? "";
  return beforeOperator.length >= 3 ? beforeOperator.replace(/[.,;]$/, "") : null;
}

/** Split a provision into sentence-like units without breaking "10 ft." or "16.20.020". */
export function splitSentences(text: string): { text: string; span: SourceSpan }[] {
  const units: { text: string; span: SourceSpan }[] = [];
  let start = 0;
  const push = (end: number): void => {
    const slice = text.slice(start, end);
    if (slice.trim().length > 0) {
      const leading = slice.length - slice.trimStart().length;
      units.push({
        text: slice.trim(),
        span: { start: start + leading, end: start + leading + slice.trim().length },
      });
    }
    start = end;
  };

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";
    if (char === "\n") {
      // A line break with an empty line is a paragraph boundary; a single line
      // break inside a wrapped sentence is not.
      if (text.slice(index + 1, index + 3) === "\n" || text.slice(Math.max(0, index - 1), index) === "\n") {
        push(index);
      }
      continue;
    }
    if (char !== "." && char !== ";" && char !== "!" && char !== "?") continue;
    const next = text.slice(index + 1).match(/^\s+(\S)/);
    if (!next) continue;
    const nextChar = next[1] ?? "";
    if (!/[A-Z(“"[]/.test(nextChar)) continue;
    if (char === ".") {
      const previousChar = text[index - 1] ?? "";
      if (/\d/.test(previousChar)) continue;
      const previousWord = text.slice(Math.max(0, index - 6), index).match(/([A-Za-z.]+)$/)?.[1] ?? "";
      // Abbreviations that are genuinely mid-sentence. "ft" is deliberately
      // absent: "10 ft. The next sentence" ends a sentence, while "10 ft. from"
      // already fails the lowercase check above.
      if (/^(no|sec|§|vs|approx|e\.g|i\.e)$/i.test(previousWord)) continue;
    }
    push(index + 1);
  }
  push(text.length);
  return units;
}

function stripClauseMarker(text: string): string {
  return text.replace(/^\([a-zA-Z0-9]{1,3}\)\s*/, "");
}

function extractDefinitions(text: string): ExtractedDefinition[] {
  const definitions: ExtractedDefinition[] = [];
  for (const sentence of splitSentences(text)) {
    const match = stripClauseMarker(sentence.text).match(DEFINITION);
    if (!match) continue;
    const term = match[1]?.trim();
    const definition = match[2]?.trim().replace(/[.;]$/, "");
    if (!term || !definition) continue;
    definitions.push({ term, definition, span: sentence.span });
  }
  return definitions;
}

function ambiguitiesFor(text: string, thresholdCount: number): CompilerAmbiguity[] {
  const ambiguities: CompilerAmbiguity[] = [];
  if (DISCRETIONARY.test(text) && !/\bno\b[^.]{0,60}\bmay\b/i.test(text)) {
    ambiguities.push({
      code: "discretionary_language",
      message: "The provision uses \"may\", which is discretionary. Confirm whether the municipality intends this as a requirement.",
      severity: "review",
    });
  }
  if (VAGUE.test(text)) {
    ambiguities.push({
      code: "vague_standard",
      message: "The provision contains a standard that requires professional judgement and cannot be checked numerically.",
      severity: "review",
    });
  }
  if (CROSS_REFERENCE.test(text)) {
    ambiguities.push({
      code: "cross_reference",
      message: "The provision refers to another section. Confirm the referenced text before approving the draft.",
      severity: "review",
    });
  }
  if (thresholdCount > 1) {
    ambiguities.push({
      code: "multiple_thresholds",
      message: "More than one threshold appears in this provision; the compiler cannot choose between them automatically.",
      severity: "blocking",
    });
  }
  return ambiguities;
}

function extractThreshold(text: string): { threshold: ExtractedThreshold | null; count: number } {
  const matches = [...text.matchAll(new RegExp(THRESHOLD.source, "gi"))];
  if (matches.length === 0) {
    const equals = text.match(EQUALS_THRESHOLD);
    if (equals) {
      return {
        threshold: {
          value: Number(equals[1] ?? "0"),
          unit: normaliseUnitLabel(equals[2] ?? ""),
          operator: "==",
          raw: equals[0],
        },
        count: 1,
      };
    }
    const bareEquals = text.match(EQUALS_BARE);
    if (bareEquals) {
      return {
        threshold: {
          value: Number(bareEquals[1] ?? "0"),
          unit: null,
          operator: "==",
          raw: bareEquals[0],
        },
        count: 1,
      };
    }
    const bare = text.match(BARE_THRESHOLD);
    if (!bare) return { threshold: null, count: 0 };
    const bareIndex = bare.index ?? 0;
    return {
      threshold: {
        value: Number(bare[2]),
        // A number with an unrecognised (or absent) unit stays unitless. The
        // extractor does not guess "units" means square feet.
        unit: null,
        operator: operatorFor(bare[1] ?? "", text.slice(0, bareIndex)),
        raw: bare[0],
      },
      count: 1,
    };
  }
  const match = matches[0];
  const value = Number(match[2]);
  const unitRaw = match[3] ?? "";
  const matchIndex = match.index ?? 0;
  return {
    threshold: {
      value,
      unit: normaliseUnitLabel(unitRaw),
      operator: operatorFor(match[1] ?? "", text.slice(0, matchIndex)),
      raw: match[0],
    },
    count: matches.length,
  };
}

function applicabilityFor(text: string): ExtractedApplicability[] {
  const entries: ExtractedApplicability[] = [];
  const leading = text.match(/^((?:if|when|where|unless|for|within|in the case)[^,]{3,180}),/i);
  if (leading) entries.push({ source: leading[1]?.trim() ?? "", guard: null });
  if (entries.length === 0) {
    const inline = text.match(CONDITIONAL_CLAUSE);
    if (inline) entries.push({ source: `${inline[1]?.trim() ?? ""}`.trim(), guard: null });
  }
  return entries;
}

function exceptionsFor(text: string): string[] {
  const parts = text.split(EXCEPTION);
  if (parts.length < 2) return [];
  return parts
    .slice(1)
    .reduce<string[]>((acc, part, index) => {
      if (index % 2 === 0) return acc;
      const clause = part.split(/[.;]/)[0]?.trim();
      if (clause) acc.push(clause);
      return acc;
    }, []);
}

export interface ExtractProvisionInput {
  codeRef: string;
  sectionNo: string;
  heading: string;
  text: string;
}

export function extractProvision(input: ExtractProvisionInput): ProvisionExtraction {
  const definitions = extractDefinitions(input.text);
  const requirements: ExtractedRequirement[] = [];
  let requirementIndex = 0;

  for (const sentence of splitSentences(input.text)) {
    const text = stripClauseMarker(sentence.text);
    if (!text || text.length < 12) continue;
    const definition = definitions.find((entry) => entry.span.start === sentence.span.start);
    const { threshold, count } = extractThreshold(text);
    const isDefinition = Boolean(definition);
    if (!isDefinition && !MODAL.test(text) && !threshold) {
      continue;
    }
    const ambiguities = ambiguitiesFor(text, count);
    if (threshold && !threshold.unit) {
      ambiguities.push({
        code: "missing_unit",
        message: "The threshold has no unit. A bare number cannot be checked against a measured fact.",
        severity: "review",
      });
    }
    if (threshold && threshold.operator === "==" && /^(shall|must)\s+be\b/i.test(threshold.raw)) {
      ambiguities.push({
        code: "exact_equality_assumed",
        message:
          "The provision states a bare value (\"shall be N\") without naming a direction. The compiler assumed exact equality; confirm whether the code means a minimum, a maximum, or an exact dimension.",
        severity: "review",
      });
    }

    const exceptions = exceptionsFor(text);
    if (exceptions.length > 0) {
      ambiguities.push({
        code: "unresolved_exception",
        message: `The provision states an exception ("${exceptions[0]}"). The compiler does not encode exceptions automatically.`,
        severity: "review",
      });
    }

    requirementIndex += 1;
    requirements.push({
      id: `${input.sectionNo}-r${requirementIndex}`,
      sectionNo: input.sectionNo,
      kind: isDefinition ? "definition" : kindFor(text, threshold),
      modality: modalFor(text),
      statement: text,
      subject: isDefinition ? definition?.term ?? null : subjectFor(text),
      threshold,
      applicability: applicabilityFor(text),
      exceptions,
      definitions: definition ? [definition] : [],
      ambiguities,
      confidence: threshold || isDefinition || /\b(shall|must)\b/i.test(text) ? "explicit" : "inferred",
      span: sentence.span,
    });
  }

  const provisionAmbiguities: CompilerAmbiguity[] = [];
  if (requirements.length === 0) {
    provisionAmbiguities.push({
      code: "no_operative_clause",
      message: "No requirement sentence with an operative verb or threshold was found in this section.",
      severity: "review",
    });
  }

  return {
    codeRef: input.codeRef,
    sectionNo: input.sectionNo,
    heading: input.heading,
    text: input.text,
    requirements,
    definitions,
    ambiguities: provisionAmbiguities,
    sentenceCount: splitSentences(input.text).length,
  };
}

const HEADING = /^\s*(?:§\s*)?(\d+(?:\.\d+)+)\s*[-–—.:]?\s*(.{0,120})$/;

/**
 * Segment a code extract into provisions by numbered heading. When no heading is
 * found, the caller gets one honestly labelled "unsectioned" provision rather
 * than invented section numbers.
 */
export function segmentRegulation(input: {
  codeRef: string;
  text: string;
  status?: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  sourceUrl?: string | null;
}): RegulationExtraction {
  const lines = input.text.split(/\r?\n/);
  const sections: { sectionNo: string; heading: string; body: string[] }[] = [];
  let current: { sectionNo: string; heading: string; body: string[] } | null = null;
  let preface: string[] = [];

  for (const line of lines) {
    const match = line.match(HEADING);
    if (match) {
      if (current) sections.push(current);
      current = { sectionNo: match[1] ?? "", heading: (match[2] ?? "").trim(), body: [] };
    } else if (current) {
      current.body.push(line);
    } else {
      preface.push(line);
    }
  }
  if (current) sections.push(current);

  const provisions: ProvisionExtraction[] = sections
    .filter((section) => section.body.join(" ").trim().length > 0)
    .map((section) =>
      extractProvision({
        codeRef: input.codeRef,
        sectionNo: section.sectionNo,
        heading: section.heading,
        text: section.body.join("\n").trim(),
      }),
    );

  const ambiguities: CompilerAmbiguity[] = [];
  if (provisions.length === 0) {
    const text = input.text.trim();
    provisions.push(
      extractProvision({
        codeRef: input.codeRef,
        sectionNo: "unsectioned",
        heading: "",
        text,
      }),
    );
    ambiguities.push({
      code: "unsegmented_source",
      message: "No numbered sections were recognised. The extract is treated as one unsectioned provision.",
      severity: "review",
    });
  }
  if (preface.join(" ").trim().length > 0) {
    ambiguities.push({
      code: "unsegmented_source",
      message: "Text before the first numbered section was not attributed to a provision; review it separately.",
      severity: "review",
    });
  }

  return {
    codeRef: input.codeRef,
    status: input.status ?? "draft",
    effectiveFrom: input.effectiveFrom ?? null,
    effectiveTo: input.effectiveTo ?? null,
    sourceUrl: input.sourceUrl ?? null,
    provisions,
    ambiguities,
    requirementCount: provisions.reduce((total, provision) => total + provision.requirements.length, 0),
  };
}
