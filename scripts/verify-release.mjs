// Unified release verification.
//
//   node scripts/verify-release.mjs
//
// Runs every executable gate in dependency order and prints a result table. A
// skipped or externally blocked check is never counted as a pass. Exit status is
// non-zero when an executed gate fails.
//
// The hosted deployment, external AI providers, independent accessibility and
// security assessments, and load testing are not available in this repository.
// They are listed as not verified instead of being hidden.

import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nodeBin = process.execPath;
const results = [];

function human(seconds) {
  return seconds < 0.1 ? "<0.1s" : `${seconds.toFixed(1)}s`;
}

function readPackageVersion() {
  try {
    return JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version ?? "0.1.0";
  } catch {
    return "unknown";
  }
}

function shortCommit() {
  const result = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "unknown";
}

function run(name, args, options = {}) {
  const started = Date.now();
  console.log(`\n── ${name} ──`);
  const result = spawnSync(nodeBin, args, {
    cwd: options.cwd ?? root,
    stdio: "inherit",
    timeout: options.timeout ?? 900_000,
    env: { ...process.env, NODE_ENV: options.nodeEnv ?? process.env.NODE_ENV ?? "test" },
  });
  const duration = (Date.now() - started) / 1000;
  if (result.error) {
    results.push({ name, status: "FAIL", duration, detail: result.error.message });
    return false;
  }
  if (result.signal) {
    results.push({ name, status: "FAIL", duration, detail: `stopped by ${result.signal}` });
    return false;
  }
  if (result.status !== 0) {
    results.push({ name, status: "FAIL", duration, detail: `exit ${result.status}` });
    return false;
  }
  results.push({ name, status: "PASS", duration, detail: "" });
  return true;
}

function record(name, status, detail) {
  results.push({ name, status, duration: 0, detail });
}

/* ------------------------------- environment ------------------------------ */

console.log("CivicLayer release verification");
console.log(`Commit:  ${shortCommit()}`);
console.log(`Version: ${readPackageVersion()}`);
console.log(`Node:    ${process.version} (${process.platform} ${process.arch})`);

const nodeMajor = Number(process.version.replace(/^v/, "").split(".")[0]);
const environmentProblems = [];
if (!Number.isFinite(nodeMajor) || nodeMajor < 24) environmentProblems.push("Node.js 24 or newer is required");
if (!existsSync(path.join(root, "apps", "web", "public", "vendor", "pdf.worker.min.mjs"))) {
  environmentProblems.push("PDF.js worker asset is missing from apps/web/public/vendor");
}
try {
  accessSync(path.join(root, "data"), constants.W_OK);
} catch {
  environmentProblems.push("data/ is not writable");
}
if (!existsSync(path.join(root, "apps", "web", ".next", "BUILD_ID"))) {
  // Not a problem before the build stage; recorded as information only.
  console.log("Build:   no production build yet; the build stage will create it.");
}
if (environmentProblems.length > 0) {
  record("environment", "FAIL", environmentProblems.join("; "));
  console.error(`\nEnvironment check failed: ${environmentProblems.join("; ")}`);
} else {
  record("environment", "PASS", `Node ${process.version}, PDF.js worker present, data/ writable`);
}

/* --------------------------------- gates ---------------------------------- */

run("lint", [
  path.join(root, "node_modules", "eslint", "bin", "eslint.js"),
  "apps/web/**/*.{ts,tsx}",
  "packages/**/*.ts",
  "--max-warnings=0",
]);

run("typecheck", [
  path.join(root, "node_modules", "typescript", "bin", "tsc"),
  "-p",
  "apps/web/tsconfig.json",
  "--noEmit",
]);

run("unit tests", [path.join(root, "node_modules", "vitest", "vitest.mjs"), "run"]);

const buildOk = run(
  "production build",
  [path.join(root, "node_modules", "next", "dist", "bin", "next"), "build"],
  { cwd: path.join(root, "apps", "web"), nodeEnv: "production" },
);

if (buildOk) {
  run("browser end-to-end", [path.join(root, "node_modules", "@playwright", "test", "cli.js"), "test"], {
    timeout: 900_000,
  });
} else {
  record("browser end-to-end", "SKIP", "production build failed");
}

run("drawing benchmark", [
  "--import",
  "tsx",
  path.join(root, "scripts", "drawing-benchmark.ts"),
]);

// The local deterministic benchmark is the configured AI-evaluation gate. Its
// timestamped output goes to a temporary directory so release verification does
// not leave generated files in the repository.
const evaluationDir = mkdtempSync(path.join(tmpdir(), "civiclayer-evaluation-"));
try {
  const experimentPath = path.join(evaluationDir, "experiments.json");
  const experimentOk = run("assessment experiment", [
    "--import",
    "tsx",
    path.join(root, "scripts", "experiments", "assessment-verification.ts"),
    "--registry",
    experimentPath,
  ]);
  if (!experimentOk) record("AI evaluation (local)", "SKIP", "the assessment experiment failed");
  else
    run("AI evaluation (local)", [
      "--import",
      "tsx",
      path.join(root, "scripts", "evaluate.ts"),
      "--out-dir",
      evaluationDir,
    ]);
  run("intelligence benchmark", [
    "--import",
    "tsx",
    path.join(root, "scripts", "benchmark-intelligence.ts"),
    "--out-dir",
    evaluationDir,
  ]);
} finally {
  rmSync(evaluationDir, { recursive: true, force: true });
}

run("static showcase", [path.join(root, "scripts", "check-site.mjs")]);

/* ---------------------------- not verified -------------------------------- */

const notVerified = [
  ["BLOCKED", "hosted deployment", "no authorised application deployment; GitHub Pages hosts the static showcase only"],
  ["BLOCKED", "external AI evaluation", "no authorised external model provider is configured"],
  ["BLOCKED", "accessibility audit", "the browser sweep is automated only; no independent audit was performed"],
  ["BLOCKED", "security assessment", "no independent penetration test was performed"],
  ["BLOCKED", "load and capacity test", "no capacity harness or production-scale dataset"],
  ["SKIPPED", "database migration", "the schema is created at startup; there is no migration tool to verify"],
  ["SKIPPED", "real drawing accuracy", "no authorised municipal plan set; the drawing benchmark is synthetic"],
];

/* -------------------------------- report ---------------------------------- */

console.log("\nRelease verification summary");
console.log("─".repeat(72));
for (const result of results) {
  const suffix = result.detail ? `  ${result.detail}` : "";
  console.log(`${result.status.padEnd(5)}  ${result.name.padEnd(24)} ${human(result.duration).padStart(7)}${suffix}`);
}

console.log("\nNot verified (never counted as a pass)");
for (const [status, name, detail] of notVerified) {
  console.log(`${status.padEnd(8)}  ${name}: ${detail}`);
}

const failed = results.filter((result) => result.status === "FAIL").length;
const passed = results.filter((result) => result.status === "PASS").length;
const skippedGates = results.filter((result) => result.status === "SKIP").length;
const blocked = notVerified.filter(([status]) => status === "BLOCKED").length;
const unavailable = notVerified.filter(([status]) => status === "SKIPPED").length;
console.log(
  `\nResult: ${passed} passed, ${failed} failed, ${skippedGates} executed gates skipped. ` +
    `${notVerified.length} checks are not verified (${blocked} blocked, ${unavailable} unavailable).`,
);

if (failed > 0) {
  console.error("Release verification failed.");
  process.exit(1);
}
console.log("Every executed release gate passed. This is not a production certification.");
