import { z } from "zod";
import { one } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, rateLimitRequest, readJson } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";
import {
  createServiceRequest,
  resolveMunicipalityIdBySlug,
  trackServiceRequest,
  listStaffServiceRequests,
} from "@/lib/service-requests";
import { REQUEST_CATEGORIES } from "@/lib/service-request-catalog";

export const runtime = "nodejs";

const categoryKeys = REQUEST_CATEGORIES.map((category) => category.key) as [string, ...string[]];

const createSchema = z
  .object({
    category: z.enum(categoryKeys),
    description: z.string().trim().min(10, "Describe the issue in at least 10 characters.").max(4000),
    addressLine1: z.string().trim().min(3).max(200),
    city: z.string().trim().min(2).max(120),
    state: z.string().trim().length(2).transform((value) => value.toUpperCase()),
    postalCode: z
      .string()
      .trim()
      .regex(/^\d{5}(-\d{4})?$/, "Use a 5-digit ZIP code")
      .optional()
      .or(z.literal("")),
    reporterName: z.string().trim().max(160).optional().or(z.literal("")),
    reporterEmail: z.string().trim().email("Enter a valid email address").max(254).optional().or(z.literal("")),
    reporterPhone: z.string().trim().max(32).optional().or(z.literal("")),
    anonymous: z.boolean().optional(),
  })
  .refine((value) => value.anonymous === true || Boolean(value.reporterEmail?.trim()), {
    message: "Enter an email address so you can track the request, or choose to stay anonymous.",
    path: ["reporterEmail"],
  });

/**
 * Public submission. Same-origin enforced, rate limited by IP. No account is
 * required, so the request is written against the demonstration municipality
 * only; nothing here can read tenant data.
 */
export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  await rateLimitRequest("service-requests:create", 10, 60_000);
  const body = await readJson(request, createSchema);
  const municipalityId = resolveMunicipalityIdBySlug(process.env.DEMO_MUNICIPALITY_SLUG ?? "cedarbrook");
  if (!municipalityId) {
    throw new ApiError(503, "module_unavailable", "The 311 module is not configured for this environment.");
  }

  // If the address matches a known municipal property, attach trusted parcel
  // coordinates instead of asking a resident for latitude/longitude.
  const property = one<{ latitude: number | null; longitude: number | null }>(
    "SELECT latitude, longitude FROM properties WHERE municipality_id = ? AND lower(address_line1) = lower(?) LIMIT 1",
    [municipalityId, body.addressLine1],
  );

  const result = createServiceRequest({
    municipalityId,
    category: body.category,
    description: body.description,
    addressLine1: body.addressLine1,
    city: body.city,
    state: body.state,
    postalCode: body.postalCode || null,
    latitude: property?.latitude ?? null,
    longitude: property?.longitude ?? null,
    reporterName: body.reporterName || null,
    reporterEmail: body.reporterEmail || null,
    reporterPhone: body.reporterPhone || null,
    anonymous: body.anonymous,
  });

  return json(
    {
      ok: true,
      reference: result.reference,
      status: result.status,
      category: result.category,
      priority: result.priority,
      createdAt: result.createdAt,
      routing: result.routing,
      aiSuggestion: result.aiSuggestion,
      possibleDuplicate: result.duplicate,
      trackingUrl: `/311?reference=${encodeURIComponent(result.reference)}`,
      notice:
        "This is not an emergency service. If there is immediate danger, call 911. Keep your reference number to track the request.",
    },
    { status: 201 },
  );
});

/**
 * Staff list, or public tracking when reference + contact are supplied.
 * Public tracking deliberately returns only limited, non-personal fields.
 */
export const GET = apiHandler(async (request) => {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference");

  if (reference) {
    await rateLimitRequest("service-requests:track", 30, 60_000);
    const municipalityId = resolveMunicipalityIdBySlug(process.env.DEMO_MUNICIPALITY_SLUG ?? "cedarbrook");
    if (!municipalityId) return json({ found: false }, { status: 404 });
    const contact = url.searchParams.get("contact") ?? "";
    const result = trackServiceRequest(municipalityId, reference, contact);
    if (!result) {
      return json({ found: false, message: "No request matched that reference and contact detail." }, { status: 404 });
    }
    return json({ found: true, request: result, notice: "Demonstration data. This request is fictional." });
  }

  const session = await requireApiPermission("service_request.read");
  await rateLimitRequest("service-requests:list", 120, 60_000);
  const result = listStaffServiceRequests(session.municipalityId ?? "", {
    status: url.searchParams.get("status") ?? undefined,
    category: url.searchParams.get("category") ?? undefined,
    department: url.searchParams.get("department") ?? undefined,
    priority: url.searchParams.get("priority") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    page: Number(url.searchParams.get("page") ?? 1),
    pageSize: Number(url.searchParams.get("pageSize") ?? 25),
  });
  return json(result);
});
