/**
 * Repeatable synthetic benchmark for the explicit drawing model.
 *
 * Run with: ./node_modules/.bin/tsx scripts/drawing-benchmark.ts
 *
 * The labels are hand-written and the pages are synthetic. A perfect score here
 * means the parser matches its own small fixture, not that it reads real
 * municipal drawings correctly.
 */
import { evaluateDrawingExtraction } from "../packages/document-intelligence/src/drawing/benchmark";
import {
  SYNTHETIC_DRAWING_LABELS,
  SYNTHETIC_DRAWING_PAGES,
} from "../packages/document-intelligence/src/drawing/benchmark-fixtures";

const result = evaluateDrawingExtraction(SYNTHETIC_DRAWING_PAGES, SYNTHETIC_DRAWING_LABELS);
console.log(JSON.stringify(result, null, 2));
