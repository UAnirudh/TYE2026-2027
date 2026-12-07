import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { all, count, verifyAuditChain } from "@civiclayer/database";
import { formatDateTime, formatNumber } from "@civiclayer/contracts";
import { Badge, Card, CardHeader, CardTitle, Input, PageHeader, TableWrap, cn } from "@civiclayer/ui";
import { requirePermission } from "@/lib/auth";
import { DemoNotice, InfoNote, TableEmptyRow, humanize } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Audit log" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

function pageHref(page: number, query: string): string {
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (page > 1) search.set("page", String(page));
  const value = search.toString();
  return value ? `/staff/audit?${value}` : "/staff/audit";
}

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const session = await requirePermission("audit.read");
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const requestedPage = Math.max(1, Number(params.page ?? 1) || 1);

  // "!" is the LIKE escape character, chosen because backslashes are awkward in
  // SQL string literals across drivers.
  const like = `%${query.replace(/[%_!]/g, (match) => `!${match}`)}%`;
  const where = query
    ? "e.municipality_id = ? AND (e.action LIKE ? ESCAPE '!' OR e.entity_id LIKE ? ESCAPE '!' OR u.name LIKE ? ESCAPE '!' OR e.actor_role LIKE ? ESCAPE '!')"
    : "e.municipality_id = ?";
  const filterParams = query ? [municipalityId, like, like, like, like] : [municipalityId];

  const total = count(
    `SELECT COUNT(*) AS c FROM audit_events e LEFT JOIN users u ON u.id = e.actor_user_id WHERE ${where}`,
    filterParams,
  );
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  const events = all<{
    id: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    actor_role: string | null;
    actor_name: string | null;
    created_at: string;
    request_id: string | null;
    hash: string;
    prev_hash: string | null;
    metadata_json: string | null;
  }>(
    `SELECT e.id, e.action, e.entity_type, e.entity_id, e.actor_role, u.name AS actor_name,
            e.created_at, e.request_id, e.hash, e.prev_hash, e.metadata_json
     FROM audit_events e LEFT JOIN users u ON u.id = e.actor_user_id
     WHERE ${where}
     ORDER BY e.created_at DESC, e.rowid DESC
     LIMIT ? OFFSET ?`,
    [...filterParams, PAGE_SIZE, (page - 1) * PAGE_SIZE],
  );

  const verification = verifyAuditChain(municipalityId);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit log"
        description="Append-only events chained by SHA-256 for each tenant. Verification recomputes the chain on every load."
        actions={
          <Badge tone={verification.ok ? "success" : "danger"} dot>
            {verification.ok ? "Chain verified" : "Chain broken"}
          </Badge>
        }
      />

      <DemoNotice />

      <div
        className={cn(
          "flex items-start gap-3 rounded-card border px-4 py-3",
          verification.ok ? "border-success/20 bg-success-soft" : "border-danger/20 bg-danger-soft",
        )}
        role="status"
      >
        {verification.ok ? (
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden />
        ) : (
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden />
        )}
        <div className="min-w-0 text-xs leading-relaxed">
          <p className={cn("font-semibold", verification.ok ? "text-success" : "text-danger")}>
            {verification.ok ? "Tamper-evident chain verified" : "Audit chain verification failed"}
          </p>
          <p className="mt-0.5 text-ink-muted">
            {verification.message}
            {verification.brokenAt ? ` First broken event: ${verification.brokenAt}.` : ""} Checked{" "}
            {formatNumber(verification.checked)} events for this tenant.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Events</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              {formatNumber(total)} event{total === 1 ? "" : "s"}
              {query ? ` matching “${query}”` : ""} · page {page} of {totalPages}
            </p>
          </div>
          <form action="/staff/audit" method="get" className="flex w-full max-w-sm items-center gap-2" role="search">
            <label htmlFor="audit-q" className="sr-only">
              Filter audit events
            </label>
            <Input id="audit-q" name="q" defaultValue={query} placeholder="Action, actor, role, or record ID" />
            <button
              type="submit"
              className="inline-flex h-9 shrink-0 items-center rounded-btn border border-line bg-surface px-3 text-[13px] font-medium text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            >
              Filter
            </button>
          </form>
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">Audit events with actor, action, record, time, request identifier, and chain hash</caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Time</th>
                <th scope="col" className="h-9 px-3 font-medium">Actor</th>
                <th scope="col" className="h-9 px-3 font-medium">Action</th>
                <th scope="col" className="h-9 px-3 font-medium">Record</th>
                <th scope="col" className="h-9 px-3 font-medium">Request</th>
                <th scope="col" className="h-9 px-3 font-medium">Chain hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {events.length === 0 ? (
                <TableEmptyRow colSpan={6} message="No audit events match this filter." />
              ) : (
                events.map((event) => (
                  <tr key={event.id} className="align-top hover:bg-surface-2/50">
                    <td className="whitespace-nowrap px-3 py-2.5 text-xs text-ink-muted">
                      {formatDateTime(event.created_at)}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-xs font-medium text-ink">{event.actor_name ?? "System"}</p>
                      <p className="text-2xs text-ink-subtle">{humanize(event.actor_role)}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                        {event.action}
                      </code>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {event.entity_type === "permit" && event.entity_id ? (
                        <Link href={`/staff/permits/${event.entity_id}`} className="text-brand hover:underline">
                          {event.entity_type} · {event.entity_id.replace("permit_", "#")}
                        </Link>
                      ) : (
                        <span className="text-ink-muted">
                          {event.entity_type}
                          {event.entity_id ? ` · ${event.entity_id}` : ""}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono text-[11px] text-ink-subtle" title={event.request_id ?? undefined}>
                        {event.request_id ? `${event.request_id.slice(0, 8)}…` : "—"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono text-[11px] text-ink-subtle" title={event.hash}>
                        {event.hash.slice(0, 12)}…
                      </span>
                      <span className="mt-0.5 block text-2xs text-ink-subtle">
                        prev {event.prev_hash ? `${event.prev_hash.slice(0, 8)}…` : "genesis"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableWrap>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-2xs">
          <span className="text-ink-subtle">
            Newest first. Retention is configured, but an automated purge job is not implemented in this build.
          </span>
          <div className="flex items-center gap-2">
            <Link
              href={pageHref(Math.max(1, page - 1), query)}
              aria-disabled={page === 1}
              className={cn(
                "rounded-btn border border-line px-2.5 py-1.5 font-medium",
                page === 1 ? "pointer-events-none text-ink-subtle opacity-50" : "text-ink hover:bg-surface-2",
              )}
            >
              Previous
            </Link>
            <span className="text-ink-subtle">
              {page} / {totalPages}
            </span>
            <Link
              href={pageHref(Math.min(totalPages, page + 1), query)}
              aria-disabled={page === totalPages}
              className={cn(
                "rounded-btn border border-line px-2.5 py-1.5 font-medium",
                page === totalPages ? "pointer-events-none text-ink-subtle opacity-50" : "text-ink hover:bg-surface-2",
              )}
            >
              Next
            </Link>
          </div>
        </div>
      </Card>

      <InfoNote>
        The hash chain detects edits or deletions made directly in the database. It is not a write-once medium: an actor
        with full database control could rewrite the entire chain. Production deployments should ship audit events to
        append-only storage with separate access control.
      </InfoNote>
    </div>
  );
}
