import { analyticsSummary, defaultRange } from "@civiclayer/database";
import { apiHandler, rateLimitRequest } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";

export const runtime = "nodejs";

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const GET = apiHandler(async (request) => {
  const session = await requireApiPermission("analytics.read");
  await rateLimitRequest("analytics:export", 20, 60_000);
  const url = new URL(request.url);
  const days = [7, 30, 90].includes(Number(url.searchParams.get("days"))) ? Number(url.searchParams.get("days")) : 30;
  const summary = analyticsSummary(session.municipalityId ?? "", defaultRange(days));
  const rows: string[][] = [
    ["Section", "Metric", "Value"],
    ["KPIs", "Open permits", String(summary.kpis.openPermits)],
    ["KPIs", "Awaiting first review", String(summary.kpis.awaitingFirstReview)],
    ["KPIs", "Median processing days", summary.kpis.medianProcessingDays?.toFixed(2) ?? ""],
    ["KPIs", "Overdue reviews", String(summary.kpis.overdueReviews)],
    ["KPIs", "Submitted in range", String(summary.kpis.submittedInRange)],
    ["KPIs", "Decided in range", String(summary.kpis.completedInRange)],
    ["AI", "Findings reviewed", String(summary.ai.checked)],
    ["AI", "Confirmed", String(summary.ai.confirmed)],
    ["AI", "Dismissed", String(summary.ai.dismissed)],
    ["AI", "Pending", String(summary.ai.pending)],
    ["AI", "Review runs", String(summary.ai.totalRuns)],
    ...summary.departments.flatMap((department) => [
      ["Department", `${department.department} assigned`, String(department.assigned)],
      ["Department", `${department.department} unassigned`, String(department.unassigned)],
      ["Department", `${department.department} overdue`, String(department.overdue)],
    ]),
    ...summary.stages.map((stage) => ["Stage", stage.stage, stage.medianDays?.toFixed(2) ?? ""]),
  ];
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const tenantSlug = (session.municipalitySlug ?? "municipality").replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  const filename = `civiclayer-${tenantSlug}-analytics-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
});
