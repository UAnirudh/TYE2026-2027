import { z } from "zod";
import { INSPECTION_RESULTS } from "@civiclayer/contracts";
import { all, json as toJson, nowIso, one, run, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";

export const runtime = "nodejs";

const resultSchema = z.object({
  result: z.enum(INSPECTION_RESULTS),
  notes: z.string().trim().min(5, "Describe what was observed.").max(5000),
  checklist: z.record(z.boolean()).optional(),
});

interface InspectionRow {
  id: string;
  municipality_id: string;
  permit_id: string;
  inspection_type: string;
  status: string;
  result: string | null;
  inspector_id: string | null;
  permit_number: string;
  permit_status: string;
  applicant_user_id: string | null;
}

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("inspection.record");
  await rateLimitRequest("inspections:result", 30, 60_000);

  // The permission matrix grants inspection.record to inspectors and municipal
  // administrators only. Managers can schedule but not finalise an official result.
  if (!["inspector", "municipality_admin"].includes(session.role)) {
    throw new ApiError(
      403,
      "forbidden",
      "Only an authorised inspector or municipal administrator can record an official inspection result.",
    );
  }

  const inspection = one<InspectionRow>(
    `SELECT i.id, i.municipality_id, i.permit_id, i.inspection_type, i.status, i.result, i.inspector_id,
            p.permit_number, p.status AS permit_status, p.applicant_user_id
     FROM inspections i JOIN permits p ON p.id = i.permit_id
     WHERE i.id = ? AND p.deleted_at IS NULL`,
    [params.id],
  );
  if (!inspection || inspection.municipality_id !== (session.municipalityId ?? "")) {
    throw new ApiError(404, "inspection_not_found", "That inspection does not exist in this municipality.");
  }
  if (inspection.status === "cancelled") {
    throw new ApiError(409, "inspection_cancelled", "This inspection was cancelled and cannot receive a result.");
  }
  if (inspection.status === "completed" && session.role !== "municipality_admin") {
    throw new ApiError(
      409,
      "result_final",
      "This inspection result is already final. Only a municipal administrator can amend a finalised result, and the change is audited.",
    );
  }

  const body = await readJson(request, resultSchema);
  const recordedAt = nowIso();
  const previousResult = inspection.result;

  // The inspection's notes field holds the request/scheduling notes. Result
  // narrative lives in inspection_results so an amendment never erases either.
  run(
    `UPDATE inspections SET status = 'completed', result = ?, completed_at = ?, inspector_id = ?
     WHERE id = ?`,
    [body.result, recordedAt, session.user.id, inspection.id],
  );
  run(
    `INSERT INTO inspection_results (id, inspection_id, result, notes, checklist_json, photos_json, recorded_by, recorded_at)
     VALUES (?, ?, ?, ?, ?, '[]', ?, ?)`,
    [uid("inr"), inspection.id, body.result, body.notes, toJson(body.checklist ?? {}), session.user.id, recordedAt],
  );

  appendAuditEvent({
    municipalityId: inspection.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: previousResult ? "inspection.result_amended" : "inspection.result_recorded",
    entityType: "inspection",
    entityId: inspection.id,
    metadata: {
      permitId: inspection.permit_id,
      permitNumber: inspection.permit_number,
      inspectionType: inspection.inspection_type,
      result: body.result,
      previousResult,
      amended: Boolean(previousResult),
    },
  });

  if (inspection.applicant_user_id) {
    notify({
      userId: inspection.applicant_user_id,
      municipalityId: inspection.municipality_id,
      kind: body.result === "passed" ? "success" : "action",
      title: `Inspection result: ${body.result.replace(/_/g, " ")}`,
      body: `${inspection.permit_number} — ${inspection.inspection_type} inspection. ${body.notes}`,
      link: `/portal/applications/${inspection.permit_id}`,
    });
  }

  // A recorded result never completes the permit. Completion is a separate legal
  // decision made through the permit lifecycle by an authorised official.
  return json({
    ok: true,
    inspectionId: inspection.id,
    result: body.result,
    completedAt: recordedAt,
    permitStatusUnchanged: inspection.permit_status,
    results: all<{ id: string; result: string; notes: string; recorded_at: string }>(
      "SELECT id, result, notes, recorded_at FROM inspection_results WHERE inspection_id = ? ORDER BY recorded_at DESC",
      [inspection.id],
    ),
  });
});
