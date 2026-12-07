import "server-only";
import { claimJob, completeJob, failJob, jobStats, parseJson } from "@civiclayer/database";
import { processDocumentVersion, runPermitReview } from "@civiclayer/document-intelligence";

/**
 * Durable job runner.
 *
 * Jobs live in the database and are claimed atomically, so a crash leaves work
 * queued rather than lost. The runner is in-process for this deployment; the
 * production path replaces it with a dedicated worker process (see
 * docs/DECISIONS.md ADR-005). There are no unbounded parallel LLM calls: one job
 * runs at a time per process.
 */

const workerId = `worker-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
let timer: NodeJS.Timeout | null = null;
let running = false;
let started = false;

export interface JobOutcome {
  id: string;
  kind: string;
  ok: boolean;
  message: string;
}

async function handleJob(kind: string, payload: Record<string, unknown>): Promise<string> {
  switch (kind) {
    case "document.process": {
      const versionId = String(payload.versionId ?? "");
      if (!versionId) throw new Error("document.process requires versionId");
      const result = await processDocumentVersion(versionId);
      return `Processed ${result.pageCount} page(s); classified as ${result.category}; ${result.fields} field(s).`;
    }
    case "review.run": {
      const permitId = String(payload.permitId ?? "");
      if (!permitId) throw new Error("review.run requires permitId");
      const actorId = payload.actorId ? String(payload.actorId) : null;
      const result = await runPermitReview(permitId, {
        actorId,
        trigger: String(payload.trigger ?? "manual"),
        runnerRole: "system",
      });
      return `${result.findings.length} finding(s); ${result.checksSkipped.length} check(s) skipped.`;
    }
    case "notification.email": {
      // Email delivery is intentionally not enabled; in-app notifications are
      // created synchronously by the action that triggers them.
      return "Email delivery is not configured; in-app notification retained.";
    }
    default:
      throw new Error(`Unknown job kind "${kind}".`);
  }
}

/** Run a single ready job. Returns null when the queue is empty. */
export async function runNextJob(): Promise<JobOutcome | null> {
  const job = claimJob(workerId);
  if (!job) return null;
  try {
    const message = await handleJob(job.kind, parseJson<Record<string, unknown>>(job.payload_json, {}));
    completeJob(job.id);
    return { id: job.id, kind: job.kind, ok: true, message };
  } catch (error) {
    const message = (error as Error).message;
    failJob(job.id, message);
    console.warn(`[jobs] ${job.kind} ${job.id} failed: ${message}`);
    return { id: job.id, kind: job.kind, ok: false, message };
  }
}

/** Drain all currently ready jobs (used by seed and operational scripts). */
export async function drainJobs(limit = 50): Promise<JobOutcome[]> {
  const outcomes: JobOutcome[] = [];
  for (let i = 0; i < limit; i += 1) {
    const outcome = await runNextJob();
    if (!outcome) break;
    outcomes.push(outcome);
  }
  return outcomes;
}

export function startWorker(): void {
  if (started || process.env.JOBS_ENABLED === "false") return;
  started = true;
  const interval = Number(process.env.JOBS_POLL_INTERVAL_MS ?? 1500);
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      // Drain a small batch each tick so document uploads feel immediate.
      for (let i = 0; i < 3; i += 1) {
        const outcome = await runNextJob();
        if (!outcome) break;
      }
    } catch (error) {
      console.warn(`[jobs] worker tick failed: ${(error as Error).message}`);
    } finally {
      running = false;
    }
  }, interval);
  timer.unref?.();
  console.info(`[jobs] worker started (${workerId})`);
}

export function stopWorker(): void {
  if (timer) clearInterval(timer);
  timer = null;
  started = false;
}

export function workerStatus() {
  return { started, running, workerId, jobs: jobStats() };
}
