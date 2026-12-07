import { z } from "zod";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";
import { SERVICE_PRIORITIES, SERVICE_REQUEST_STATUSES } from "@/lib/service-request-catalog";
import { serviceRequestDetail, serviceRequestEvents, updateServiceRequest } from "@/lib/service-requests";

export const runtime = "nodejs";

const patchSchema = z.object({
  status: z.enum(SERVICE_REQUEST_STATUSES).optional(),
  priority: z.enum(SERVICE_PRIORITIES).optional(),
  departmentId: z.string().max(64).nullable().optional(),
  assignedTo: z.string().max(64).nullable().optional(),
  resolutionNote: z.string().trim().max(4000).nullable().optional(),
  note: z.string().trim().max(4000).nullable().optional(),
  noteVisibility: z.enum(["internal", "public"]).optional(),
});

export const GET = apiHandler(async (request, { params }) => {
  const session = await requireApiPermission("service_request.read");
  const request_ = serviceRequestDetail(session.municipalityId ?? "", params.id);
  if (!request_) throw new ApiError(404, "not_found", "That service request does not exist.");
  return json({ request: request_, events: serviceRequestEvents(request_.id) });
});

export const PATCH = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("service_request.manage");
  await rateLimitRequest("service-requests:update", 60, 60_000);
  const body = await readJson(request, patchSchema);
  try {
    const result = updateServiceRequest(session, params.id, body);
    return json({ ok: true, request: result.request, changed: result.changed });
  } catch (error) {
    const message = (error as Error).message;
    if (message === "not_found") throw new ApiError(404, "not_found", "That service request does not exist.");
    if (message === "resolution_required") {
      throw new ApiError(422, "resolution_required", "Add a resolution note before resolving or rejecting a request.");
    }
    if (message === "invalid_transition" || message.startsWith("invalid_transition:")) {
      throw new ApiError(409, "invalid_transition", "That status change is not allowed from the current state.");
    }
    if (message === "invalid_department" || message === "invalid_assignee") {
      throw new ApiError(422, "invalid_reference", "The selected department or staff member is not in this municipality.");
    }
    if (message === "invalid_priority") throw new ApiError(422, "invalid_priority", "Choose a valid priority.");
    throw error;
  }
});
