import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Filter, MapPin, MessageSquareWarning, Sparkles } from "lucide-react";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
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
import { formatDate, relativeTime } from "@civiclayer/contracts";
import { requirePermission } from "@/lib/auth";
import { ensureServiceRequestsSeeded } from "@/lib/seed/service-requests";
import { listStaffServiceRequests, serviceRequestStats } from "@/lib/service-requests";
import {
  PRIORITY_TARGET_HOURS,
  REQUEST_CATEGORIES,
  SERVICE_REQUEST_STATUSES,
  categoryLabel,
  statusLabel,
  type ServicePriority,
} from "@/lib/service-request-catalog";
import { RequestPriorityBadge, RequestStatusBadge } from "@/components/requests/request-status";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";

export const metadata: Metadata = { title: "311 requests" };
export const dynamic = "force-dynamic";

interface SearchParams {
  status?: string;
  category?: string;
  priority?: string;
  q?: string;
  page?: string;
}

function ageHours(createdAt: string): number {
  return (Date.now() - new Date(createdAt).getTime()) / 3_600_000;
}

export default async function StaffRequestsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const session = await requirePermission("service_request.read");
  ensureServiceRequestsSeeded();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? 1) || 1);
  const result = listStaffServiceRequests(municipalityId, {
    status: params.status,
    category: params.category,
    priority: params.priority,
    q: params.q,
    page,
    pageSize: 25,
  });
  const stats = serviceRequestStats(municipalityId);
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  const baseQuery = new URLSearchParams();
  for (const key of ["status", "category", "priority", "q"] as const) {
    if (params[key]) baseQuery.set(key, params[key] as string);
  }
  const pageHref = (target: number) => {
    const query = new URLSearchParams(baseQuery);
    query.set("page", String(target));
    return `/staff/requests?${query.toString()}`;
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="311 service requests"
        description="Non-emergency reports from residents. Staff confirm the category, set priority, and own every status change. This module never dispatches emergency services."
        actions={
          <>
            <Link href="/311" className={buttonVariants({ variant: "secondary" })}>
              Open resident form
            </Link>
            <Link href="/staff/requests?status=open" className={buttonVariants({ variant: "primary" })}>
              Open queue
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Open requests" value={stats.open} detail="Submitted, triaged, assigned, or in progress." />
        <MetricCard
          label="Past response target"
          value={stats.overdue}
          detail="Based on the internal priority target, not a legal deadline."
          tone={stats.overdue > 0 ? "danger" : "neutral"}
        />
        <MetricCard label="Resolved or closed" value={stats.resolved} detail="Requests with a recorded resolution." />
        <MetricCard
          label="Median time to resolution"
          value={stats.medianResolutionHours === null ? "—" : `${stats.medianResolutionHours.toFixed(1)}h`}
          detail="Observed from created to closed timestamps for resolved requests."
        />
      </div>

      <Card className="border-info/20 bg-info-soft/40">
        <CardContent className="flex flex-col gap-2 py-3 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-info" aria-hidden />
            <span>
              Category, routing, duplicate flags, and summaries are rule-based suggestions. A person must confirm them.
              No request is auto-closed, and staff can override every suggestion.
            </span>
          </p>
          <Link href="/staff/requests?status=open" className="shrink-0 text-info hover:underline">
            Review the open queue
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-ink-subtle" aria-hidden />
            <CardTitle>Request queue</CardTitle>
            <Badge tone="neutral">{result.total}</Badge>
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div>
              <label htmlFor="filter-status" className="mb-1 block text-2xs font-medium text-ink-subtle">
                Status
              </label>
              <Select id="filter-status" name="status" defaultValue={params.status ?? ""} className="h-8 w-32 text-xs">
                <option value="">All</option>
                <option value="open">Open (not resolved)</option>
                {SERVICE_REQUEST_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {statusLabel(status)}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="filter-category" className="mb-1 block text-2xs font-medium text-ink-subtle">
                Category
              </label>
              <Select id="filter-category" name="category" defaultValue={params.category ?? ""} className="h-8 w-40 text-xs">
                <option value="">All categories</option>
                {REQUEST_CATEGORIES.map((category) => (
                  <option key={category.key} value={category.key}>
                    {category.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="filter-priority" className="mb-1 block text-2xs font-medium text-ink-subtle">
                Priority
              </label>
              <Select id="filter-priority" name="priority" defaultValue={params.priority ?? ""} className="h-8 w-24 text-xs">
                <option value="">All</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </Select>
            </div>
            <div>
              <label htmlFor="filter-q" className="mb-1 block text-2xs font-medium text-ink-subtle">
                Search
              </label>
              <input
                id="filter-q"
                name="q"
                defaultValue={params.q ?? ""}
                placeholder="Reference, address, text"
                className="h-8 w-48 rounded-input border border-line bg-surface px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              />
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Apply
            </Button>
            {Object.keys(params).length > 0 ? (
              <Link href="/staff/requests" className="text-2xs text-ink-muted hover:text-ink">
                Clear
              </Link>
            ) : null}
          </form>
        </CardHeader>

        <TableWrap>
          <Table>
            <caption className="sr-only">
              311 service requests for this municipality, with category, status, priority, assignment, and age.
            </caption>
            <THead>
              <TR>
                <TH>Reference</TH>
                <TH>Issue</TH>
                <TH>Location</TH>
                <TH>Status</TH>
                <TH>Priority</TH>
                <TH>Owner</TH>
                <TH>Received</TH>
                <TH className="text-right">Age</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {result.rows.length === 0 ? (
                <EmptyTableRow colSpan={9}>
                  No requests match these filters. Try clearing the search or choose another status.
                </EmptyTableRow>
              ) : (
                result.rows.map((request) => {
                  const hours = ageHours(request.created_at);
                  const target = PRIORITY_TARGET_HOURS[(request.priority as ServicePriority) ?? "normal"] ?? 168;
                  const open = !["resolved", "closed", "rejected"].includes(request.status);
                  const overdue = open && hours > target;
                  return (
                    <TR key={request.id}>
                      <TD>
                        <Link href={`/staff/requests/${request.id}`} className="font-mono text-xs font-medium text-brand hover:underline">
                          {request.reference}
                        </Link>
                        {request.duplicate_reference ? (
                          <p className="mt-0.5 flex items-center gap-1 text-2xs text-warning">
                            <MessageSquareWarning className="h-3 w-3" aria-hidden /> possible duplicate of {request.duplicate_reference}
                          </p>
                        ) : null}
                      </TD>
                      <TD>
                        <span className="text-xs font-medium text-ink">{categoryLabel(request.category)}</span>
                        <p className="max-w-[260px] truncate text-2xs text-ink-subtle">{request.description}</p>
                      </TD>
                      <TD className="max-w-[180px]">
                        <span className="flex items-center gap-1 truncate text-xs text-ink-muted">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden /> {request.address_line1}
                        </span>
                        <p className="text-2xs text-ink-subtle">
                          {request.city}, {request.state} {request.postal_code ?? ""}
                        </p>
                      </TD>
                      <TD>
                        <RequestStatusBadge status={request.status} />
                      </TD>
                      <TD>
                        <RequestPriorityBadge priority={request.priority} />
                      </TD>
                      <TD className="text-xs text-ink-muted">
                        {request.department_name ?? "Unrouted"}
                        <p className="text-2xs text-ink-subtle">{request.assignee_name ?? "Unassigned"}</p>
                      </TD>
                      <TD className="whitespace-nowrap text-xs text-ink-muted">
                        {formatDate(request.created_at)}
                        <p className="text-2xs text-ink-subtle">{relativeTime(request.created_at)}</p>
                      </TD>
                      <TD className="text-right text-xs">
                        <span className={overdue ? "font-medium text-danger" : "text-ink-muted"}>
                          {hours < 24 ? `${hours.toFixed(0)}h` : `${(hours / 24).toFixed(0)}d`}
                        </span>
                        {overdue ? (
                          <p className="flex items-center justify-end gap-1 text-2xs text-danger">
                            <AlertTriangle className="h-3 w-3" aria-hidden /> past target
                          </p>
                        ) : null}
                      </TD>
                      <TD className="text-right">
                        <Link
                          href={`/staff/requests/${request.id}`}
                          className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-brand hover:underline"
                        >
                          Open <ArrowRight className="h-3 w-3" aria-hidden />
                        </Link>
                      </TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </TableWrap>

        <div className="flex flex-col items-center justify-between gap-2 border-t border-line px-4 py-3 text-xs text-ink-muted sm:flex-row">
          <p>
            Showing {result.rows.length === 0 ? 0 : (result.page - 1) * result.pageSize + 1}–
            {(result.page - 1) * result.pageSize + result.rows.length} of {result.total}
          </p>
          <div className="flex items-center gap-2">
            {result.page > 1 ? (
              <Link href={pageHref(result.page - 1)} className="rounded border border-line px-2.5 py-1 hover:bg-surface-2">
                Previous
              </Link>
            ) : (
              <span className="rounded border border-line px-2.5 py-1 opacity-40">Previous</span>
            )}
            <span>
              Page {result.page} of {totalPages}
            </span>
            {result.page < totalPages ? (
              <Link href={pageHref(result.page + 1)} className="rounded border border-line px-2.5 py-1 hover:bg-surface-2">
                Next
              </Link>
            ) : (
              <span className="rounded border border-line px-2.5 py-1 opacity-40">Next</span>
            )}
          </div>
        </div>
      </Card>

      {result.total === 0 ? (
        <Card>
          <EmptyState
            icon={<MapPin className="h-6 w-6" aria-hidden />}
            title="No service requests yet"
            description="Residents can submit non-emergency issues through the public 311 form. This demonstration seeds synthetic requests automatically."
            action={
              <Link href="/311" className={buttonVariants({ variant: "primary" })}>
                Open the resident form
              </Link>
            }
          />
        </Card>
      ) : null}
    </div>
  );
}
