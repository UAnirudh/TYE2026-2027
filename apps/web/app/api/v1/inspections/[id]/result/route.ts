import { all } from "@civiclayer/database";
import { apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";
import { inspectionResultSchema, recordInspectionResult } from "@/lib/review-workflow";

export const runtime = "nodejs";

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("inspection.record");
  await rateLimitRequest("inspections:result", 30, 60_000);
  const body = await readJson(request, inspectionResultSchema);
  const result = await recordInspectionResult({
    session,
    inspectionId: params.id,
    result: body.result,
    notes: body.notes,
    checklist: body.checklist,
  });

  // A recorded result never completes the permit. Completion is a separate legal
  // decision made through the permit lifecycle by an authorised official.
  return json({
    ok: true,
    ...result,
    results: all<{ id: string; result: string; notes: string; recorded_at: string }>(
      "SELECT id, result, notes, recorded_at FROM inspection_results WHERE inspection_id = ? ORDER BY recorded_at DESC",
      [params.id],
    ),
  });
});
