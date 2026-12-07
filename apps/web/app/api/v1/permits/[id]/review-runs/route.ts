import { one } from "@civiclayer/database";
import { appendAuditEvent, enqueueJob } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { drainJobs } from "@/lib/jobs";

export const runtime = "nodejs";

/** Queue a fresh evidence-backed review. The worker runs the pipeline. */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("review.run");
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit, true);
  if (["DRAFT", "WITHDRAWN", "EXPIRED", "DENIED"].includes(permit.status)) {
    throw new ApiError(409, "review_not_applicable", "A review cannot run in this permit's current state.");
  }
  const processed = one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM documents d JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL AND v.processing_status = 'ready'`,
    [permit.id],
  );
  if (!processed || processed.c === 0) {
    throw new ApiError(409, "no_processed_documents", "Wait for at least one document to finish processing, then run the review.");
  }
  const jobId = enqueueJob({
    kind: "review.run",
    municipalityId: permit.municipality_id,
    payload: { permitId: permit.id, actorId: session.user.id, trigger: "manual" },
    idempotencyKey: `review:${permit.id}:manual:${Date.now()}`,
  });
  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "review.requested",
    entityType: "permit",
    entityId: permit.id,
    metadata: { jobId },
  });
  // Drain immediately in the request path so the demo UI updates without a poll;
  // the job remains durable if the process dies mid-run.
  const outcomes = await drainJobs(2);
  const outcome = outcomes.find((item) => item.id === jobId);
  return json({
    ok: true,
    jobId,
    completed: Boolean(outcome),
    failed: outcome ? !outcome.ok : false,
    message: outcome?.message ?? "Review queued. The worker will run it shortly.",
  });
});
