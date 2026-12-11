#!/usr/bin/env node
/**
 * Unified intelligence benchmark.
 *
 *   ./node_modules/.bin/tsx scripts/benchmark-intelligence.ts
 *   ./node_modules/.bin/tsx scripts/benchmark-intelligence.ts --out-dir research/results
 *
 * Runs the deterministic suites and the Golden Dataset, enforces the golden
 * gate, and writes one machine-readable result with versions, sample sizes, and
 * per-case latency. It exits non-zero on any failed case or gate failure.
 *
 * This measures deterministic components on synthetic fixtures. It is not an
 * external-model evaluation and it is not a claim about real municipal data.
 */
import fs from "node:fs";
import path from "node:path";
import {
  BENCHMARK_VERSION,
  evaluateGoldenGate,
  runBenchmark,
  runGoldenBenchmark,
} from "@civiclayer/evaluation";

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function main(): void {
  const generatedAt = new Date().toISOString();
  const deterministic = runBenchmark(generatedAt);
  const golden = runGoldenBenchmark(generatedAt);
  const gate = evaluateGoldenGate(golden);
  const memory = process.memoryUsage();

  const output = {
    benchmarkVersion: BENCHMARK_VERSION,
    goldenDatasetVersion: golden.datasetVersion,
    generatedAt,
    runtime: `${process.release.name} ${process.version} (${process.platform} ${process.arch})`,
    configuration: {
      externalModels: false,
      ocr: false,
      network: false,
      note: "Local deterministic components only. No tenant documents or model keys are used.",
    },
    deterministic,
    golden,
    gate: { passed: gate.passed, reasons: gate.reasons },
    resources: {
      residentMemoryBytesAtEnd: memory.rss,
      heapUsedBytesAtEnd: memory.heapUsed,
      note: "Resident memory sampled once after the run, not a peak measurement.",
    },
  };

  const directory = path.resolve(process.cwd(), argValue("--out-dir") ?? "research/results");
  fs.mkdirSync(directory, { recursive: true });
  const stamp = generatedAt.replace(/[:.]/g, "-");
  const file = path.join(directory, `intelligence-${stamp}.json`);
  fs.writeFileSync(file, `${JSON.stringify(output, null, 2)}\n`, "utf8");

  console.log(`intelligence benchmark ${BENCHMARK_VERSION} on ${output.runtime}`);
  console.log(`golden dataset ${golden.datasetVersion}: ${golden.totals.cases} cases`);

  console.log("\ndeterministic suites");
  for (const suite of deterministic.suites) {
    console.log(
      `  ${suite.suite.padEnd(12)} ${String(suite.passed).padStart(3)}/${String(suite.cases.length).padEnd(3)} passed` +
        (suite.detection
          ? `  TP=${suite.detection.truePositive} FP=${suite.detection.falsePositive} TN=${suite.detection.trueNegative} FN=${suite.detection.falseNegative}`
          : ""),
    );
  }

  console.log("\ngolden by component");
  for (const component of golden.components) {
    console.log(
      `  ${component.component.padEnd(24)} ${String(component.passed).padStart(3)}/${String(component.cases).padEnd(3)}` +
        `  accuracy=${percent(component.accuracy)}  mean=${component.meanLatencyMs.toFixed(2)}ms`,
    );
  }

  console.log("\ngolden by split");
  for (const split of golden.splits) {
    console.log(
      `  ${split.split.padEnd(12)} ${String(split.passed).padStart(3)}/${String(split.cases).padEnd(3)}  accuracy=${percent(split.accuracy)}`,
    );
  }

  for (const entry of golden.cases.filter((row) => !row.passed)) {
    console.log(`  FAIL ${entry.split}/${entry.component}/${entry.caseId}`);
    console.log(`       expected ${entry.expected}; observed ${entry.observed}`);
    if (entry.detail) console.log(`       ${entry.detail}`);
  }

  console.log(`\ngolden gate: ${gate.passed ? "pass" : "fail"}`);
  for (const reason of gate.reasons) console.log(`  ${reason}`);
  console.log(`result written to ${path.relative(process.cwd(), file)}`);

  if (!gate.passed || golden.totals.failed > 0) process.exitCode = 1;
}

main();
