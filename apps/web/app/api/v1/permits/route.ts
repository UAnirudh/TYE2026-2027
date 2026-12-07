import { createPermitSchema } from "@civiclayer/contracts";
import { apiHandler, json, rateLimitRequest, readJson } from "@/lib/api";
import { apiSession, assertSameOrigin } from "@/lib/api";
import { createApplication } from "@/lib/permits";
import { listPermits } from "@/lib/permit-query";

export const runtime = "nodejs";

export const GET = apiHandler(async (request) => {
  const session = await apiSession();
  await rateLimitRequest("permits:list", 120, 60_000);
  const url = new URL(request.url);
  const result = listPermits(session, {
    view: url.searchParams.get("view") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    department: url.searchParams.get("department") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
    assignee: url.searchParams.get("assignee") ?? undefined,
    page: Number(url.searchParams.get("page") ?? 1),
    pageSize: Number(url.searchParams.get("pageSize") ?? 25),
    sort: url.searchParams.get("sort") ?? undefined,
  });
  return json(result);
});

export const POST = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("permits:create", 20, 60_000);
  if (session.role !== "applicant" && session.role !== "permit_technician" && session.role !== "municipality_admin") {
    return json({ error: { code: "forbidden", message: "Your role cannot create applications." } }, { status: 403 });
  }
  const body = await readJson(request, createPermitSchema);
  const result = await createApplication({
    session,
    permitTypeId: body.permitTypeId,
    property: body.property,
    applicant: body.applicant,
    description: body.description,
    valuationCents: body.valuationCents,
    answers: body.answers ?? [],
  });
  return json({ ok: true, ...result, href: `/staff/permits/${result.permitId}` }, { status: 201 });
});
