import fs from "node:fs";
import path from "node:path";
import { closeDb, databaseFile, repoRoot } from "@civiclayer/database";
import { ensureSeeded } from "../apps/web/lib/seed";

async function main() {
  closeDb();
  const file = databaseFile();
  for (const suffix of ["", "-wal", "-shm"]) {
    const target = `${file}${suffix}`;
    if (fs.existsSync(target)) fs.rmSync(target);
  }
  const storage = path.resolve(repoRoot(), process.env.STORAGE_LOCAL_DIR ?? "data/storage");
  if (fs.existsSync(storage)) fs.rmSync(storage, { recursive: true, force: true });
  const result = await ensureSeeded(true);
  closeDb();
  console.log(
    `Demo reset complete: ${result.permits} permits, ${result.documents} documents, ${result.findings} findings.`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
