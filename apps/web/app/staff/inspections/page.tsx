import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck, Search } from "lucide-react";
import { all, count } from "@civiclayer/database";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@civiclayer/ui";
import { INSPECTION_RESULT_LABELS, type InspectionResultValue, formatDate, formatDateTime } from "@civiclayer/contracts";
import { requireStaff, sessionCan } from "@/lib/auth";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";
import { InspectionRequestForm, type EligiblePermit } from "@/components/ops/inspection-request-form";

export const metadata: Metadata = { title: "Inspections" };
export const dynamic = "force-dynamic";

const STATUSES = [
  { value: "requested", label: "Requested" },
  { value: "scheduled", label: "Scheduled" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

const TYPES = ["footing", "foundation", "framing", "electrical", "plumbing", "mechanical", "insulation", "final", "other"];

const STATUS_TONE: Record<string, "neutral" | "info" | "warning" | "success" | "danger"> = {
  requested: "warning",
  scheduled: "info",
  completed: "success",
  cancelled: "neutral",
};

export default async function InspectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; type?: string; q?: string; permit?: string }>;
}) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const status = STATUSES.some((option) => option.value === params.status) ? (params.status as string) : "all";
  const type = TYPES.includes(params.type ?? "") ? (params.type as string) : "all";
  const q = (params.q ?? "").trim().slice(0, 80);
  const permitFilter = (params.permit ?? "").trim().slice(0, 80);

  const conditions = ["i.municipality_id = ?", "p.deleted_at IS NULL"];
  const queryParams: (string | number)[] = [municipalityId];
  if (status !== "all") {
    conditions.push("i.status = ?");
    queryParams.push(status);
  }
  if (type !== "all") {
    conditions.push("i.inspection_type = ?");
    queryParams.push(type);
  }
  if (q) {
    conditions.push("(p.permit_number LIKE ? OR pr.address_line1 LIKE ?)");
    queryParams.push(`%${q}%`, `%${q}%`);
  }
  if (permitFilter) {
    conditions.push("i.permit_id = ?");
    queryParams.push(permitFilter);
  }

  const rows = all<{
    id: string;
    permit_id: string;
    permit_number: string;
    permit_status: string;
    inspection_type: string;
    status: string;
    scheduled_for: string | null;
    completed_at: string | null;
    result: string | null;
    address: string;
    inspector: string | null;
    requested_by_name: string | null;
    created_at: string;
  }>(
    `SELECT i.id, i.permit_id, p.permit_number, p.status AS permit_status, i.inspection_type, i.status, i.scheduled_for,
            i.completed_at, i.result, pr.address_line1 AS address, u.name AS inspector, rb.name AS requested_by_name,
            i.created_at
     FROM inspections i
     JOIN permits p ON p.id = i.permit_id
     JOIN properties pr ON pr.id = p.property_id
     LEFT JOIN users u ON u.id = i.inspector_id
     LEFT JOIN users rb ON rb.id = i.requested_by
     WHERE ${conditions.join(" AND ")}
     ORDER BY CASE i.status WHEN 'requested' THEN 0 WHEN 'scheduled' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
              COALESCE(i.scheduled_for, i.created_at) ASC
     LIMIT 150`,
    queryParams,
  );

  const statusCounts = all<{ status: string; c: number }>(
    `SELECT i.status, COUNT(*) AS c FROM inspections i JOIN permits p ON p.id = i.permit_id
     WHERE i.municipality_id = ? AND p.deleted_at IS NULL GROUP BY i.status`,
    [municipalityId],
  );
  const countFor = (key: string) => Number(statusCounts.find((row) => row.status === key)?.c ?? 0);

  // Count the latest result per inspection, not every historical amendment.
  const passed = count(
    "SELECT COUNT(*) AS c FROM inspections WHERE municipality_id = ? AND result = 'passed'",
    [municipalityId],
  );
  const failed = count(
    "SELECT COUNT(*) AS c FROM inspections WHERE municipality_id = ? AND result IN ('failed','partially_completed')",
    [municipalityId],
  );

  const eligible = all<EligiblePermit>(
    `SELECT p.id, p.permit_number, pr.address_line1 AS address, p.status
     FROM permits p JOIN properties pr ON pr.id = p.property_id
     WHERE p.municipality_id = ? AND p.deleted_at IS NULL
       AND p.status IN ('ISSUED','INSPECTION_PENDING','INSPECTIONS_IN_PROGRESS')
     ORDER BY p.updated_at DESC LIMIT 60`,
    [municipalityId],
  );

  const canRequest = sessionCan(session, "inspection.schedule");
  const canRecord = sessionCan(session, "inspection.record") && ["inspector", "municipality_admin"].includes(session.role);
  const inspectors = canRequest
    ? all<{ id: string; name: string }>(
        `SELECT u.id, u.name FROM users u JOIN memberships m ON m.user_id = u.id
         WHERE m.municipality_id = ? AND m.role = 'inspector' AND m.status = 'active' ORDER BY u.name`,
        [municipalityId],
      )
    : [];
  const hasFilters = status !== "all" || type !== "all" || Boolean(q) || Boolean(permitFilter);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inspections"
        description="Field visits for issued permits. Inspectors record official results; a result never completes or closes a permit on its own."
        actions={
          canRequest ? (
            <InspectionRequestForm permits={eligible} inspectors={inspectors} canAssign={session.role !== "inspector"} />
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Requested" value={countFor("requested")} detail="Awaiting scheduling or an assigned inspector." tone={countFor("requested") > 0 ? "warning" : "neutral"} />
        <MetricCard label="Scheduled" value={countFor("scheduled")} detail="A date is set and an inspector is assigned." />
        <MetricCard label="Completed" value={countFor("completed")} detail={`${passed} passed · ${failed} failed or partial`} tone="success" />
        <MetricCard label="Cancelled" value={countFor("cancelled")} detail="No result was recorded." />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Inspection schedule</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              {canRecord
                ? "Open an inspection to record or amend an official result."
                : "You can view inspections. Recording an official result requires the inspector or municipal administrator role."}
            </p>
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="q" className="block text-2xs font-medium text-ink-subtle">
                Search
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <Input id="q" name="q" defaultValue={q} placeholder="Permit or address" className="h-8 w-40 pl-8 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="status" className="block text-2xs font-medium text-ink-subtle">
                Status
              </label>
              <Select id="status" name="status" defaultValue={status} className="h-8 w-32 text-xs">
                <option value="all">All</option>
                {STATUSES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <label htmlFor="type" className="block text-2xs font-medium text-ink-subtle">
                Type
              </label>
              <Select id="type" name="type" defaultValue={type} className="h-8 w-32 text-xs">
                <option value="all">All</option>
                {TYPES.map((option) => (
                  <option key={option} value={option}>
                    {option.charAt(0).toUpperCase() + option.slice(1)}
                  </option>
                ))}
              </Select>
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Apply
            </Button>
            {hasFilters ? (
              <Link href="/staff/inspections" className="pb-1.5 text-2xs text-ink-subtle hover:text-ink">
                Reset
              </Link>
            ) : null}
          </form>
        </CardHeader>

        {rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" aria-hidden />}
            title={hasFilters ? "No inspections match those filters" : "No inspections yet"}
            description={
              hasFilters
                ? "Clear the filters to see every inspection in the municipality."
                : "Request an inspection from an issued permit and it will appear here."
            }
            action={
              hasFilters ? (
                <Link href="/staff/inspections" className="text-xs text-brand hover:underline">
                  Clear filters
                </Link>
              ) : undefined
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">Inspections in the municipality, with type, status, schedule, and result.</caption>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Type</TH>
                  <TH>Status</TH>
                  <TH>Scheduled</TH>
                  <TH>Inspector</TH>
                  <TH>Result</TH>
                  <TH>Requested by</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {rows.map((inspection) => (
                  <TR key={inspection.id}>
                    <TD>
                      <Link href={`/staff/permits/${inspection.permit_id}`} className="font-medium text-brand hover:underline">
                        {inspection.permit_number}
                      </Link>
                      <p className="text-2xs text-ink-subtle">{inspection.address}</p>
                    </TD>
                    <TD className="text-xs capitalize text-ink-muted">{inspection.inspection_type}</TD>
                    <TD>
                      <Badge tone={STATUS_TONE[inspection.status] ?? "neutral"} className="capitalize" dot>
                        {inspection.status}
                      </Badge>
                    </TD>
                    <TD className="text-xs text-ink-muted">
                      {inspection.scheduled_for ? formatDateTime(inspection.scheduled_for) : "Not scheduled"}
                    </TD>
                    <TD className="text-xs text-ink-muted">{inspection.inspector ?? "Unassigned"}</TD>
                    <TD className="text-xs">
                      {inspection.result ? (
                        <Badge tone={inspection.result === "passed" ? "success" : inspection.result === "cancelled" ? "neutral" : "danger"}>
                          {INSPECTION_RESULT_LABELS[inspection.result as InspectionResultValue] ?? inspection.result}
                        </Badge>
                      ) : (
                        <span className="text-ink-subtle">—</span>
                      )}
                    </TD>
                    <TD className="text-xs text-ink-subtle">
                      {inspection.requested_by_name ?? "Applicant"}
                      <span className="block text-2xs">{formatDate(inspection.created_at)}</span>
                    </TD>
                    <TD className="text-right">
                      <Link href={`/staff/inspections/${inspection.id}`} className="whitespace-nowrap text-xs text-brand hover:underline">
                        Open
                      </Link>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <p className="text-2xs leading-relaxed text-ink-subtle">
        Showing up to 150 inspections, newest requests first. AI can organise inspection notes but cannot decide that a
        building is safe, pass an inspection, or close a permit. Those decisions require an authorised human and are written
        to the audit trail.
      </p>
    </div>
  );
}
