import { z } from "zod";
import { nowIso, one, run } from "@civiclayer/database";
import { appendAuditEvent } from "@civiclayer/database";
import { runRulesEvaluation } from "@civiclayer/document-intelligence";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";

export const runtime = "nodejs";

const schema = z.object({ datasetId: z.string().min(6).max(64) });

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await requireApiPermission("evaluation.manage");
  await rateLimitRequest("evaluation:run", 6, 60_000);
  const municipalityId = session.municipalityId;
  if (!municipalityId) throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");

  const body = await readJson(request, schema);
  const dataset = one<{ id: string; name: string }>(
    "SELECT id, name FROM evaluation_datasets WHERE id = ? AND municipality_id = ?",
    [body.datasetId, municipalityId],
  );
  if (!dataset) throw new ApiError(404, "dataset_not_found", "That evaluation dataset does not exist.");

  let result: ReturnType<typeof runRulesEvaluation>;
  try {
    result = runRulesEvaluation({
      municipalityId,
      datasetId: dataset.id,
      actorId: session.user.id,
    });
  } catch (error) {
    // The harness creates the run row before evaluating; if it fails midway the
    // row must not be left looking active forever.
    run(
      `UPDATE evaluation_runs SET status = 'failed', finished_at = ?, notes = ?
       WHERE municipality_id = ? AND dataset_id = ? AND status = 'running' AND created_by = ?`,
      [nowIso(), "Evaluation harness failed before completing.", municipalityId, dataset.id, session.user.id],
    );
    throw error;
  }

  appendAuditEvent({
    municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "evaluation.run",
    entityType: "evaluation_dataset",
    entityId: dataset.id,
    metadata: { runId: result.runId, cases: result.metrics.cases },
  });

  return json({
    runId: result.runId,
    persisted: true,
    metrics: result.metrics,
    results: result.results,
    datasetName: dataset.name,
  });
});
