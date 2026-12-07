import { closeDb } from "@civiclayer/database";
import { drainJobs, runNextJob } from "../apps/web/lib/jobs";

/**
 * Standalone worker loop, for deployments that run the web and job processes
 * separately. `npm run worker` starts it.
 */
async function main() {
  console.log("CivicLayer worker starting. Press Ctrl+C to stop.");
  const drained = await drainJobs(100);
  console.log(`Processed ${drained.length} queued job(s) at startup.`);
  let idle = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const outcome = await runNextJob();
    if (outcome) {
      idle = 0;
      console.log(`[${outcome.kind}] ${outcome.ok ? "ok" : "failed"} — ${outcome.message}`);
    } else {
      idle += 1;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    if (idle > 40 && drained.length === 0) {
      console.log("No work for a while; continuing to poll.");
      idle = 0;
    }
  }
}

process.on("SIGINT", () => {
  closeDb();
  process.exit(0);
});

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
