import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Download, TrendingUp } from "lucide-react";
import {
  aiReliability,
  analyticsSummary,
  correctionCategories,
  defaultRange,
  submissionSeries,
  volumeForecast,
} from "@civiclayer/database";
import {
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
import { formatCurrency, formatNumber, formatPercent } from "@civiclayer/contracts";
import { requirePermission } from "@/lib/auth";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";
import { AiOutcomeChart, ForecastChart, StageDurationChart, type ForecastPoint } from "@/components/ops/analytics-charts";
import { SubmissionChart } from "@/components/dashboard/submission-chart";

export const metadata: Metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const session = await requirePermission("analytics.read");
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const days = [7, 30, 90].includes(Number(params.days)) ? Number(params.days) : 30;
  const range = defaultRange(days);
  const summary = analyticsSummary(municipalityId, range);
  const ai = aiReliability(municipalityId);
  const categories = correctionCategories(municipalityId).slice(0, 8);
  const forecast = volumeForecast(municipalityId);

  const series = {
    day: submissionSeries(municipalityId, defaultRange(days), "day"),
    week: submissionSeries(municipalityId, defaultRange(90), "week"),
    month: submissionSeries(municipalityId, defaultRange(365), "month"),
  };

  const forecastPoints: ForecastPoint[] = [
    ...forecast.historical.slice(-8).map((row) => ({ month: row.month, submitted: row.submitted })),
    ...forecast.forecast.map((row) => ({
      month: row.month,
      expected: row.expected,
      low: row.low,
      high: row.high,
    })),
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Analytics"
        description={`Operational metrics computed from stored records for the ${days}-day period ending today. Everything on this page is from the fictional ${session.municipalityName ?? "municipal"} demonstration database.`}
        actions={
          <>
            <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Date range">
              {[7, 30, 90].map((option) => (
                <Link
                  key={option}
                  href={`/staff/analytics?days=${option}`}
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
              <Download className="h-3.5 w-3.5" aria-hidden /> Export CSV
            </a>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Open permits"
          value={formatNumber(summary.kpis.openPermits)}
          detail="Not terminal: submitted through inspections in progress."
        />
        <MetricCard
          label="Median processing time"
          value={summary.kpis.medianProcessingDays === null ? "—" : `${summary.kpis.medianProcessingDays.toFixed(1)}d`}
          detail="Submission to decision for permits decided in the period."
        />
        <MetricCard
          label="Overdue reviews"
          value={formatNumber(summary.kpis.overdueReviews)}
          detail="Past the stored target review date."
          tone={summary.kpis.overdueReviews > 0 ? "warning" : "neutral"}
        />
        <MetricCard
          label="Submitted in period"
          value={formatNumber(summary.kpis.submittedInRange)}
          detail={`${formatNumber(summary.kpis.completedInRange)} decision${summary.kpis.completedInRange === 1 ? "" : "s"} recorded in the same period.`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Submissions and decisions</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Daily, weekly, or monthly buckets from stored timestamps.</p>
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
              <CardTitle>Volume forecast</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Baseline statistical projection, not an approval date.</p>
            </div>
            <TrendingUp className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent>
            <ForecastChart data={forecastPoints} method={forecast.method} />
            <p className="mt-2 rounded-md border border-warning/20 bg-warning-soft px-2.5 py-2 text-2xs leading-relaxed text-warning">
              The interval reflects historical variance only. It does not account for staffing changes, policy shifts, or
              seasonal effects, and it must never be presented to an applicant as a guaranteed decision date.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Time spent in each review stage</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Median days between entering and leaving a status, last 180 days.</p>
            </div>
            <BarChart3 className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent>
            <StageDurationChart stages={summary.stages} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Finding outcomes</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Human dispositions of AI recommendations.</p>
            </div>
          </CardHeader>
          <CardContent>
            <AiOutcomeChart confirmed={ai.confirmed} modified={ai.modified} dismissed={ai.dismissed} pending={ai.pending} />
            <dl className="mt-3 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Reviewer agreement</dt>
                <dd className="font-medium tabular-nums">
                  {formatPercent(ai.confirmationRate)} <span className="text-2xs font-normal text-ink-subtle">n={ai.checked}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Dismissal rate</dt>
                <dd className="font-medium tabular-nums">
                  {formatPercent(ai.dismissalRate)} <span className="text-2xs font-normal text-ink-subtle">n={ai.checked}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Review runs completed</dt>
                <dd className="font-medium tabular-nums">{formatNumber(ai.totalRuns)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Average run duration</dt>
                <dd className="font-medium tabular-nums">
                  {ai.averageDurationMs === null ? "—" : `${(ai.averageDurationMs / 1000).toFixed(1)}s`}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-ink-muted">Average model cost</dt>
                <dd className="font-medium tabular-nums">{formatCurrency(ai.averageCostCents)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-2xs leading-relaxed text-ink-subtle">
              Agreement is measured against reviewer decisions on this data, not a held-out benchmark. Do not cite it as
              production accuracy.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Department queues</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Open files in review statuses, by assigned department.</p>
            </div>
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Open permits by department with assigned, unassigned, and overdue counts.</caption>
              <THead>
                <TR>
                  <TH>Department</TH>
                  <TH className="text-right">Assigned</TH>
                  <TH className="text-right">Unassigned</TH>
                  <TH className="text-right">Overdue</TH>
                </TR>
              </THead>
              <TBody>
                {summary.departments.length === 0 ? (
                  <EmptyTableRow colSpan={4}>No departments configured.</EmptyTableRow>
                ) : (
                  summary.departments.map((department) => (
                    <TR key={department.departmentId}>
                      <TD className="text-xs font-medium text-ink">{department.department}</TD>
                      <TD className="text-right text-xs tabular-nums">{department.assigned}</TD>
                      <TD className="text-right text-xs tabular-nums">{department.unassigned}</TD>
                      <TD className="text-right text-xs tabular-nums">
                        {department.overdue > 0 ? <span className="font-medium text-danger">{department.overdue}</span> : "0"}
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
              <CardTitle>Reviewer workload</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Open permits where the person is reviewer of record.</p>
            </div>
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Reviewer workload with open and overdue permit counts.</caption>
              <THead>
                <TR>
                  <TH>Reviewer</TH>
                  <TH className="text-right">Open</TH>
                  <TH className="text-right">Overdue</TH>
                </TR>
              </THead>
              <TBody>
                {summary.workload.length === 0 ? (
                  <EmptyTableRow colSpan={3}>No permits are assigned to a reviewer.</EmptyTableRow>
                ) : (
                  summary.workload.map((person) => (
                    <TR key={person.userId}>
                      <TD className="text-xs font-medium text-ink">{person.name}</TD>
                      <TD className="text-right text-xs tabular-nums">{person.open}</TD>
                      <TD className="text-right text-xs tabular-nums">
                        {person.overdue > 0 ? <span className="font-medium text-danger">{person.overdue}</span> : "0"}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </TableWrap>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Correction categories</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Confirmed and modified findings, grouped by category.</p>
            </div>
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Confirmed findings by category.</caption>
              <THead>
                <TR>
                  <TH>Category</TH>
                  <TH className="text-right">Confirmed findings</TH>
                </TR>
              </THead>
              <TBody>
                {categories.length === 0 ? (
                  <EmptyTableRow colSpan={2}>No confirmed findings yet.</EmptyTableRow>
                ) : (
                  categories.map((category) => (
                    <TR key={category.category}>
                      <TD className="text-xs capitalize text-ink-muted">{category.category.replace(/_/g, " ")}</TD>
                      <TD className="text-right text-xs tabular-nums">{category.count}</TD>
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
              <CardTitle>How to read these numbers</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Limitations that travel with the metrics.</p>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-4 text-2xs leading-relaxed text-ink-muted">
              <li>All data is synthetic. Figures demonstrate the calculation, not municipal performance.</li>
              <li>Median processing time covers permits decided in the selected period, not every open file.</li>
              <li>Forecasting uses a three-month moving average and is not a guarantee of timing.</li>
              <li>Agreement rates use reviewer dispositions, which are a human judgement, not ground truth.</li>
              <li>No metric is used to prioritise applicants by protected characteristics or neighbourhood proxies.</li>
            </ul>
            <p className="mt-3 border-t border-line pt-3 text-2xs text-ink-subtle">
              Held-out evaluation results live in{" "}
              <Link href="/staff/evaluations" className="text-brand hover:underline">
                the evaluation center
              </Link>
              . They are not marketing claims.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
