/**
 * Reproducible experiment: does the wired range refine a single-sheet outcome,
 * and only when the readings disagree?
 *
 * The review pipeline used to read one value per field. With the Phase 18
 * wiring, two or more located readings in one unit become a verified range and
 * the rule is evaluated over the whole range. This experiment measures that
 * refinement against the point evaluator on a deterministic synthetic corpus:
 *
 *  - how often two sheets disagree about the requirement;
 *  - how often the range abstains when they disagree;
 *  - whether the range ever changes a decision when the readings agree.
 *
 * The corpus is synthetic. It measures the wiring logic, not extraction
 * accuracy, and makes no legal interpretation.
 *
 * Run: bun run experiment:bounds
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  evaluateRule,
  evaluateRuleWithIntervals,
  type ComplianceRule,
  type Fact,
  type NumericOperator,
} from "../../packages/rules-engine/src/index";

const EXPERIMENT_ID = "EXP-2026-12-11-BOUND-REFINEMENT";
const KEY = "doc.front_setback_ft";
const OPS: NumericOperator[] = ["gt", "gte", "lt", "lte"];
const THRESHOLDS = [3, 4.5, 5, 6, 8, 10];
const WIDTHS = [0.25, 0.5, 1];
const OFFSETS = [-2, -1, -0.5, 0, 0.5, 1, 2];

interface CaseResult {
  op: NumericOperator;
  threshold: number;
  width: number;
  offset: number;
  lowOutcome: string;
  highOutcome: string;
  rangeOutcome: string;
  readingsAgree: boolean;
  abstained: boolean;
  keptOutcome: boolean;
  wrongRefinement: boolean;
}

function rule(op: NumericOperator, threshold: number): ComplianceRule {
  return {
    key: "SETBACK-EXPERIMENT",
    name: "Front setback experiment",
    description: "",
    category: "zoning",
    severity: "high",
    requirementKey: "front_setback",
    version: 1,
    logic: {
      requires: [KEY],
      all: [{ fact: KEY, op, value: threshold, label: "Front setback" }],
      outcomeWhenPass: "satisfied",
      outcomeWhenFail: "potential_noncompliance",
      passMessage: "The front setback meets the minimum.",
      failMessage: "The front setback is below the minimum.",
    },
  };
}

function pointFact(value: number): Fact {
  return {
    key: KEY,
    label: "Front setback",
    value,
    unit: "ft",
    source: "document",
    confidence: "verified",
    documentVersionId: "dver_point",
    pageNo: 1,
  };
}

function rangeFact(low: number, high: number): Fact {
  return {
    key: KEY,
    label: "Front setback",
    value: low,
    unit: "ft",
    source: "document",
    confidence: "verified",
    documentVersionId: "dver_site",
    pageNo: 1,
    bounds: { low, high },
    evidence: ["dver_site:1", "dver_floor:1"],
  };
}

function evaluateCase(op: NumericOperator, threshold: number, width: number, offset: number): CaseResult {
  const centre = threshold + offset;
  const low = Number((centre - width).toFixed(6));
  const high = Number((centre + width).toFixed(6));
  const definition = rule(op, threshold);
  const lowOutcome = evaluateRule(definition, { [KEY]: pointFact(low) }).outcome;
  const highOutcome = evaluateRule(definition, { [KEY]: pointFact(high) }).outcome;
  const rangeOutcome = evaluateRuleWithIntervals(definition, { [KEY]: rangeFact(low, high) }).outcome;
  const readingsAgree = lowOutcome === highOutcome;
  const abstained = rangeOutcome === "unable_to_determine";
  const keptOutcome =
    !abstained && rangeOutcome === lowOutcome && rangeOutcome === highOutcome;
  return {
    op,
    threshold,
    width,
    offset,
    lowOutcome,
    highOutcome,
    rangeOutcome,
    readingsAgree,
    abstained,
    keptOutcome,
    wrongRefinement: !abstained && !keptOutcome,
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
      : path.resolve("docs/phase19/EXPERIMENTS.json");

  const cases: CaseResult[] = [];
  for (const op of OPS) {
    for (const threshold of THRESHOLDS) {
      for (const width of WIDTHS) {
        for (const offset of OFFSETS) cases.push(evaluateCase(op, threshold, width, offset));
      }
    }
  }

  const total = cases.length;
  const disagree = cases.filter((entry) => !entry.readingsAgree).length;
  const abstained = cases.filter((entry) => entry.abstained).length;
  const kept = cases.filter((entry) => entry.keptOutcome).length;
  const wrong = cases.filter((entry) => entry.wrongRefinement).length;
  const abstainedWhenAgree = cases.filter((entry) => entry.abstained && entry.readingsAgree).length;
  const disagreementNotAbstained = cases.filter((entry) => !entry.readingsAgree && !entry.abstained).length;
  const byOp = Object.fromEntries(
    OPS.map((op) => {
      const subset = cases.filter((entry) => entry.op === op);
      return [
        op,
        {
          cases: subset.length,
          readings_disagree: subset.filter((entry) => !entry.readingsAgree).length,
          range_abstained: subset.filter((entry) => entry.abstained).length,
          kept_outcome: subset.filter((entry) => entry.keptOutcome).length,
        },
      ];
    }),
  );

  const summary = {
    cases: total,
    readings_disagree: disagree,
    readings_disagree_rate: rate(disagree, total),
    range_abstained: abstained,
    range_abstained_rate: rate(abstained, total),
    range_kept_outcome: kept,
    single_sheet_unsupported_decisions: disagree,
    wrong_refinements: wrong,
    abstained_when_readings_agree: abstainedWhenAgree,
    disagreement_not_abstained: disagreementNotAbstained,
    by_operator: byOp,
  };

  console.log("Bound refinement experiment");
  console.log(`Experiment: ${EXPERIMENT_ID}`);
  console.log(`Cases: ${total} (${OPS.length} operators, ${THRESHOLDS.length} thresholds, ${WIDTHS.length} widths, ${OFFSETS.length} offsets)`);
  console.log("");
  console.log("Operator".padEnd(10), "cases".padStart(7), "disagree".padStart(10), "abstained".padStart(11), "kept".padStart(7));
  for (const [op, counts] of Object.entries(summary.by_operator)) {
    console.log(
      op.padEnd(10),
      String(counts.cases).padStart(7),
      String(counts.readings_disagree).padStart(10),
      String(counts.range_abstained).padStart(11),
      String(counts.kept_outcome).padStart(7),
    );
  }
  console.log("");
  console.log(
    `Two readings disagree: ${disagree}/${total} (${(summary.readings_disagree_rate * 100).toFixed(1)}%); the range abstained on ${abstained}.`,
  );
  console.log(`Range kept the point outcome: ${kept}/${total}.`);
  console.log(`Wrong refinements: ${wrong}. Abstained when readings agreed: ${abstainedWhenAgree}.`);
  console.log(`Disagreement left decided: ${disagreementNotAbstained}.`);

  const registry = {
    registry_version: "2026-12-11.experiments-v1",
    generated_at: "2026-12-11",
    experiments: [
      {
        experiment_id: EXPERIMENT_ID,
        research_question:
          "When two located sheets state different values for one numeric field, does evaluating the verified range abstain exactly where a single sheet would assert an unsupported outcome?",
        hypothesis:
          "The range abstains only when the readings disagree about the requirement, and it never changes a decision when both readings agree.",
        baseline:
          "The point evaluator run on each reading separately. No external model is involved.",
        candidate_method:
          "evaluateRuleWithIntervals over a verified fact with bounds and one evidence pointer per reading.",
        dataset_version: `synthetic-bound-corpus-2026-12-11 (${total} cases from ${OPS.length} operators x ${THRESHOLDS.length} thresholds x ${WIDTHS.length} widths x ${OFFSETS.length} offsets)`,
        model_version: "No model. Deterministic rule and interval arithmetic.",
        evaluation_metrics: [
          "cases where the two readings disagree",
          "range abstentions",
          "range outcomes that keep the point outcome",
          "wrong refinements (decision changed while readings agree)",
        ],
        actual_results: summary,
        limitations: [
          "Synthetic two-reading cases over the four supported numeric operators; no municipal drawings.",
          "The readings are assumed verified, located, and in one unit. Extraction and unit accuracy are not tested.",
          "Only one condition per rule is exercised; conjunctions are covered by unit tests, not this corpus.",
          "Abstaining on a crossing range is a product choice, not a legal interpretation.",
        ],
        reproduction_command: "bun run experiment:bounds",
        implementation_decision:
          "Keep the wiring: a range may turn a decisive point outcome into an abstention only when the readings disagree.",
      },
    ],
  };

  mkdirSync(path.dirname(registryPath), { recursive: true });
  writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
  console.log(`\nWrote ${registryPath}`);

  const failed =
    wrong > 0 || abstainedWhenAgree > 0 || disagreementNotAbstained > 0 || abstained !== disagree || total === 0;
  if (failed) {
    console.error(
      "Experiment failed its acceptance criteria: the range must abstain exactly when the two readings disagree and must never change an agreed decision.",
    );
    process.exit(1);
  }
  console.log("Experiment passed: the range abstained exactly where the readings disagreed and kept every agreed outcome.");
}

main();
