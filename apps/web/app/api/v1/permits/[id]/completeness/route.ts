import { count } from "@civiclayer/database";
import { ApiError, apiHandler, apiSession, assertSameOrigin, json, rateLimitRequest } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { readLatestCompletenessCheck, runCompletenessCheck } from "@/lib/completeness";
import { drainJobs } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Application completeness for one stored permit.
 *
 * GET returns the most recent stored check. POST evaluates the current
 * configuration and submission, and stores the result keyed by a deterministic
 * fingerprint so an unchanged repeat returns the original row.
 *
 * Neither method changes a permit status or produces a legal decision.
 */
export const GET = apiHandler(async (_request, { params }) => {
  const session = await apiSession();
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  const latest = readLatestCompletenessCheck(permit.id, permit.municipality_id);
  return json({ permitId: permit.id, latest });
});

export const POST = apiHandler(async (_request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("completeness", 12, 60_000);
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  if (session.role === "auditor") {
    throw new ApiError(403, "read_only", "Auditors can read a stored check but cannot run a new one.");
  }

  // An upload may still be queued. Give processing a short chance so the check
  // does not report a present document as unavailable when it is nearly ready.
  const queued = count(
    `SELECT COUNT(*) AS c FROM document_versions v JOIN documents d ON d.id = v.document_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL AND v.processing_status IN ('queued','processing')`,
    [permit.id],
  );
  if (queued > 0) await drainJobs(2);

  const result = runCompletenessCheck({ permit, actorId: session.user.id });
  return json({
    permitId: permit.id,
    checkId: result.checkId,
    checkedAt: result.checkedAt,
    cached: result.cached,
    report: result.report,
  });
});
