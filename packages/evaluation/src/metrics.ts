/**
 * Metrics.
 *
 * Ratios over fixture sets. A metric that has no denominator returns null
 * rather than 0 or 1, because "nothing was predicted" is not the same as
 * "everything was wrong" or "everything was right".
 */

export interface BinaryCounts {
  truePositive: number;
  falsePositive: number;
  trueNegative: number;
  falseNegative: number;
}

export function binaryCounts(rows: { expected: boolean; observed: boolean }[]): BinaryCounts {
  const counts: BinaryCounts = { truePositive: 0, falsePositive: 0, trueNegative: 0, falseNegative: 0 };
  for (const row of rows) {
    if (row.expected && row.observed) counts.truePositive += 1;
    else if (row.expected && !row.observed) counts.falseNegative += 1;
    else if (!row.expected && row.observed) counts.falsePositive += 1;
    else counts.trueNegative += 1;
  }
  return counts;
}

export function precision(counts: BinaryCounts): number | null {
  const denominator = counts.truePositive + counts.falsePositive;
  return denominator === 0 ? null : counts.truePositive / denominator;
}

export function recall(counts: BinaryCounts): number | null {
  const denominator = counts.truePositive + counts.falseNegative;
  return denominator === 0 ? null : counts.truePositive / denominator;
}

export function f1(counts: BinaryCounts): number | null {
  const p = precision(counts);
  const r = recall(counts);
  if (p === null || r === null || p + r === 0) return null;
  return (2 * p * r) / (p + r);
}

/** Simple pass ratio, used for suites that are assertions rather than detections. */
export function ratio(passed: number, total: number): number {
  return total === 0 ? 0 : passed / total;
}

export function roundTo(value: number, decimals = 4): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
