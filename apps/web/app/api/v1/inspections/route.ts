import { z } from "zod";
import { all } from "@civiclayer/database";
import { apiHandler, assertSameOrigin, json, rateLimitRequest, readJson, requireApiPermission } from "@/lib/api";
import { requestInspection } from "@/lib/review-workflow";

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
  const body = await readJson(request, requestSchema);
  const result = await requestInspection({
    session,
    permitId: body.permitId,
    inspectionType: body.inspectionType,
    scheduledFor: body.scheduledFor || null,
    inspectorId: body.inspectorId || null,
    notes: body.notes ?? null,
  });
  return json({ ok: true, ...result }, { status: 201 });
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
