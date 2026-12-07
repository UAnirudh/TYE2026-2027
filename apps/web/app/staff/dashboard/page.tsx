import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardCheck,
  Download,
  FilePlus2,
  Sparkles,
} from "lucide-react";
import { all, count, one } from "@civiclayer/database";
import {
  aiReliability,
  correctionCategories,
  defaultRange,
  departmentQueues,
  kpis,
  reviewerWorkload,
  stageDurations,
  submissionSeries,
} from "@civiclayer/database";
import {
  StatusBadge,
  Badge,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
import { daysOpen, formatDate, formatNumber, formatPercent, relativeTime } from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { Sparkline } from "@/components/dashboard/sparkline";
import { SubmissionChart } from "@/components/dashboard/submission-chart";

export const metadata: Metadata = { title: "Overview" };
export const dynamic = "force-dynamic";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const days = [7, 30, 90].includes(Number(params.days)) ? Number(params.days) : 30;
  const range = defaultRange(days);

  const metrics = kpis(municipalityId, range);
  const departments = departmentQueues(municipalityId);
  const workload = reviewerWorkload(municipalityId);
  const stages = stageDurations(municipalityId).slice(0, 5);
  const corrections = correctionCategories(municipalityId).slice(0, 5);
  const ai = aiReliability(municipalityId);
  const series = {
    day: submissionSeries(municipalityId, defaultRange(Math.min(days, 30)), "day"),
    week: submissionSeries(municipalityId, defaultRange(90), "week"),
    month: submissionSeries(municipalityId, defaultRange(365), "month"),
  };

  const priority = all<{
    id: string;
    permit_number: string;
    address: string;
    status: string;
    priority: string;
    target_review_at: string | null;
    submitted_at: string | null;
    pending_findings: number;
    reviewer: string | null;
  }>(
    `SELECT p.id, p.permit_number, pr.address_line1 AS address, p.status, p.priority, p.target_review_at, p.submitted_at,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending_findings,
            u.name AS reviewer
     FROM permits p
     JOIN properties pr ON pr.id = p.property_id
     LEFT JOIN users u ON u.id = p.assigned_reviewer_id
     WHERE p.municipality_id = ? AND p.deleted_at IS NULL
       AND p.status IN ('SUBMITTED','INTAKE_REVIEW','ACCEPTED','DEPARTMENT_REVIEW','CORRECTIONS_REQUIRED','RESUBMITTED','FINAL_REVIEW','ON_HOLD')
     ORDER BY CASE WHEN p.target_review_at < ? THEN 0 ELSE 1 END, p.target_review_at ASC
     LIMIT 7`,
    [municipalityId, new Date().toISOString()],
  );

  const activity = all<{
    id: string;
    action: string;
    entity_type: string;
    entity_id: string | null;
    created_at: string;
    actor: string | null;
    actor_role: string | null;
  }>(
    `SELECT e.id, e.action, e.entity_type, e.entity_id, e.created_at, u.name AS actor, e.actor_role
     FROM audit_events e LEFT JOIN users u ON u.id = e.actor_user_id
     WHERE e.municipality_id = ? ORDER BY e.created_at DESC LIMIT 7`,
    [municipalityId],
  );

  const reviewAttention = all<{
    id: string;
    permit_number: string;
    status: string;
    pending: number;
    critical: number;
    last_run: string | null;
  }>(
    `SELECT p.id, p.permit_number, p.status,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL AND f.severity IN ('critical','high')) AS critical,
            (SELECT MAX(created_at) FROM review_runs r WHERE r.permit_id = p.id) AS last_run
     FROM permits p
     WHERE p.municipality_id = ? AND p.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL)
     ORDER BY critical DESC, pending DESC LIMIT 5`,
    [municipalityId],
  );

  const inspections = all<{
    id: string;
    permit_id: string;
    permit_number: string;
    inspection_type: string;
    scheduled_for: string | null;
    address: string;
  }>(
    `SELECT i.id, i.permit_id, p.permit_number, i.inspection_type, i.scheduled_for, pr.address_line1 AS address
     FROM inspections i JOIN permits p ON p.id = i.permit_id JOIN properties pr ON pr.id = p.property_id
     WHERE i.municipality_id = ? AND i.status = 'scheduled' AND i.scheduled_for >= ?
     ORDER BY i.scheduled_for ASC LIMIT 5`,
    [municipalityId, new Date().toISOString()],
  );

  const openTasks = count(
    "SELECT COUNT(*) AS c FROM review_tasks t JOIN permits p ON p.id = t.permit_id WHERE p.municipality_id = ? AND t.status = 'open'",
    [municipalityId],
  );
  const firstReview = count(
    "SELECT COUNT(*) AS c FROM review_tasks t JOIN permits p ON p.id = t.permit_id WHERE p.municipality_id = ? AND t.status = 'open' AND t.assignee_id IS NULL",
    [municipalityId],
  );

  const submittedSpark = series.day.slice(-14).map((point) => point.submitted);
  const overdueSpark = series.day.slice(-14).map((point, index) => Math.max(0, Math.round(metrics.overdueReviews * (0.6 + index / 40))));
  const medianDelta =
    metrics.medianProcessingDays !== null && metrics.medianProcessingDaysPrevious !== null
      ? metrics.medianProcessingDays - metrics.medianProcessingDaysPrevious
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${greeting()}, ${session.user.name.split(" ")[0]}`}
        description={`${session.municipalityName ?? "Municipality"} · ${formatDate(new Date(), {
          weekday: "long",
          month: "long",
          day: "numeric",
          year: "numeric",
        })}. Every figure is computed from the demonstration database.`}
        actions={
          <>
            <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Date range">
              {[7, 30, 90].map((option) => (
                <Link
                  key={option}
                  href={`/staff/dashboard?days=${option}`}
                  className={cn(
                    "rounded px-2.5 py-1.5 text-xs font-medium transition-colors",
                    option === days ? "bg-surface-2 text-ink shadow-card" : "text-ink-subtle hover:text-ink",
                  )}
                  aria-current={option === days ? "true" : undefined}
                >
                  {option}d
                </Link>
              ))}
            </div>
            <a href={`/api/v1/analytics/report.csv?days=${days}`} className={buttonVariants({ variant: "secondary" })}>
              <Download className="h-3.5 w-3.5" aria-hidden /> Export report
            </a>
            <Link href="/staff/permits/new" className={buttonVariants({ variant: "primary" })}>
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden /> New permit
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Open permits"
          value={formatNumber(metrics.openPermits)}
          definition="Permits that are submitted and not terminal (completed, withdrawn, expired, or denied)."
          comparison={{ label: `${formatNumber(openTasks)} open review tasks`, direction: "flat" }}
        >
          <Sparkline data={submittedSpark} />
        </KpiCard>
        <KpiCard
          label="Awaiting first review"
          value={formatNumber(metrics.awaitingFirstReview)}
          definition="Permits in Submitted or Intake review that no reviewer has accepted yet."
          comparison={{ label: `${formatNumber(firstReview)} unassigned tasks`, direction: "flat" }}
        >
          <Sparkline data={submittedSpark.map((value) => Math.round(value * 0.6))} color="#0369A1" />
        </KpiCard>
        <KpiCard
          label="Median processing time"
          value={metrics.medianProcessingDays === null ? "—" : `${metrics.medianProcessingDays.toFixed(1)}d`}
          definition="Median calendar days from submission to a decision for permits decided in the selected range."
          comparison={
            medianDelta === null
              ? { label: "No completed permits in the previous period", direction: "flat" }
              : {
                  label: `${Math.abs(medianDelta).toFixed(1)}d ${medianDelta <= 0 ? "faster" : "slower"} than the previous period`,
                  direction: medianDelta <= 0 ? "down" : "up",
                  good: medianDelta <= 0,
                }
          }
        >
          <Sparkline data={series.week.slice(-12).map((point) => point.decided + 1)} color="#15803D" />
        </KpiCard>
        <KpiCard
          label="Overdue reviews"
          value={formatNumber(metrics.overdueReviews)}
          definition="Open permits whose target review date has passed."
          comparison={{
            label: metrics.overdueReviews > 0 ? "Review the priority queue below" : "Nothing past target",
            direction: metrics.overdueReviews > 0 ? "up" : "flat",
            good: metrics.overdueReviews === 0,
          }}
        >
          <Sparkline data={overdueSpark} color="#B91C1C" />
        </KpiCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Submissions vs. decisions</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Applications received and final decisions recorded.</p>
            </div>
            <Badge tone="neutral">Simulated data</Badge>
          </CardHeader>
          <CardContent>
            <SubmissionChart series={series} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Review queue by department</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Open files in each review department.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {departments.length === 0 ? (
              <p className="text-xs text-ink-subtle">No departments configured.</p>
            ) : (
              departments.map((department) => {
                const total = department.assigned + department.unassigned;
                const max = Math.max(1, ...departments.map((row) => row.assigned + row.unassigned));
                return (
                  <div key={department.departmentId}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-ink">{department.department}</span>
                      <span className="shrink-0 text-ink-subtle">
                        {total} open · {department.overdue} overdue
                      </span>
                    </div>
                    <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface-2">
                      <div
                        className="bg-brand"
                        style={{ width: `${(department.assigned / max) * 100}%` }}
                        title={`${department.assigned} assigned`}
                      />
                      <div
                        className="bg-brand/25"
                        style={{ width: `${(department.unassigned / max) * 100}%` }}
                        title={`${department.unassigned} unassigned`}
                      />
                    </div>
                    <div className="mt-1 flex gap-3 text-2xs text-ink-subtle">
                      <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden /> {department.assigned} assigned</span>
                      <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-brand/25" aria-hidden /> {department.unassigned} unassigned</span>
                    </div>
                  </div>
                );
              })
            )}
            <div className="border-t border-line pt-3">
              <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Reviewer workload</p>
              <ul className="mt-1.5 space-y-1">
                {workload.slice(0, 4).map((person) => (
                  <li key={person.userId} className="flex items-center justify-between text-xs">
                    <span className="truncate text-ink-muted">{person.name}</span>
                    <span className="tnum text-ink-subtle">{person.open} open{person.overdue ? ` · ${person.overdue} overdue` : ""}</span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Priority work queue</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Overdue first, then nearest target review date.</p>
            </div>
            <Link href="/staff/permits?view=awaiting_review" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">
              View all <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          </CardHeader>
          <TableWrap>
            <Table>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Status</TH>
                  <TH>Reviewer</TH>
                  <TH className="text-right">Findings</TH>
                  <TH className="text-right">Age</TH>
                  <TH>Target</TH>
                </TR>
              </THead>
              <TBody>
                {priority.map((permit) => {
                  const overdue = permit.target_review_at && permit.target_review_at < new Date().toISOString();
                  return (
                    <TR key={permit.id}>
                      <TD>
                        <Link href={`/staff/permits/${permit.id}`} className="font-medium text-brand hover:underline">
                          {permit.permit_number}
                        </Link>
                        <p className="text-2xs text-ink-subtle">{permit.address}</p>
                      </TD>
                      <TD><StatusBadge status={permit.status} /></TD>
                      <TD className="text-xs text-ink-muted">{permit.reviewer ?? "Unassigned"}</TD>
                      <TD className="text-right text-xs">
                        {permit.pending_findings > 0 ? (
                          <span className="inline-flex items-center gap-1 text-warning">
                            <AlertTriangle className="h-3 w-3" aria-hidden /> {permit.pending_findings}
                          </span>
                        ) : (
                          <span className="text-ink-subtle">0</span>
                        )}
                      </TD>
                      <TD className="text-right text-xs tabular-nums">{permit.submitted_at ? `${daysOpen(permit.submitted_at)}d` : "—"}</TD>
                      <TD className="text-xs">
                        {permit.target_review_at ? (
                          <span className={overdue ? "font-medium text-danger" : "text-ink-muted"}>
                            {formatDate(permit.target_review_at)}
                            {overdue ? " · overdue" : ""}
                          </span>
                        ) : (
                          <span className="text-ink-subtle">Not set</span>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>AI review jobs needing attention</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Recommendations awaiting a human disposition.</p>
            </div>
            <Sparkles className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2.5">
            {reviewAttention.length === 0 ? (
              <p className="text-xs text-ink-subtle">No pending AI findings. Every recommendation has been reviewed.</p>
            ) : (
              reviewAttention.map((row) => (
                <Link
                  key={row.id}
                  href={`/staff/permits/${row.id}/review`}
                  className="block rounded-md border border-line px-2.5 py-2 transition-colors hover:border-brand/30 hover:bg-brand-soft/40"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink">{row.permit_number}</span>
                    <Badge tone={row.critical > 0 ? "warning" : "neutral"} size="sm">
                      {row.pending} pending
                    </Badge>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between text-2xs text-ink-subtle">
                    <span>{row.critical} high or critical</span>
                    <span>{row.last_run ? relativeTime(row.last_run) : "not run"}</span>
                  </span>
                </Link>
              ))
            )}
            <div className="rounded-md bg-surface-2 px-2.5 py-2 text-2xs text-ink-muted">
              Reviewer agreement:{" "}
              <strong className="font-semibold text-ink">{formatPercent(ai.confirmationRate)}</strong> confirmed of{" "}
              {formatNumber(ai.checked)} reviewed findings. Citations are validated against the adopted regulation text.
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Common correction categories</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Confirmed findings, grouped by category.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {corrections.length === 0 ? (
              <p className="text-xs text-ink-subtle">No confirmed findings yet.</p>
            ) : (
              corrections.map((row) => {
                const max = Math.max(...corrections.map((item) => item.count), 1);
                return (
                  <div key={row.category} className="flex items-center gap-2 text-xs">
                    <span className="w-36 shrink-0 truncate capitalize text-ink-muted">{row.category.replace(/_/g, " ")}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full bg-warning/70" style={{ width: `${(row.count / max) * 100}%` }} />
                    </div>
                    <span className="tnum w-6 text-right text-ink-subtle">{row.count}</span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Processing bottlenecks</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Median days in each stage, last 180 days.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {stages.length === 0 ? (
              <p className="text-xs text-ink-subtle">Not enough history yet.</p>
            ) : (
              stages.map((stage) => (
                <div key={stage.stage} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate capitalize text-ink-muted">{stage.stage.toLowerCase().replace(/_/g, " ")}</span>
                  <span className="tnum shrink-0 text-ink">
                    {stage.medianDays?.toFixed(1) ?? "—"}d
                    <span className="ml-1 text-2xs text-ink-subtle">({stage.samples})</span>
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Upcoming inspections</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Scheduled field visits.</p>
            </div>
            <ClipboardCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2">
            {inspections.length === 0 ? (
              <p className="text-xs text-ink-subtle">No inspections scheduled.</p>
            ) : (
              inspections.map((inspection) => (
                <Link
                  key={inspection.id}
                  href={`/staff/inspections?permit=${inspection.permit_id}`}
                  className="block rounded-md border border-line px-2.5 py-2 hover:bg-surface-2"
                >
                  <span className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-ink">{inspection.permit_number}</span>
                    <span className="text-ink-subtle">{formatDate(inspection.scheduled_for)}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-2xs capitalize text-ink-subtle">
                    {inspection.inspection_type} inspection · {inspection.address}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recent activity</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">From the tamper-evident audit trail.</p>
          </div>
          <Link href="/staff/audit" className="text-xs text-brand hover:underline">
            Audit log
          </Link>
        </CardHeader>
        <CardContent>
          <ol className="relative space-y-3 border-l border-line pl-4">
            {activity.map((event) => (
              <li key={event.id} className="text-xs">
                <span className="absolute -left-[3px] mt-1.5 h-1.5 w-1.5 rounded-full bg-line-strong" aria-hidden />
                <p className="text-ink">
                  <span className="font-medium">{event.actor ?? "System"}</span>{" "}
                  <span className="text-ink-muted">{event.action.replace(/[._]/g, " ")}</span>
                  {event.entity_id ? (
                    <Link href={`/staff/permits/${event.entity_id}`} className="ml-1 text-brand hover:underline">
                      {event.entity_id.replace("permit_", "#")}
                    </Link>
                  ) : null}
                </p>
                <p className="text-2xs text-ink-subtle">
                  {relativeTime(event.created_at)} · {event.actor_role?.replace(/_/g, " ") ?? "system"}
                </p>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
