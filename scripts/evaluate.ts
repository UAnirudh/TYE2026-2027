#!/usr/bin/env node
/**
 * Run the deterministic benchmark and write its result.
 *
 * Usage:
 *   ./node_modules/.bin/tsx scripts/evaluate.ts
 *   ./node_modules/.bin/tsx scripts/evaluate.ts --baseline research/results/<file>.json
 *
 * Exits non-zero when any fixture fails, so it can be used as a gate.
 */
import fs from "node:fs";
import path from "node:path";
import { evaluateRegressionGate, runBenchmark, type BenchmarkResult } from "@civiclayer/evaluation";

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}

function readBaseline(file: string): BenchmarkResult {
  const resolved = path.resolve(process.cwd(), file);
  return JSON.parse(fs.readFileSync(resolved, "utf8")) as BenchmarkResult;
}

function main(): void {
  const result = runBenchmark();
  const directory = path.resolve(process.cwd(), argValue("--out-dir") ?? "research/results");
  fs.mkdirSync(directory, { recursive: true });

  const stamp = result.generatedAt.replace(/[:.]/g, "-");
  const file = path.join(directory, `benchmark-${stamp}.json`);
  fs.writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`, "utf8");

  console.log(`benchmark ${result.benchmarkVersion} on ${result.runtime}`);
  for (const suite of result.suites) {
    console.log(
      `  ${suite.suite.padEnd(12)} ${String(suite.passed).padStart(3)}/${String(suite.cases.length).padEnd(3)} passed` +
        (suite.detection
          ? `  TP=${suite.detection.truePositive} FP=${suite.detection.falsePositive} TN=${suite.detection.trueNegative} FN=${suite.detection.falseNegative}`
          : ""),
    );
    for (const entry of suite.cases.filter((item) => !item.passed)) {
      console.log(`    FAIL ${entry.caseId}: expected ${entry.expected}, observed ${entry.observed}`);
      if (entry.detail) console.log(`         ${entry.detail}`);
    }
  }
  console.log(`  total        ${result.totals.passed}/${result.totals.cases} passed`);
  console.log(`result written to ${path.relative(process.cwd(), file)}`);

  const baselineFile = argValue("--baseline");
  if (baselineFile) {
    const decision = evaluateRegressionGate(readBaseline(baselineFile), result);
    console.log(`gate: ${decision.passed ? "pass" : "fail"} (${decision.reasons.join(" ")})`);
    for (const regression of decision.regressions) {
      console.log(`  regression ${regression.suite}:${regression.caseId}`);
    }
    if (!decision.passed) process.exitCode = 1;
  }

  if (result.totals.failed > 0) process.exitCode = 1;
}

main();
