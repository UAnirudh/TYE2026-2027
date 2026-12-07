import "server-only";

/**
 * One-time server bootstrap: migrate + seed the demo tenant, then start the
 * in-process job runner.
 *
 * This deliberately lives outside instrumentation.ts. Next compiles
 * instrumentation for both the Node and Edge runtimes, and the Edge bundle
 * cannot resolve `node:crypto`, so keeping the work behind a lazy module that is
 * only reached from Node request handlers keeps the Edge build clean.
 */
let bootPromise: Promise<void> | null = null;

export function bootstrap(): Promise<void> {
  if (!bootPromise) {
    bootPromise = (async () => {
      const { ensureSeeded } = await import("./seed");
      const result = await ensureSeeded();
      if (result.seeded) {
        console.info(
          `[startup] seeded demo data: ${result.permits} permits, ${result.documents} documents, ${result.findings} findings in ${result.durationMs}ms`,
        );
      }
      if (process.env.JOBS_ENABLED !== "false") {
        const { startWorker } = await import("./jobs");
        startWorker();
      }
    })().catch((error) => {
      console.error("[startup] initialisation failed:", error);
      // Allow a later request to retry rather than caching the failure forever.
      bootPromise = null;
    });
  }
  return bootPromise;
}
