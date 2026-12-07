import { apiHandler, rateLimitRequest } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";
import { permitCsv } from "@/lib/permit-query";

export const runtime = "nodejs";

export const GET = apiHandler(async (request) => {
  const session = await requireApiPermission("permit.read.all");
  await rateLimitRequest("permits:export", 20, 60_000);
  const url = new URL(request.url);
  const csv = permitCsv(session, {
    view: url.searchParams.get("view") ?? undefined,
    q: url.searchParams.get("q") ?? undefined,
    status: url.searchParams.get("status") ?? undefined,
    department: url.searchParams.get("department") ?? undefined,
    type: url.searchParams.get("type") ?? undefined,
    assignee: url.searchParams.get("assignee") ?? undefined,
  });
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="civiclayer-permits-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
});
