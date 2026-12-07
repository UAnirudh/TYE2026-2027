import { z } from "zod";
import { findTransition } from "@civiclayer/contracts";
import { all, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, readJson } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow, transitionPermit } from "@/lib/permits";

export const runtime = "nodejs";

const schema = z.object({
  message: z.string().trim().min(10, "Describe what changed.").max(4000),
  documentVersionIds: z.array(z.string()).max(20).default([]),
});

/** Applicant response to a correction notice. New versions are linked, never hidden. */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  const notice = one<{ id: string; permit_id: string; status: string; applicant_response_at: string | null }>(
    "SELECT id, permit_id, status, applicant_response_at FROM correction_notices WHERE id = ?",
    [params.id],
  );
  if (!notice) throw new ApiError(404, "notice_not_found", "That correction notice does not exist.");
  const permit = loadPermitOrThrow(notice.permit_id);
  ensurePermitAccess(session, permit, true);
  if (session.role !== "applicant" && session.role !== "municipality_admin") {
    throw new ApiError(403, "forbidden", "Only the applicant can respond to a correction notice.");
  }
  if (session.role === "applicant" && permit.applicant_user_id !== session.user.id) {
    throw new ApiError(404, "notice_not_found", "That correction notice does not exist.");
  }
  if (notice.status !== "sent") {
    throw new ApiError(409, "notice_not_sent", "This notice is not open for a response.");
  }
  const body = await readJson(request, schema);
  const documentVersionIds = body.documentVersionIds ?? [];

  if (documentVersionIds.length > 0) {
    const valid = all<{ id: string }>(
      `SELECT v.id FROM document_versions v JOIN documents d ON d.id = v.document_id
       WHERE d.permit_id = ? AND v.id IN (${documentVersionIds.map(() => "?").join(",")})`,
      [permit.id, ...documentVersionIds],
    );
    if (valid.length !== documentVersionIds.length) {
      throw new ApiError(422, "invalid_versions", "One or more attached document versions do not belong to this application.");
    }
  }

  const now = nowIso();
  const responseId = uid("crr");
  if (["CORRECTIONS_REQUIRED", "INCOMPLETE"].includes(permit.status)) {
    const transition = findTransition(permit.status, "applicant.resubmit");
    if (!transition || !transition.roles.includes(session.role)) {
      throw new ApiError(403, "forbidden_transition", "Your role cannot submit a correction response for this application.");
    }
  }
  tx(() => {
    run(
      `INSERT INTO correction_responses (id, notice_id, applicant_user_id, message, document_version_ids_json, submitted_at, status)
       VALUES (?, ?, ?, ?, ?, ?, 'submitted')`,
      [responseId, notice.id, session.user.id, body.message, JSON.stringify(documentVersionIds), now],
    );
    run("UPDATE correction_notices SET applicant_response_at = ?, status = 'responded' WHERE id = ?", [now, notice.id]);
    run("UPDATE correction_items SET status = 'response_submitted' WHERE notice_id = ? AND status = 'open'", [notice.id]);
    run("UPDATE permits SET updated_at = ? WHERE id = ?", [now, permit.id]);
  });

  let transitioned = false;
  if (permit.status === "CORRECTIONS_REQUIRED") {
    await transitionPermit({
      permitId: permit.id,
      trigger: "applicant.resubmit",
      session,
      reason: "Applicant responded to the correction notice.",
    });
    transitioned = true;
  }

  if (permit.assigned_reviewer_id) {
    notify({
      userId: permit.assigned_reviewer_id,
      municipalityId: permit.municipality_id,
      kind: "action",
      title: "Correction response received",
      body: `${permit.permit_number} — the applicant responded and attached ${documentVersionIds.length} revised file(s).`,
      link: `/staff/permits/${permit.id}`,
    });
  }

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "correction.responded",
    entityType: "permit",
    entityId: permit.id,
    metadata: { noticeId: notice.id, responseId, documents: documentVersionIds.length, transitioned },
  });

  return json({ ok: true, responseId, transitioned }, { status: 201 });
});
