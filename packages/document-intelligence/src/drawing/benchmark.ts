import { buildDrawingModel } from "./model";
import type { DrawingPageInput } from "./types";
import type { DrawingBenchmarkLabels } from "./benchmark-fixtures";

/**
 * A small synthetic benchmark for the drawing model. It measures extraction
 * against hand-written labels, not real municipal drawings.
 */

export interface DrawingBenchmarkResult {
  dataset: string;
  pages: number;
  measurements: {
    expected: number;
    extracted: number;
    matched: number;
    precision: number;
    recall: number;
  };
  references: {
    expected: number;
    extracted: number;
    matched: number;
    precision: number;
    recall: number;
    unresolved: number;
  };
  sheets: {
    expected: number;
    matched: number;
    accuracy: number;
  };
  titlesFromIndex: {
    expected: number;
    matched: number;
  };
  ocrTextMeasurements: {
    expected: number;
    matched: number;
  };
  rejectedMeasurements: number;
  ignoredRatioLines: {
    expected: number;
    actual: number;
    matched: boolean;
  };
  contradictions: number;
  indexEntries: number;
  limitations: string;
}

function ratio(numerator: number, denominator: number): number {
  return denominator === 0 ? 1 : Math.round((numerator / denominator) * 10_000) / 10_000;
}

export function evaluateDrawingExtraction(
  pages: DrawingPageInput[],
  labels: DrawingBenchmarkLabels,
): DrawingBenchmarkResult {
  const model = buildDrawingModel(pages);
  const measurements = model.sheets.flatMap((sheet) => sheet.measurements);
  const usedMeasurements = new Set<string>();
  let matchedMeasurements = 0;

  for (const expected of labels.measurements) {
    const found = measurements.find(
      (measurement) =>
        !usedMeasurements.has(measurement.id) &&
        measurement.pageNo === expected.pageNo &&
        Math.abs(measurement.millimetres - expected.millimetres) <= 0.5 &&
        (!expected.labelIncludes ||
          (measurement.label ?? "").toUpperCase().includes(expected.labelIncludes.toUpperCase())),
    );
    if (found) {
      usedMeasurements.add(found.id);
      matchedMeasurements += 1;
    }
  }

  const references = model.sheets.flatMap((sheet) => sheet.references);
  const usedReferences = new Set<string>();
  let matchedReferences = 0;

  for (const expected of labels.references) {
    const found = references.find(
      (reference) =>
        !usedReferences.has(reference.id) &&
        reference.pageNo === expected.pageNo &&
        reference.targetSheetKey === expected.targetSheetKey &&
        (!expected.kind || reference.kind === expected.kind),
    );
    if (found) {
      usedReferences.add(found.id);
      matchedReferences += 1;
    }
  }

  const expectedPages = Object.keys(labels.sheetNumbersByPage);
  let matchedSheets = 0;
  for (const pageKey of expectedPages) {
    const pageNo = Number(pageKey);
    const sheet = model.sheets.find((candidate) => candidate.pageNo === pageNo);
    if ((sheet?.sheetNumber ?? null) === labels.sheetNumbersByPage[pageNo]) matchedSheets += 1;
  }

  const titlePages = Object.keys(labels.titlesFromIndexByPage);
  let matchedTitles = 0;
  for (const pageKey of titlePages) {
    const pageNo = Number(pageKey);
    const sheet = model.sheets.find((candidate) => candidate.pageNo === pageNo);
    if (
      sheet?.titleSource === "index_inferred" &&
      sheet.title?.toUpperCase() === labels.titlesFromIndexByPage[pageNo].toUpperCase()
    ) {
      matchedTitles += 1;
    }
  }

  const ocrExpected = labels.measurements.filter((expected) => expected.pageNo === 3);
  const ocrMatched = ocrExpected.filter((expected) =>
    measurements.some(
      (measurement) =>
        measurement.pageNo === 3 &&
        measurement.method === "ocr_text" &&
        Math.abs(measurement.millimetres - expected.millimetres) <= 0.5,
    ),
  ).length;

  return {
    dataset: labels.dataset,
    pages: model.pageCount,
    measurements: {
      expected: labels.measurements.length,
      extracted: measurements.length,
      matched: matchedMeasurements,
      precision: ratio(matchedMeasurements, measurements.length),
      recall: ratio(matchedMeasurements, labels.measurements.length),
    },
    references: {
      expected: labels.references.length,
      extracted: references.length,
      matched: matchedReferences,
      precision: ratio(matchedReferences, references.length),
      recall: ratio(matchedReferences, labels.references.length),
      unresolved: references.filter((reference) => !reference.resolved).length,
    },
    sheets: {
      expected: expectedPages.length,
      matched: matchedSheets,
      accuracy: ratio(matchedSheets, expectedPages.length),
    },
    titlesFromIndex: {
      expected: titlePages.length,
      matched: matchedTitles,
    },
    ocrTextMeasurements: {
      expected: ocrExpected.length,
      matched: ocrMatched,
    },
    rejectedMeasurements: model.stats.rejectedMeasurements,
    ignoredRatioLines: {
      expected: labels.ignoredRatioLines,
      actual: model.stats.ignoredRatioLines,
      matched: model.stats.ignoredRatioLines === labels.ignoredRatioLines,
    },
    contradictions: model.stats.contradictions,
    indexEntries: model.stats.indexEntries,
    limitations:
      "Eight synthetic pages written by the repository authors. It measures this parser against its own labels and is not evidence of real-world drawing accuracy.",
  };
}
