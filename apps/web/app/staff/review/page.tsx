import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Search, Sparkles } from "lucide-react";
import { all, count } from "@civiclayer/database";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@civiclayer/ui";
import { daysBetween, formatNumber, relativeTime } from "@civiclayer/contracts";
import { requireStaff, sessionCan } from "@/lib/auth";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";

export const metadata: Metadata = { title: "AI review queue" };
export const dynamic = "force-dynamic";

interface QueueRow {
  id: string;
  permit_number: string;
  status: string;
  priority: string;
  address: string;
  type_name: string;
  reviewer: string | null;
  pending: number;
  critical: number;
  high: number;
  medium: number;
  unverified: number;
  oldest_pending: string | null;
  last_run: string | null;
}

export default async function ReviewQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ severity?: string; q?: string }>;
}) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const severity = ["all", "high", "medium"].includes(params.severity ?? "") ? (params.severity as string) : "all";
  const q = (params.q ?? "").trim().slice(0, 80);

  const conditions: string[] = [
    "p.municipality_id = ?",
    "p.deleted_at IS NULL",
    "f.reviewer_disposition = 'pending'",
    "f.superseded_at IS NULL",
  ];
  const queryParams: (string | number)[] = [municipalityId];
  if (severity === "high") conditions.push("f.severity IN ('critical','high')");
  if (severity === "medium") conditions.push("f.severity = 'medium'");
  if (q) {
    conditions.push("(p.permit_number LIKE ? OR pr.address_line1 LIKE ?)");
    queryParams.push(`%${q}%`, `%${q}%`);
  }

  const rows = all<QueueRow>(
    `SELECT p.id, p.permit_number, p.status, p.priority, pr.address_line1 AS address, pt.name AS type_name,
            u.name AS reviewer,
            COUNT(f.id) AS pending,
            SUM(CASE WHEN f.severity = 'critical' THEN 1 ELSE 0 END) AS critical,
            SUM(CASE WHEN f.severity = 'high' THEN 1 ELSE 0 END) AS high,
            SUM(CASE WHEN f.severity = 'medium' THEN 1 ELSE 0 END) AS medium,
            SUM(CASE WHEN f.verification_status = 'unverified' THEN 1 ELSE 0 END) AS unverified,
            MIN(f.created_at) AS oldest_pending,
            (SELECT MAX(r.created_at) FROM review_runs r WHERE r.permit_id = p.id) AS last_run
     FROM findings f
     JOIN permits p ON p.id = f.permit_id
     JOIN properties pr ON pr.id = p.property_id
     JOIN permit_types pt ON pt.id = p.permit_type_id
     LEFT JOIN users u ON u.id = p.assigned_reviewer_id
     WHERE ${conditions.join(" AND ")}
     GROUP BY p.id
     ORDER BY critical DESC, high DESC, pending DESC
     LIMIT 100`,
    queryParams,
  );

  const totals = all<{ pending: number; permits: number; critical: number; unverified: number }>(
    `SELECT COUNT(f.id) AS pending,
            COUNT(DISTINCT p.id) AS permits,
            SUM(CASE WHEN f.severity IN ('critical','high') THEN 1 ELSE 0 END) AS critical,
            SUM(CASE WHEN f.verification_status = 'unverified' THEN 1 ELSE 0 END) AS unverified
     FROM findings f JOIN permits p ON p.id = f.permit_id
     WHERE p.municipality_id = ? AND p.deleted_at IS NULL AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL`,
    [municipalityId],
  )[0] ?? { pending: 0, permits: 0, critical: 0, unverified: 0 };

  const failedRuns = all<{
    id: string;
    permit_id: string;
    permit_number: string;
    created_at: string;
    error: string | null;
    trigger: string;
  }>(
    `SELECT r.id, r.permit_id, p.permit_number, r.created_at, r.error, r.trigger
     FROM review_runs r JOIN permits p ON p.id = r.permit_id
     WHERE r.municipality_id = ? AND r.status = 'failed' AND p.deleted_at IS NULL
     ORDER BY r.created_at DESC LIMIT 8`,
    [municipalityId],
  );

  const awaitingRun = count(
    `SELECT COUNT(*) AS c FROM review_runs r JOIN permits p ON p.id = r.permit_id
     WHERE r.municipality_id = ? AND r.status IN ('queued','running') AND p.deleted_at IS NULL`,
    [municipalityId],
  );

  const oldest = rows
    .map((row) => row.oldest_pending)
    .filter((value): value is string => Boolean(value))
    .sort()[0];

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI review queue"
        description="Applications with recommendations that still need a human disposition. AI never approves, denies, or issues a permit; these findings are advisory until a reviewer acts on them."
        actions={
          <Badge tone="warning" dot>
            Human disposition required
          </Badge>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Applications with pending findings" value={formatNumber(totals.permits)} detail="Distinct permits in this municipality." />
        <MetricCard label="Pending findings" value={formatNumber(totals.pending)} detail="Every recommendation needs confirm, modify, dismiss, or a request for more information." />
        <MetricCard
          label="High or critical"
          value={formatNumber(totals.critical)}
          detail="Review these first; severity reflects the configured rule, not a probability."
          tone={Number(totals.critical) > 0 ? "warning" : "neutral"}
        />
        <MetricCard
          label="Oldest pending"
          value={oldest ? `${daysBetween(oldest)}d` : "—"}
          detail={oldest ? `Oldest unreviewed finding created ${relativeTime(oldest)}.` : "No pending findings."}
          tone={oldest && daysBetween(oldest) > 14 ? "danger" : "neutral"}
        />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Queue</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Sorted by severity. Open the workbench to see the evidence, regulation citation, and reviewer controls.
            </p>
          </div>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="q" className="block text-2xs font-medium text-ink-subtle">
                Search
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <Input id="q" name="q" defaultValue={q} placeholder="Permit or address" className="h-8 w-44 pl-8 text-xs" />
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="severity" className="block text-2xs font-medium text-ink-subtle">
                Severity
              </label>
              <Select id="severity" name="severity" defaultValue={severity} className="h-8 w-32 text-xs">
                <option value="all">All</option>
                <option value="high">High &amp; critical</option>
                <option value="medium">Medium</option>
              </Select>
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Apply
            </Button>
            {severity !== "all" || q ? (
              <Link href="/staff/review" className="pb-1.5 text-2xs text-ink-subtle hover:text-ink">
                Reset
              </Link>
            ) : null}
          </form>
        </CardHeader>
        <TableWrap>
          <Table>
            <caption className="sr-only">Applications with pending AI findings, ordered by severity.</caption>
            <THead>
              <TR>
                <TH>Permit</TH>
                <TH>Status</TH>
                <TH>Reviewer</TH>
                <TH className="text-right">Pending</TH>
                <TH className="text-right">High / critical</TH>
                <TH className="text-right">Unverified evidence</TH>
                <TH>Last run</TH>
                <TH />
              </TR>
            </THead>
            <TBody>
              {rows.length === 0 ? (
                <EmptyTableRow colSpan={8}>
                  No applications match this filter. Every recommendation has been dispositioned, or no review has run yet.
                </EmptyTableRow>
              ) : (
                rows.map((row) => (
                  <TR key={row.id}>
                    <TD>
                      <Link href={`/staff/permits/${row.id}`} className="font-medium text-brand hover:underline">
                        {row.permit_number}
                      </Link>
                      <p className="text-2xs text-ink-subtle">
                        {row.address} · {row.type_name}
                      </p>
                    </TD>
                    <TD><StatusBadge status={row.status} /></TD>
                    <TD className="text-xs text-ink-muted">{row.reviewer ?? "Unassigned"}</TD>
                    <TD className="text-right text-xs font-medium tabular-nums">{row.pending}</TD>
                    <TD className="text-right text-xs tabular-nums">
                      {Number(row.critical) + Number(row.high) > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-warning">
                          <AlertTriangle className="h-3 w-3" aria-hidden /> {Number(row.critical) + Number(row.high)}
                        </span>
                      ) : (
                        <span className="text-ink-subtle">0</span>
                      )}
                    </TD>
                    <TD className="text-right text-xs tabular-nums text-ink-muted">{row.unverified}</TD>
                    <TD className="text-xs text-ink-subtle">{row.last_run ? relativeTime(row.last_run) : "Not run"}</TD>
                    <TD className="text-right">
                      <Link
                        href={`/staff/permits/${row.id}/review`}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-brand hover:underline"
                      >
                        Workbench <ArrowRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </TableWrap>
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Review runs needing attention</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">
                Failed runs are retained with their error so a reviewer can see why a check did not complete.
              </p>
            </div>
            <Badge tone={failedRuns.length > 0 ? "danger" : "neutral"}>{failedRuns.length} failed</Badge>
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Review runs that failed, with trigger, time, and recorded error.</caption>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Trigger</TH>
                  <TH>When</TH>
                  <TH>Error</TH>
                </TR>
              </THead>
              <TBody>
                {failedRuns.length === 0 ? (
                  <EmptyTableRow colSpan={4}>No failed review runs. Queued or running runs are tracked separately.</EmptyTableRow>
                ) : (
                  failedRuns.map((run) => (
                    <TR key={run.id}>
                      <TD>
                        <Link href={`/staff/permits/${run.permit_id}`} className="font-medium text-brand hover:underline">
                          {run.permit_number}
                        </Link>
                      </TD>
                      <TD className="text-xs capitalize text-ink-muted">{run.trigger.replace(/_/g, " ")}</TD>
                      <TD className="text-xs text-ink-subtle">{relativeTime(run.created_at)}</TD>
                      <TD className="max-w-[280px] truncate text-xs text-danger" title={run.error ?? undefined}>
                        {run.error ?? "No error recorded."}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </TableWrap>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>How this queue works</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Rule-generated, evidence-checked, human-decided.</p>
            </div>
            <Sparkles className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-3 text-xs leading-relaxed text-ink-muted">
            <p>
              Deterministic rules run first. The AI layer may add findings only when a document excerpt and an adopted
              regulation section can both be cited; otherwise it abstains.
            </p>
            <p>
              <span className="font-medium text-ink">Unverified evidence</span> means a human must check the drawing before
              relying on the finding. It is not a confidence score.
            </p>
            <p>
              <span className="font-medium text-ink">No auto-send.</span> Correction notices only include findings a reviewer
              confirmed or modified.
            </p>
            <p className="border-t border-line pt-3">
              {awaitingRun > 0
                ? `${formatNumber(awaitingRun)} review run${awaitingRun === 1 ? " is" : "s are"} queued or running. New findings appear here when the run completes.`
                : "No review runs are queued or running right now."}
              {sessionCan(session, "review.run") ? " You can start a new run from an application's review workspace." : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      <p className="text-2xs text-ink-subtle">
        Showing up to 100 applications. Findings whose evidence failed validation are never promoted to a correction
        notice; they remain visible to staff for transparency.
      </p>
    </div>
  );
}
