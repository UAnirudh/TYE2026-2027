import { z } from "zod";
import { INSPECTION_REQUESTABLE_STATUSES, type PermitStatus } from "@civiclayer/contracts";
import { appendAuditEvent, notify, nowIso, one, run, uid } from "@civiclayer/database";
import { ApiError, apiHandler, apiSession, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

const schema = z.object({
  inspectionType: z.enum(["foundation", "framing", "final", "other"]),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

/** Applicants may request an inspection on their own issued permit. */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  if (session.role !== "applicant") {
    throw new ApiError(403, "forbidden", "Use the staff inspection scheduler for staff-initiated bookings.");
  }
  await rateLimitRequest("inspection:request", 5, 60_000);
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  if (permit.applicant_user_id !== session.user.id) {
    throw new ApiError(404, "permit_not_found", "That application does not exist.");
  }
  if (!INSPECTION_REQUESTABLE_STATUSES.includes(permit.status as PermitStatus)) {
    throw new ApiError(409, "not_issued", "Inspections can be requested after the permit is issued.");
  }
  const body = await readJson(request, schema);
  const now = nowIso();
  const inspectionId = uid("insp");
  const noteParts = [
    body.preferredDate ? `Applicant preferred date: ${body.preferredDate}.` : null,
    body.notes?.trim() || null,
  ].filter(Boolean);
  run(
    `INSERT INTO inspections (id, municipality_id, permit_id, inspection_type, status, requested_by, scheduled_for, notes, created_at)
     VALUES (?, ?, ?, ?, 'requested', ?, NULL, ?, ?)`,
    [
      inspectionId,
      permit.municipality_id,
      permit.id,
      body.inspectionType,
      session.user.id,
      noteParts.join(" ") || null,
      now,
    ],
  );
  const reviewer = one<{ id: string }>(
    "SELECT id FROM memberships WHERE municipality_id = ? AND role IN ('inspector','permit_technician') AND status = 'active' ORDER BY created_at LIMIT 1",
    [permit.municipality_id],
  );
  if (reviewer) {
    notify({
      userId: reviewer.id,
      municipalityId: permit.municipality_id,
      kind: "action",
      title: `${permit.permit_number}: inspection requested`,
      body: `The applicant requested a ${body.inspectionType} inspection.`,
      link: `/staff/inspections`,
    });
  }
  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "inspection.requested",
    entityType: "inspection",
    entityId: inspectionId,
    metadata: { permitId: permit.id, inspectionType: body.inspectionType, preferredDate: body.preferredDate ?? null },
  });
  return json({ ok: true, inspectionId, status: "requested" }, { status: 201 });
});
