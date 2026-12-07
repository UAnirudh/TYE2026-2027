import type { Metadata } from "next";
import Link from "next/link";
import { Download, FilterX, Plus, Search } from "lucide-react";
import { Badge, Card, PageHeader, buttonVariants, cn, EmptyState } from "@civiclayer/ui";
import { STATUS_LABELS, type PermitStatus } from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { SAVED_VIEWS, listPermits, permitFilterOptions } from "@/lib/permit-query";
import { PermitTable } from "@/components/permits/permit-table";
import { can } from "@civiclayer/auth";

export const metadata: Metadata = { title: "Permits" };
export const dynamic = "force-dynamic";

function toQuery(params: Record<string, string | undefined>, page: number): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  search.set("page", String(page));
  return search.toString();
}

export default async function PermitsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await requireStaff();
  const params = await searchParams;
  const view = params.view ?? "all";
  const filters = {
    view,
    q: params.q,
    status: params.status,
    department: params.department,
    type: params.type,
    assignee: params.assignee,
    page: Math.max(1, Number(params.page ?? 1)),
    pageSize: 25,
    sort: params.sort,
  };
  const result = listPermits(session, filters);
  const options = permitFilterOptions(session.municipalityId ?? "");
  const canAssign = can(session.role, "permit.assign");
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const exportQuery = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value && key !== "page" && key !== "pageSize") exportQuery.set(key, String(value));
  }
  const activeFilters = [
    filters.q ? `Search: ${filters.q}` : null,
    filters.status ? `Status: ${STATUS_LABELS[filters.status as PermitStatus] ?? filters.status}` : null,
    filters.department ? `Department: ${options.departments.find((item) => item.id === filters.department)?.name ?? filters.department}` : null,
    filters.type ? `Type: ${options.types.find((item) => item.id === filters.type)?.name ?? filters.type}` : null,
    filters.assignee === "none" ? "Unassigned" : filters.assignee ? `Assignee: ${options.reviewers.find((item) => item.id === filters.assignee)?.name ?? filters.assignee}` : null,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Permits"
        description="Every application in this municipality, with server-side search and filters. Counts come from the demonstration database."
        actions={
          <>
            <a href={`/api/v1/permits/export.csv?${exportQuery.toString()}`} className={buttonVariants({ variant: "secondary" })}>
              <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
            </a>
            <Link href="/staff/permits/new" className={buttonVariants({ variant: "primary" })}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> New permit
            </Link>
          </>
        }
      />

      <Card>
        <div className="scrollbar-thin overflow-x-auto border-b border-line px-2 pt-2">
          <nav aria-label="Saved views" className="flex min-w-max gap-0.5">
            {SAVED_VIEWS.map((savedView) => (
              <Link
                key={savedView.key}
                href={`/staff/permits?view=${savedView.key}`}
                aria-current={view === savedView.key ? "page" : undefined}
                className={cn(
                  "rounded-t-md border-b-2 px-2.5 py-2 text-xs font-medium transition-colors",
                  view === savedView.key
                    ? "border-brand text-brand"
                    : "border-transparent text-ink-muted hover:bg-surface-2 hover:text-ink",
                )}
              >
                {savedView.label}
              </Link>
            ))}
          </nav>
        </div>

        <form action="/staff/permits" method="get" className="flex flex-wrap items-end gap-2 border-b border-line px-3 py-3">
          <input type="hidden" name="view" value={view} />
          <label className="flex min-w-[200px] flex-1 flex-col gap-1 text-2xs font-medium text-ink-muted">
            Search
            <span className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
              <input
                name="q"
                defaultValue={filters.q ?? ""}
                placeholder="Permit number, address, or applicant"
                className="h-8 w-full rounded-input border border-line bg-surface pl-8 pr-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              />
            </span>
          </label>
          <label className="flex flex-col gap-1 text-2xs font-medium text-ink-muted">
            Status
            <select name="status" defaultValue={filters.status ?? ""} className="h-8 rounded-input border border-line bg-surface px-2 text-xs">
              <option value="">Any status</option>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-2xs font-medium text-ink-muted">
            Department
            <select name="department" defaultValue={filters.department ?? ""} className="h-8 rounded-input border border-line bg-surface px-2 text-xs">
              <option value="">Any department</option>
              {options.departments.map((department) => (
                <option key={department.id} value={department.id}>{department.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-2xs font-medium text-ink-muted">
            Type
            <select name="type" defaultValue={filters.type ?? ""} className="h-8 rounded-input border border-line bg-surface px-2 text-xs">
              <option value="">Any type</option>
              {options.types.map((type) => (
                <option key={type.id} value={type.id}>{type.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-2xs font-medium text-ink-muted">
            Reviewer
            <select name="assignee" defaultValue={filters.assignee ?? ""} className="h-8 rounded-input border border-line bg-surface px-2 text-xs">
              <option value="">Anyone</option>
              <option value="none">Unassigned</option>
              {options.reviewers.map((reviewer) => (
                <option key={reviewer.id} value={reviewer.id}>{reviewer.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonVariants({ variant: "secondary", size: "sm" })}>Apply</button>
          {activeFilters.length > 0 ? (
            <Link href={`/staff/permits?view=${view}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <FilterX className="h-3.5 w-3.5" aria-hidden /> Clear
            </Link>
          ) : null}
        </form>

        {activeFilters.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
            {activeFilters.map((filter) => (
              <Badge key={filter} tone="neutral" size="sm">{filter}</Badge>
            ))}
          </div>
        ) : null}

        {result.rows.length === 0 ? (
          <EmptyState
            title="No permits match these filters"
            description="Try a different saved view, clear the filters, or create a new application."
            action={<Link href="/staff/permits/new" className={buttonVariants({ variant: "primary", size: "sm" })}>New permit</Link>}
          />
        ) : (
          <PermitTable rows={result.rows} canAssign={canAssign} />
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-xs text-ink-subtle">
          <span>
            {result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1}–
            {Math.min(result.page * result.pageSize, result.total)} of {result.total}
          </span>
          <div className="flex items-center gap-1">
            {result.page > 1 ? (
              <Link href={`/staff/permits?${toQuery({ ...params, view }, result.page - 1)}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Previous
              </Link>
            ) : (
              <span className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "pointer-events-none opacity-50")}>Previous</span>
            )}
            <span className="px-2">Page {result.page} of {totalPages}</span>
            {result.page < totalPages ? (
              <Link href={`/staff/permits?${toQuery({ ...params, view }, result.page + 1)}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Next
              </Link>
            ) : (
              <span className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "pointer-events-none opacity-50")}>Next</span>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
