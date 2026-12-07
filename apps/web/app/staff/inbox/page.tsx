import type { Metadata } from "next";
import Link from "next/link";
import { Inbox, MessageSquare, Search, ShieldAlert } from "lucide-react";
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
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  cn,
} from "@civiclayer/ui";
import { formatDateTime, relativeTime, truncate } from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";

export const metadata: Metadata = { title: "Inbox" };
export const dynamic = "force-dynamic";

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ visibility?: string; q?: string }>;
}) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const visibility = ["all", "internal", "applicant"].includes(params.visibility ?? "")
    ? (params.visibility as string)
    : "all";
  const q = (params.q ?? "").trim().slice(0, 80);

  const conditions = ["p.municipality_id = ?", "p.deleted_at IS NULL"];
  const queryParams: (string | number)[] = [municipalityId];
  if (visibility !== "all") {
    conditions.push("m.visibility = ?");
    queryParams.push(visibility);
  }
  if (q) {
    conditions.push("(m.body LIKE ? OR p.permit_number LIKE ? OR pr.address_line1 LIKE ?)");
    queryParams.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const messages = all<{
    id: string;
    body: string;
    visibility: string;
    created_at: string;
    author_name: string;
    author_role: string;
    permit_id: string;
    permit_number: string;
    permit_status: string;
    address: string;
  }>(
    `SELECT m.id, m.body, m.visibility, m.created_at, u.name AS author_name, COALESCE(am.role, 'staff') AS author_role,
            p.id AS permit_id, p.permit_number, p.status AS permit_status, pr.address_line1 AS address
     FROM messages m
     JOIN permits p ON p.id = m.permit_id
     JOIN properties pr ON pr.id = p.property_id
     JOIN users u ON u.id = m.author_user_id
     LEFT JOIN memberships am ON am.user_id = u.id AND am.municipality_id = p.municipality_id AND am.status = 'active'
     WHERE ${conditions.join(" AND ")}
     ORDER BY m.created_at DESC
     LIMIT 150`,
    queryParams,
  );

  const internal = count(
    `SELECT COUNT(*) AS c FROM messages m JOIN permits p ON p.id = m.permit_id
     WHERE p.municipality_id = ? AND m.visibility = 'internal' AND p.deleted_at IS NULL`,
    [municipalityId],
  );
  const applicantVisible = count(
    `SELECT COUNT(*) AS c FROM messages m JOIN permits p ON p.id = m.permit_id
     WHERE p.municipality_id = ? AND m.visibility = 'applicant' AND p.deleted_at IS NULL`,
    [municipalityId],
  );
  const recentInternal = count(
    `SELECT COUNT(*) AS c FROM messages m JOIN permits p ON p.id = m.permit_id
     WHERE p.municipality_id = ? AND m.visibility = 'internal' AND m.created_at >= ? AND p.deleted_at IS NULL`,
    [municipalityId, new Date(Date.now() - 7 * 86_400_000).toISOString()],
  );

  const tabs = [
    { key: "all", label: "All messages", count: internal + applicantVisible },
    { key: "internal", label: "Internal notes", count: internal },
    { key: "applicant", label: "Applicant-visible", count: applicantVisible },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Inbox"
        description="Internal staff notes and applicant-visible correspondence for this municipality. Messages are read-only here; replies are composed from the permit workspace."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Internal notes" value={internal} detail="Visible to staff only. Never sent to the applicant." />
        <MetricCard label="Applicant-visible" value={applicantVisible} detail="Shown in the applicant portal for the permit." />
        <MetricCard label="Internal, last 7 days" value={recentInternal} detail="Recent notes across all files." tone="brand" />
        <MetricCard label="Total messages" value={internal + applicantVisible} detail="Across all permits in this municipality." />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Messages</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Internal notes are visually distinct and labelled. Read state is not tracked in this demonstration.
            </p>
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="q" className="block text-2xs font-medium text-ink-subtle">
                Search
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <Input id="q" name="q" defaultValue={q} placeholder="Permit, address, or text" className="h-8 w-48 pl-8 text-xs" />
              </div>
            </div>
            <input type="hidden" name="visibility" value={visibility} />
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
            {q ? (
              <Link href={`/staff/inbox?visibility=${visibility}`} className="pb-1.5 text-2xs text-ink-subtle hover:text-ink">
                Reset
              </Link>
            ) : null}
          </form>
        </CardHeader>

        <nav className="flex flex-wrap gap-1 border-b border-line px-5 py-2" aria-label="Message visibility">
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={`/staff/inbox?visibility=${tab.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              aria-current={visibility === tab.key ? "page" : undefined}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                visibility === tab.key ? "bg-brand-soft text-brand" : "text-ink-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              {tab.label} <span className="ml-1 text-2xs text-ink-subtle">{tab.count}</span>
            </Link>
          ))}
        </nav>

        {messages.length === 0 ? (
          <EmptyState
            icon={<Inbox className="h-6 w-6" aria-hidden />}
            title={q || visibility !== "all" ? "No messages match those filters" : "No messages yet"}
            description={
              q || visibility !== "all"
                ? "Try a different filter or search term."
                : "Messages appear here once staff or applicants communicate on a permit."
            }
            action={
              q || visibility !== "all" ? (
                <Link href="/staff/inbox" className="text-xs text-brand hover:underline">
                  Clear filters
                </Link>
              ) : undefined
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">Messages with permit, author, visibility, and timestamp.</caption>
              <THead>
                <TR>
                  <TH>Message</TH>
                  <TH>Permit</TH>
                  <TH>From</TH>
                  <TH>Visibility</TH>
                  <TH>When</TH>
                </TR>
              </THead>
              <TBody>
                {messages.map((message) => (
                  <TR key={message.id} className={message.visibility === "internal" ? "bg-warning-soft/30" : undefined}>
                    <TD className="max-w-[420px]">
                      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink">
                        {message.visibility === "internal" ? (
                          <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0 text-warning" aria-hidden />
                        ) : (
                          <MessageSquare className="mt-0.5 h-3 w-3 shrink-0 text-ink-subtle" aria-hidden />
                        )}
                        <span title={message.body}>{truncate(message.body, 220)}</span>
                      </p>
                    </TD>
                    <TD>
                      <Link href={`/staff/permits/${message.permit_id}`} className="font-medium text-brand hover:underline">
                        {message.permit_number}
                      </Link>
                      <p className="text-2xs text-ink-subtle">{message.address}</p>
                    </TD>
                    <TD className="text-xs text-ink-muted">
                      {message.author_name}
                      <span className="block text-2xs capitalize text-ink-subtle">{message.author_role.replace(/_/g, " ")}</span>
                    </TD>
                    <TD>
                      <Badge tone={message.visibility === "internal" ? "warning" : "info"} size="sm">
                        {message.visibility === "internal" ? "Internal only" : "Applicant-visible"}
                      </Badge>
                    </TD>
                    <TD className="text-xs text-ink-subtle">
                      <span title={formatDateTime(message.created_at)}>{relativeTime(message.created_at)}</span>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>What the applicant can and cannot see</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Communication boundaries are enforced by the API query, not just the UI.</p>
          </div>
        </CardHeader>
        <div className="grid gap-3 px-5 py-4 text-xs leading-relaxed text-ink-muted sm:grid-cols-2">
          <div className="rounded-md border border-line bg-surface-2 p-3">
            <p className="font-medium text-ink">Applicant-visible messages</p>
            <p className="mt-1">Appear in the portal alongside the application. They never include internal reviewer notes.</p>
          </div>
          <div className="rounded-md border border-warning/20 bg-warning-soft p-3">
            <p className="font-medium text-warning">Internal-only notes</p>
            <p className="mt-1 text-warning/90">Stay in the staff workspace, are labelled in this inbox, and are excluded from portal queries.</p>
          </div>
        </div>
      </Card>

      <p className="flex items-center gap-1.5 text-2xs text-ink-subtle">
        <ShieldAlert className="h-3 w-3" aria-hidden /> Showing the 150 most recent messages. This inbox is read-only by
        design; sending communications is a separate, audited flow from the permit record.
      </p>
    </div>
  );
}
