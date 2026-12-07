import { z } from "zod";
import { all, count, nowIso, one, run, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";

export const runtime = "nodejs";

const INSPECTION_TYPES = [
  "footing",
  "foundation",
  "framing",
  "electrical",
  "plumbing",
  "mechanical",
  "insulation",
  "final",
  "other",
] as const;

const requestSchema = z.object({
  permitId: z.string().min(6).max(80),
  inspectionType: z.enum(INSPECTION_TYPES),
  scheduledFor: z.string().datetime({ offset: true }).optional().or(z.literal("")),
  // Optional assignment. Inspectors may only assign themselves; technicians,
  // managers, and administrators may pick any inspector in the municipality.
  inspectorId: z.string().min(6).max(80).optional().or(z.literal("")),
  notes: z.string().max(2000).optional(),
});

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await requireApiPermission("inspection.schedule");
  await rateLimitRequest("inspections:request", 30, 60_000);

  if (!["permit_technician", "department_manager", "inspector", "municipality_admin"].includes(session.role)) {
    throw new ApiError(403, "forbidden", "Your role cannot request inspections.");
  }
  if (!session.municipalityId) {
    throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");
  }

  const body = await readJson(request, requestSchema);
  const permit = one<{
    id: string;
    municipality_id: string;
    permit_number: string;
    status: string;
    applicant_user_id: string | null;
  }>(
    `SELECT id, municipality_id, permit_number, status, applicant_user_id
     FROM permits WHERE id = ? AND deleted_at IS NULL`,
    [body.permitId],
  );
  if (!permit || permit.municipality_id !== session.municipalityId) {
    throw new ApiError(404, "permit_not_found", "That application does not exist in this municipality.");
  }
  if (!["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS"].includes(permit.status)) {
    throw new ApiError(
      409,
      "permit_not_issued",
      "Inspections can only be requested after a permit is issued. Legal decisions are made by authorised staff.",
    );
  }

  const duplicate = count(
    `SELECT COUNT(*) AS c FROM inspections
     WHERE permit_id = ? AND inspection_type = ? AND status IN ('requested','scheduled')`,
    [permit.id, body.inspectionType],
  );
  if (duplicate > 0) {
    throw new ApiError(
      409,
      "inspection_already_open",
      `A ${body.inspectionType} inspection is already open for this permit. Record or cancel it before requesting another.`,
    );
  }

  let inspectorId: string | null = null;
  if (body.inspectorId) {
    if (session.role === "inspector" && body.inspectorId !== session.user.id) {
      throw new ApiError(403, "forbidden", "Inspectors can only assign an inspection to themselves.");
    }
    const inspector = one<{ id: string; name: string }>(
      `SELECT u.id, u.name FROM users u JOIN memberships m ON m.user_id = u.id
       WHERE u.id = ? AND m.municipality_id = ? AND m.role = 'inspector' AND m.status = 'active'`,
      [body.inspectorId, session.municipalityId],
    );
    if (!inspector) {
      throw new ApiError(404, "inspector_not_found", "That inspector is not an active member of this municipality.");
    }
    inspectorId = inspector.id;
  } else if (session.role === "inspector") {
    inspectorId = session.user.id;
  }

  const id = uid("ins");
  const createdAt = nowIso();
  const scheduledFor = body.scheduledFor || null;
  run(
    `INSERT INTO inspections (id, municipality_id, permit_id, inspection_type, status, requested_by, scheduled_for,
       inspector_id, notes, result, completed_at, created_at, reinspection_of)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, NULL)`,
    [
      id,
      session.municipalityId,
      permit.id,
      body.inspectionType,
      scheduledFor ? "scheduled" : "requested",
      session.user.id,
      scheduledFor,
      inspectorId,
      body.notes ?? null,
      createdAt,
    ],
  );

  appendAuditEvent({
    municipalityId: session.municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "inspection.requested",
    entityType: "inspection",
    entityId: id,
    metadata: { permitId: permit.id, permitNumber: permit.permit_number, inspectionType: body.inspectionType, scheduledFor },
  });

  if (inspectorId && inspectorId !== session.user.id) {
    notify({
      userId: inspectorId,
      municipalityId: session.municipalityId,
      kind: "action",
      title: `Inspection assigned: ${permit.permit_number}`,
      body: `${body.inspectionType} inspection${scheduledFor ? ` on ${new Date(scheduledFor).toLocaleString("en-US")}` : " (date to be confirmed)"}.`,
      link: `/staff/inspections/${id}`,
    });
  }

  if (permit.applicant_user_id) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: session.municipalityId,
      kind: "info",
      title: scheduledFor ? "Inspection scheduled" : "Inspection requested",
      body: `${permit.permit_number} — ${body.inspectionType} inspection${
        scheduledFor ? ` scheduled for ${new Date(scheduledFor).toLocaleString("en-US")}` : " requested; scheduling to follow"
      }.`,
      link: `/portal/applications/${permit.id}`,
    });
  }

  return json({ ok: true, inspectionId: id, status: scheduledFor ? "scheduled" : "requested" }, { status: 201 });
});

export const GET = apiHandler(async (request) => {
  const session = await requireApiPermission("inspection.read");
  await rateLimitRequest("inspections:list", 120, 60_000);
  const url = new URL(request.url);
  const permitId = url.searchParams.get("permitId");
  const rows = all<{
    id: string;
    permit_id: string;
    permit_number: string;
    inspection_type: string;
    status: string;
    scheduled_for: string | null;
  }>(
    `SELECT i.id, i.permit_id, p.permit_number, i.inspection_type, i.status, i.scheduled_for
     FROM inspections i JOIN permits p ON p.id = i.permit_id
     WHERE i.municipality_id = ? ${permitId ? "AND i.permit_id = ?" : ""}
     ORDER BY i.created_at DESC LIMIT 100`,
    permitId ? [session.municipalityId ?? "", permitId] : [session.municipalityId ?? ""],
  );
  return json({ inspections: rows });
});
