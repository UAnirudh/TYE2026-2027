/**
 * Reproducible experiment: bounded interval reasoning versus point logic.
 *
 * Research question. A drawing dimension is often known only within a stated
 * tolerance. Does classifying a numeric requirement over the verified interval
 * decide cases that three-valued point logic cannot, and does it avoid the
 * unsupported precision of using one point estimate?
 *
 * Baselines.
 *  1. Abstain: a missing or unverified value gives `unable_to_determine`.
 *  2. Point: the midpoint of the interval is treated as the value, which is
 *     what a single extraction does today.
 *
 * Candidate. `compareInterval` classifies the whole interval as entirely true,
 * entirely false, or overlapping the threshold. Overlap abstains.
 *
 * Soundness is checked against a dense sample of the interval: an "entirely
 * true" claim must hold at every sampled point, and an "entirely false" claim
 * must fail at every sampled point. The corpus is synthetic and deterministic.
 *
 * Run: bun run experiment:intervals
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  compareInterval,
  type IntervalDecision,
  type NumericOperator,
  type VerifiedInterval,
} from "../../packages/rules-engine/src/index";

const EXPERIMENT_ID = "EXP-2026-12-10-INTERVAL-REASONING";
const OPS: NumericOperator[] = ["gt", "gte", "lt", "lte"];
const THRESHOLDS = [3, 4.5, 5, 6, 8, 10];
const WIDTHS = [0, 0.25, 0.5];
const OFFSETS = [-2, -1, -0.5, -0.25, 0, 0.25, 0.5, 1, 2];
const SAMPLES = 41;

interface CaseResult {
  op: NumericOperator;
  threshold: number;
  width: number;
  offset: number;
  decision: IntervalDecision;
  /** True when the decision agrees with every sampled point. */
  sound: boolean;
  /** True when a midpoint point-estimate would be wrong at some sampled point. */
  pointUnsupported: boolean;
  pointOutcome: boolean;
  candidateAnswered: boolean;
  candidateRight: boolean;
}

function holds(value: number, op: NumericOperator, threshold: number): boolean {
  if (op === "gt") return value > threshold;
  if (op === "gte") return value >= threshold;
  if (op === "lt") return value < threshold;
  return value <= threshold;
}

function samples(low: number, high: number): number[] {
  if (low === high) return [low];
  const step = (high - low) / (SAMPLES - 1);
  const points: number[] = [];
  for (let index = 0; index < SAMPLES; index += 1) points.push(low + step * index);
  return points;
}

function evaluateCase(op: NumericOperator, threshold: number, width: number, offset: number): CaseResult {
  const centre = threshold + offset;
  const interval: VerifiedInterval = {
    low: Number((centre - width).toFixed(6)),
    high: Number((centre + width).toFixed(6)),
    verification: "verified",
    unit: "ft",
    evidence: ["dver_synthetic:1"],
  };
  const comparison = compareInterval(interval, op, threshold, "doc.dimension_ft");
  const points = samples(interval.low, interval.high);
  const truths = points.map((point) => holds(point, op, threshold));

  let sound = true;
  if (comparison.decision === "entirely_true" && !truths.every(Boolean)) sound = false;
  if (comparison.decision === "entirely_false" && truths.some(Boolean)) sound = false;
  if (comparison.decision === "overlaps_threshold" && !(truths.some(Boolean) && truths.some((value) => !value))) {
    sound = false;
  }

  const candidateAnswered = comparison.decision === "entirely_true" || comparison.decision === "entirely_false";
  const candidateRight =
    candidateAnswered &&
    (comparison.decision === "entirely_true" ? truths.every(Boolean) : truths.every((value) => !value));

  const mid = (interval.low + interval.high) / 2;
  const pointOutcome = holds(mid, op, threshold);
  const pointUnsupported = truths.some((truth) => truth !== pointOutcome);

  return {
    op,
    threshold,
    width,
    offset,
    decision: comparison.decision,
    sound,
    pointUnsupported,
    pointOutcome,
    candidateAnswered,
    candidateRight,
  };
}

function rate(part: number, total: number): number {
  return total === 0 ? 0 : Number((part / total).toFixed(4));
}

