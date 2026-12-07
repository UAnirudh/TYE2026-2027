import { z } from "zod";
import { appendAuditEvent, notify, nowIso, one, run, tx } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

const schema = z.object({
  note: z.string().trim().min(5, "Record what you verified.").max(2000),
});

/**
 * A reviewer accepts an applicant's correction response for one item. This is
 * administrative verification, not a legal decision, and it never changes the
 * permit status. A notice is only marked resolved when every item is resolved.
 */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("correction.resolve");
  const item = one<{
    id: string;
    notice_id: string;
    status: string;
    notice_status: string;
    permit_id: string;
    notice_number: string;
  }>(
    `SELECT ci.id, ci.notice_id, ci.status, cn.status AS notice_status, cn.permit_id, cn.notice_number
     FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id
     WHERE ci.id = ?`,
    [params.id],
  );
  if (!item) throw new ApiError(404, "correction_not_found", "That correction item does not exist.");
  const permit = loadPermitOrThrow(item.permit_id);
  ensurePermitAccess(session, permit, true);
  if (item.notice_status !== "responded") {
    throw new ApiError(409, "response_required", "The applicant has not submitted a response for this notice.");
  }
  if (item.status !== "response_submitted") {
    throw new ApiError(409, "not_awaiting_resolution", "This item is not awaiting staff resolution.");
  }
  const body = await readJson(request, schema);
  const now = nowIso();

  tx(() => {
    run(
      "UPDATE correction_items SET status = 'resolved', resolution_note = ?, resolved_by = ?, resolved_at = ? WHERE id = ?",
      [body.note, session.user.id, now, item.id],
    );
    const remaining = one<{ c: number }>(
      "SELECT COUNT(*) AS c FROM correction_items WHERE notice_id = ? AND status != 'resolved'",
      [item.notice_id],
    );
    if ((remaining?.c ?? 0) === 0) {
      run("UPDATE correction_notices SET status = 'resolved', resolved_at = ? WHERE id = ?", [now, item.notice_id]);
    }
  });

  const remaining = one<{ c: number }>(
    "SELECT COUNT(*) AS c FROM correction_items WHERE notice_id = ? AND status != 'resolved'",
    [item.notice_id],
  );
  const allResolved = (remaining?.c ?? 0) === 0;
  if (allResolved && permit.applicant_user_id) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: permit.municipality_id,
      kind: "success",
      title: "Corrections accepted",
      body: `${permit.permit_number} — ${item.notice_number}: all items were reviewed and accepted. Review can continue.`,
      link: `/portal/applications/${permit.id}/corrections`,
    });
  }

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "correction.resolved",
    entityType: "permit",
    entityId: permit.id,
    metadata: { noticeId: item.notice_id, itemId: item.id, note: body.note, allResolved },
  });

  return json({ ok: true, itemId: item.id, allResolved });
});
