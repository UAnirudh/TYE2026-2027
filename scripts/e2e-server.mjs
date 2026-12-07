import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = process.env.E2E_PORT ?? "3210";
const databasePath = path.join(root, "data", "e2e", "civiclayer-e2e.db");
const storagePath = path.join(root, "data", "e2e", "storage");
const buildId = path.join(root, "apps", "web", ".next", "BUILD_ID");

if (!fs.existsSync(buildId)) {
  console.error("No production build found. Run `next build` in apps/web before `playwright test`.");
  process.exit(1);
}

for (const suffix of ["", "-wal", "-shm"]) {
  const target = `${databasePath}${suffix}`;
  if (fs.existsSync(target)) fs.rmSync(target);
}
fs.rmSync(storagePath, { recursive: true, force: true });
fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const env = {
  ...process.env,
  DATABASE_PATH: databasePath,
  STORAGE_LOCAL_DIR: storagePath,
  JOBS_ENABLED: "false",
  NEXT_TELEMETRY_DISABLED: "1",
};

console.log(`[e2e] seeding isolated database at ${databasePath}`);
const seed = spawnSync(process.execPath, ["--import", "tsx", "scripts/seed.ts"], {
  cwd: root,
  env,
  stdio: "inherit",
});
if (seed.status !== 0) {
  console.error(`[e2e] seed failed with exit status ${seed.status ?? "unknown"}`);
  process.exit(seed.status ?? 1);
}

const nextCli = path.join(root, "node_modules", "next", "dist", "bin", "next");
console.log(`[e2e] starting production server on http://127.0.0.1:${port}`);
const server = spawn(
  process.execPath,
  [nextCli, "start", "--hostname", "127.0.0.1", "--port", String(port)],
  {
    cwd: path.join(root, "apps", "web"),
    env,
    stdio: "inherit",
  },
);

let stopping = false;
function stop(signal, code = 0) {
  if (stopping) return;
  stopping = true;
  if (!server.killed) server.kill(signal);
  setTimeout(() => process.exit(code), 500).unref();
}

process.on("SIGINT", () => stop("SIGINT", 130));
process.on("SIGTERM", () => stop("SIGTERM", 143));
server.on("error", (error) => {
  console.error("[e2e] server failed to start:", error);
  process.exit(1);
});
server.on("exit", (code, signal) => {
  if (stopping) return;
  console.error(`[e2e] server exited unexpectedly (${signal ?? code ?? "unknown"})`);
  process.exit(code ?? 1);
});