function main(): void {
  const args = process.argv.slice(2);
  const registryIndex = args.indexOf("--registry");
  const registryPath =
    registryIndex >= 0 && args[registryIndex + 1]
      ? path.resolve(args[registryIndex + 1] as string)
      : path.resolve("docs/phase18/EXPERIMENTS.json");

  const cases: CaseResult[] = [];
  for (const op of OPS) {
    for (const threshold of THRESHOLDS) {
      for (const width of WIDTHS) {
        for (const offset of OFFSETS) cases.push(evaluateCase(op, threshold, width, offset));
      }
    }
  }

  const total = cases.length;
  const answered = cases.filter((entry) => entry.candidateAnswered).length;
  const candidateWrong = cases.filter((entry) => entry.candidateAnswered && !entry.candidateRight).length;
  const unsound = cases.filter((entry) => !entry.sound).length;
  const pointUnsupported = cases.filter((entry) => entry.pointUnsupported).length;
  const byDecision: Record<string, number> = {};
  for (const entry of cases) byDecision[entry.decision] = (byDecision[entry.decision] ?? 0) + 1;
  const byOp = Object.fromEntries(
    OPS.map((op) => {
      const subset = cases.filter((entry) => entry.op === op);
      return [
        op,
        {
          cases: subset.length,
          answered: subset.filter((entry) => entry.candidateAnswered).length,
          answer_rate: rate(subset.filter((entry) => entry.candidateAnswered).length, subset.length),
          point_unsupported: subset.filter((entry) => entry.pointUnsupported).length,
        },
      ];
    }),
  );

  const summary = {
    cases: total,
    candidate_answered: answered,
    candidate_answer_rate: rate(answered, total),
    candidate_abstained: total - answered,
    candidate_wrong_answers: candidateWrong,
    candidate_accuracy_among_answered: answered === 0 ? 0 : rate(answered - candidateWrong, answered),
    soundness_violations: unsound,
    sample_points_per_case: SAMPLES,
    decisions: byDecision,
    by_operator: byOp,
    abstain_baseline_answered: 0,
    point_baseline_answered: total,
    point_baseline_unsupported_claims: pointUnsupported,
    point_baseline_unsupported_rate: rate(pointUnsupported, total),
    coverage_gain_over_abstain: answered,
  };

  console.log("Interval reasoning experiment");
  console.log(`Experiment: ${EXPERIMENT_ID}`);
  console.log(`Cases: ${total} (${OPS.length} operators, ${THRESHOLDS.length} thresholds, ${WIDTHS.length} widths, ${OFFSETS.length} offsets)`);
  console.log("");
  console.log("Operator".padEnd(10), "cases".padStart(7), "answered".padStart(10), "rate".padStart(8), "unsupported point".padStart(18));
  for (const [op, counts] of Object.entries(summary.by_operator)) {
    console.log(
      op.padEnd(10),
      String(counts.cases).padStart(7),
      String(counts.answered).padStart(10),
      counts.answer_rate.toFixed(3).padStart(8),
      String(counts.point_unsupported).padStart(18),
    );
  }
  console.log("");
  console.log(`Candidate answered: ${answered}/${total} (${(summary.candidate_answer_rate * 100).toFixed(1)}%), wrong: ${candidateWrong}`);
  console.log(`Abstain baseline answered: 0/${total}`);
  console.log(`Point baseline unsupported claims: ${pointUnsupported}/${total} (${(summary.point_baseline_unsupported_rate * 100).toFixed(1)}%)`);
  console.log(`Soundness violations against ${SAMPLES} samples per case: ${unsound}`);

  const registry = {
    registry_version: "2026-12-10.experiments-v1",
    generated_at: "2026-12-10",
    experiments: [
      {
        experiment_id: EXPERIMENT_ID,
        research_question:
          "Does bounded interval reasoning over verified measurements decide numeric requirements that three-valued point logic cannot, without making unsupported claims?",
        hypothesis:
          "Classifying a requirement over the whole verified interval settles cases that abstain today, and abstains on intervals that cross the threshold, so every answer it gives is supported.",
        baseline:
          "Two existing behaviours: abstain when the value is missing or unverified, and treat one extracted point estimate as the value. No external model is involved.",
        candidate_method:
          "compareInterval: conservative bound test over a verified interval with an evidence pointer; entirely-true and entirely-false decide, overlap abstains.",
        dataset_version: `synthetic-interval-corpus-2026-12-10 (${total} cases from ${OPS.length} operators x ${THRESHOLDS.length} thresholds x ${WIDTHS.length} widths x ${OFFSETS.length} offsets)`,
        model_version: "No model. Deterministic interval arithmetic.",
        evaluation_metrics: [
          "candidate answer rate",
          "wrong candidate answers",
          "soundness violations against dense interval samples",
          "unsupported point-estimate claims",
        ],
        actual_results: summary,
        limitations: [
          "Synthetic cases over the supported numeric operators only; no municipal drawings or measurements.",
          "The interval is assumed verified and correctly bounded. Bound extraction accuracy is not tested here.",
          "The classifier is conservative: an exclusive bound equal to the threshold abstains rather than decides.",
          "Abstaining on overlap is a product choice, not a legal interpretation.",
        ],
        reproduction_command: "bun run experiment:intervals",
        implementation_decision:
          "Keep the module available to the review path and the rule-migration review. Do not use it to decide a requirement without verified bounds and a person's review of unsupported cases.",
      },
    ],
  };

  mkdirSync(path.dirname(registryPath), { recursive: true });
  writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
  console.log(`\nWrote ${registryPath}`);

  const failed = unsound > 0 || candidateWrong > 0 || answered === 0;
  if (failed) {
    console.error(
      "Experiment failed its acceptance criteria: interval decisions must be sound, every answered case must be right, and at least one case must be answered.",
    );
    process.exit(1);
  }
  console.log("Experiment passed: every interval decision was sound against sampled values and no answered case was wrong.");
}

main();
