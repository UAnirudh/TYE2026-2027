#!/usr/bin/env node
/**
 * Run the deterministic municipal lifecycle simulation.
 *
 *   node --require ./scripts/simulation/patch-server-only.cjs --import tsx \
 *     scripts/simulate-municipality.ts --applications 100 --seed 20261210
 *
 * Each run creates an isolated SQLite database and local storage directory
 * under data/simulations/, seeds the fictional Cedarbrook configuration, and
 * drives every generated application through the real services. The normal demo
 * database and storage are never used.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argValue(name: string): string | null {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}

function positiveInt(value: string | null, fallback: number, label: string): number {
  if (value === null) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${label} must be a positive integer. Received "${value}".`);
  }
  return parsed;
}

async function main(): Promise<void> {
  const applications = positiveInt(argValue("--applications"), 100, "--applications");
  const seed = positiveInt(argValue("--seed"), 20261210, "--seed");
  const outDir = path.resolve(root, argValue("--out-dir") ?? path.join("data", "simulations", `${applications}-${seed}`));
  const databasePath = path.join(outDir, "civiclayer.db");
  const storageDir = path.join(outDir, "storage");

  fs.mkdirSync(outDir, { recursive: true });

  // The database module caches its connection on first use, so the paths must be
  // set before the runner (and therefore the database package) is imported.
  process.env.DATABASE_PATH = databasePath;
  process.env.STORAGE_LOCAL_DIR = storageDir;
  process.env.EMAIL_OUTBOX_DIR = path.join(outDir, "outbox");
  process.env.JOBS_ENABLED = "false";
  process.env.NODE_ENV = "test";

  const { runSimulation } = await import("../apps/web/lib/simulation/runner");
  const report = await runSimulation({ applications, seed, outDir, databasePath, storageDir });

  console.log("");
  console.log("CivicLayer municipal simulation");
  console.log("───────────────────────────────");
  console.log(`applications:        ${report.requested}`);
  console.log(`seed / as-of:        ${report.seed} / ${report.asOf.slice(0, 10)}`);
  console.log(`permits created:     ${report.totals.permitsCreated}`);
  console.log(`completed:           ${report.totals.permitsCompleted}`);
  console.log(`withdrawn:           ${report.totals.permitsWithdrawn}`);
  console.log(`correction notices:  ${report.totals.correctionNotices}`);
  console.log(`document versions:   ${report.totals.documentVersions}`);
  console.log(`processing failures: ${report.totals.processingFailures} (recovered)`);
  console.log(`expected rejections: ${report.totals.expectedRejections}`);
  console.log(`throughput:          ${report.performance.applicationsPerSecond}/s (${report.performance.millisecondsPerApplication} ms each)`);
  console.log("");
  console.log("Scenario outcomes");
  for (const [scenario, outcome] of Object.entries(report.outcomes)) {
    console.log(
      `  ${scenario.padEnd(24)} ${String(outcome.completed).padStart(5)} done  ${String(outcome.failed).padStart(4)} failed  ${String(outcome.violations).padStart(5)} violations`,
    );
  }
  console.log("");
  console.log(`integrity:           ${report.totals.integrityViolations} violation(s) across ${report.totals.permitsCreated} simulated permit(s)`);
  if (Object.keys(report.violationsByCode).length > 0) {
    for (const [code, total] of Object.entries(report.violationsByCode).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${code.padEnd(30)} ${total}`);
    }
    for (const entry of report.violations.slice(0, 5)) {
      console.log(`  example: ${entry.permitId ?? "tenant"} ${entry.message}`);
    }
  }
  console.log(`audit chain:         ${report.audit.message}`);

  if (report.failures.length > 0) {
    console.log("");
    console.log(`Failures (${report.failures.length} recorded)`);
    for (const failure of report.failures.slice(0, 10)) {
      console.log(`  #${failure.index} ${failure.scenario} ${failure.permitId ?? ""}: ${failure.message}`);
    }
  }

  console.log("");
  console.log(`Isolated database:   ${path.relative(root, databasePath)}`);
  console.log(`Report:              ${path.relative(root, path.join(outDir, "report.json"))}`);

  if (report.totals.integrityViolations > 0 || report.failures.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
