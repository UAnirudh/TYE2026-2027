import { all, count, one, type SqlParam } from "./db";

/** Operational metrics. Every number here is computed from stored records. */

export interface Range {
  from: string;
  to: string;
}

export function defaultRange(days = 30): Range {
  const to = new Date();
  const from = new Date(to.getTime() - days * 86_400_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export interface KpiSet {
  openPermits: number;
  awaitingFirstReview: number;
  medianProcessingDays: number | null;
  overdueReviews: number;
  submittedInRange: number;
  completedInRange: number;
  medianProcessingDaysPrevious: number | null;
  openPermitsPrevious: number | null;
  awaitingFirstReviewPrevious: number | null;
  overdueReviewsPrevious: number | null;
}

const OPEN_STATUSES = [
  "SUBMITTED",
  "INTAKE_REVIEW",
  "INCOMPLETE",
  "ACCEPTED",
  "DEPARTMENT_REVIEW",
  "CORRECTIONS_REQUIRED",
  "RESUBMITTED",
  "FINAL_REVIEW",
  "APPROVED",
  "ISSUED",
  "INSPECTION_PENDING",
  "INSPECTIONS_IN_PROGRESS",
  "ON_HOLD",
  "APPEALED",
];

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

export function kpis(municipalityId: string, range: Range): KpiSet {
  const openPlaceholders = OPEN_STATUSES.map(() => "?").join(",");
  const openPermits = count(
    `SELECT COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL AND status IN (${openPlaceholders})`,
    [municipalityId, ...OPEN_STATUSES],
  );
  const awaitingFirstReview = count(
    `SELECT COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL AND status IN ('SUBMITTED','INTAKE_REVIEW')`,
    [municipalityId],
  );
  const overdueReviews = count(
    `SELECT COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL
       AND status IN (${openPlaceholders}) AND target_review_at IS NOT NULL AND target_review_at < ?`,
    [municipalityId, ...OPEN_STATUSES, new Date().toISOString()],
  );

  const completed = all<{ submitted_at: string | null; decided_at: string | null }>(
    `SELECT submitted_at, decided_at FROM permits
     WHERE municipality_id = ? AND deleted_at IS NULL AND status IN ('APPROVED','ISSUED','COMPLETED')
       AND submitted_at IS NOT NULL AND decided_at IS NOT NULL
       AND decided_at >= ? AND decided_at <= ?`,
    [municipalityId, range.from, range.to],
  );
  const durations = completed
    .map((row) =>
      row.submitted_at && row.decided_at
        ? (new Date(row.decided_at).getTime() - new Date(row.submitted_at).getTime()) / 86_400_000
        : null,
    )
    .filter((value): value is number => value !== null && value >= 0);
  const previousSpan = new Date(range.to).getTime() - new Date(range.from).getTime();
  const previousFrom = new Date(new Date(range.from).getTime() - previousSpan).toISOString();
  const previousCompleted = all<{ submitted_at: string; decided_at: string }>(
    `SELECT submitted_at, decided_at FROM permits
     WHERE municipality_id = ? AND deleted_at IS NULL AND status IN ('APPROVED','ISSUED','COMPLETED')
       AND submitted_at IS NOT NULL AND decided_at IS NOT NULL
       AND decided_at >= ? AND decided_at < ?`,
    [municipalityId, previousFrom, range.from],
  );
  const previousDurations = previousCompleted.map(
    (row) => (new Date(row.decided_at).getTime() - new Date(row.submitted_at).getTime()) / 86_400_000,
  );

  const submittedInRange = count(
    `SELECT COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL AND submitted_at >= ? AND submitted_at <= ?`,
    [municipalityId, range.from, range.to],
  );

  return {
    openPermits,
    awaitingFirstReview,
    medianProcessingDays: median(durations),
    overdueReviews,
    submittedInRange,
    completedInRange: completed.length,
    medianProcessingDaysPrevious: median(previousDurations.filter((value) => value >= 0)),
    openPermitsPrevious: null,
    awaitingFirstReviewPrevious: null,
    overdueReviewsPrevious: null,
  };
}

export interface TimeSeriesPoint {
  bucket: string;
  submitted: number;
  decided: number;
}

export function submissionSeries(municipalityId: string, range: Range, granularity: "day" | "week" | "month"): TimeSeriesPoint[] {
  const format = granularity === "month" ? "%Y-%m" : granularity === "week" ? "%Y-W%W" : "%Y-%m-%d";
  const rows = all<{ bucket: string; kind: string; c: number }>(
    `SELECT strftime(?, submitted_at) AS bucket, 'submitted' AS kind, COUNT(*) AS c
       FROM permits WHERE municipality_id = ? AND deleted_at IS NULL AND submitted_at BETWEEN ? AND ?
       GROUP BY bucket
     UNION ALL
     SELECT strftime(?, decided_at) AS bucket, 'decided' AS kind, COUNT(*) AS c
       FROM permits WHERE municipality_id = ? AND deleted_at IS NULL AND decided_at BETWEEN ? AND ?
       GROUP BY bucket`,
    [format, municipalityId, range.from, range.to, format, municipalityId, range.from, range.to],
  );
  const buckets = new Map<string, TimeSeriesPoint>();
  for (const row of rows) {
    const point = buckets.get(row.bucket) ?? { bucket: row.bucket, submitted: 0, decided: 0 };
    if (row.kind === "submitted") point.submitted += row.c;
    else point.decided += row.c;
    buckets.set(row.bucket, point);
  }
  return [...buckets.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));
}

export interface DepartmentQueue {
  departmentId: string;
  department: string;
  assigned: number;
  unassigned: number;
  overdue: number;
}

export function departmentQueues(municipalityId: string): DepartmentQueue[] {
  const rows = all<{
    department_id: string;
    department: string;
    assigned: number;
    unassigned: number;
    overdue: number;
  }>(
    `SELECT d.id AS department_id, d.name AS department,
       SUM(CASE WHEN p.assigned_reviewer_id IS NOT NULL THEN 1 ELSE 0 END) AS assigned,
       SUM(CASE WHEN p.assigned_reviewer_id IS NULL THEN 1 ELSE 0 END) AS unassigned,
       SUM(CASE WHEN p.target_review_at IS NOT NULL AND p.target_review_at < ? THEN 1 ELSE 0 END) AS overdue
     FROM departments d
     LEFT JOIN permits p ON p.assigned_department_id = d.id AND p.status IN ('SUBMITTED','INTAKE_REVIEW','ACCEPTED','DEPARTMENT_REVIEW','FINAL_REVIEW','ON_HOLD')
     WHERE d.municipality_id = ?
     GROUP BY d.id
     ORDER BY d.name`,
    [new Date().toISOString(), municipalityId],
  );
  return rows.map((row) => ({
    departmentId: row.department_id,
    department: row.department,
    assigned: Number(row.assigned ?? 0),
    unassigned: Number(row.unassigned ?? 0),
    overdue: Number(row.overdue ?? 0),
  }));
}

export interface StageDuration {
  stage: string;
  medianDays: number | null;
  samples: number;
}

/** Median time between entering a status and leaving it, from status history. */
export function stageDurations(municipalityId: string, limitDays = 180): StageDuration[] {
  const since = new Date(Date.now() - limitDays * 86_400_000).toISOString();
  const rows = all<{ to_status: string; entered: string; left: string | null }>(
    `SELECT h.to_status, h.created_at AS entered,
       (SELECT MIN(next.created_at) FROM permit_status_history next
         WHERE next.permit_id = h.permit_id AND next.created_at > h.created_at) AS left
     FROM permit_status_history h
     JOIN permits p ON p.id = h.permit_id
     WHERE p.municipality_id = ? AND h.created_at >= ?`,
    [municipalityId, since],
  );
  const byStage = new Map<string, number[]>();
  for (const row of rows) {
    if (!row.left) continue;
    const days = (new Date(row.left).getTime() - new Date(row.entered).getTime()) / 86_400_000;
    if (days < 0 || days > 400) continue;
    const list = byStage.get(row.to_status) ?? [];
    list.push(days);
    byStage.set(row.to_status, list);
  }
  return [...byStage.entries()]
    .map(([stage, values]) => ({ stage, medianDays: median(values), samples: values.length }))
    .sort((a, b) => (b.medianDays ?? 0) - (a.medianDays ?? 0));
}

export interface CorrectionCategory {
  category: string;
  count: number;
}

export function correctionCategories(municipalityId: string): CorrectionCategory[] {
  const rows = all<{ category: string; c: number }>(
    `SELECT f.category, COUNT(*) AS c FROM findings f
     JOIN permits p ON p.id = f.permit_id
     WHERE p.municipality_id = ? AND f.reviewer_disposition IN ('confirmed','modified')
     GROUP BY f.category ORDER BY c DESC`,
    [municipalityId],
  );
  return rows.map((row) => ({ category: row.category, count: row.c }));
}

export interface AiReliability {
  checked: number;
  confirmed: number;
  dismissed: number;
  modified: number;
  pending: number;
  confirmationRate: number | null;
  dismissalRate: number | null;
  totalRuns: number;
  averageCostCents: number;
  averageDurationMs: number | null;
}

export function aiReliability(municipalityId: string): AiReliability {
  const rows = all<{ disposition: string; c: number }>(
    `SELECT f.reviewer_disposition AS disposition, COUNT(*) AS c FROM findings f
     JOIN permits p ON p.id = f.permit_id WHERE p.municipality_id = ? GROUP BY disposition`,
    [municipalityId],
  );
  const map = new Map(rows.map((row) => [row.disposition, row.c]));
  const checked = (map.get("confirmed") ?? 0) + (map.get("dismissed") ?? 0) + (map.get("modified") ?? 0);
  const runs = all<{ started_at: string | null; finished_at: string | null; cost_cents: number }>(
    `SELECT started_at, finished_at, cost_cents FROM review_runs WHERE municipality_id = ? AND status = 'completed'`,
    [municipalityId],
  );
  const durations = runs
    .filter((row) => row.started_at && row.finished_at)
    .map((row) => new Date(row.finished_at!).getTime() - new Date(row.started_at!).getTime());
  return {
    checked,
    confirmed: map.get("confirmed") ?? 0,
    dismissed: map.get("dismissed") ?? 0,
    modified: map.get("modified") ?? 0,
    pending: map.get("pending") ?? 0,
    confirmationRate: checked > 0 ? (map.get("confirmed") ?? 0) / checked : null,
    dismissalRate: checked > 0 ? (map.get("dismissed") ?? 0) / checked : null,
    totalRuns: runs.length,
    averageCostCents: runs.length > 0 ? runs.reduce((sum, row) => sum + row.cost_cents, 0) / runs.length : 0,
    averageDurationMs:
      durations.length > 0 ? durations.reduce((sum, value) => sum + value, 0) / durations.length : null,
  };
}

/** Monthly forecast using a 3-month moving average; explicitly labelled as a baseline. */
export function volumeForecast(municipalityId: string): {
  historical: { month: string; submitted: number }[];
  forecast: { month: string; expected: number; low: number; high: number }[];
  method: string;
} {
  const rows = all<{ month: string; c: number }>(
    `SELECT strftime('%Y-%m', submitted_at) AS month, COUNT(*) AS c FROM permits
     WHERE municipality_id = ? AND submitted_at IS NOT NULL
     GROUP BY month ORDER BY month`,
    [municipalityId],
  );
  const historical = rows.map((row) => ({ month: row.month, submitted: row.c }));
  const recent = historical.slice(-6);
  const window = recent.slice(-3).map((row) => row.submitted);
  const average = window.length ? window.reduce((sum, v) => sum + v, 0) / window.length : 0;
  const variance =
    window.length > 1
      ? window.reduce((sum, value) => sum + (value - average) ** 2, 0) / (window.length - 1)
      : 0;
  const deviation = Math.sqrt(variance);
  const forecast: { month: string; expected: number; low: number; high: number }[] = [];
  const base = new Date();
  for (let i = 1; i <= 3; i += 1) {
    const date = new Date(base.getFullYear(), base.getMonth() + i, 1);
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const expected = Math.max(0, Math.round(average));
    forecast.push({
      month,
      expected,
      low: Math.max(0, Math.round(expected - 1.96 * deviation)),
      high: Math.round(expected + 1.96 * deviation),
    });
  }
  return {
    historical,
    forecast,
    method:
      "3-month moving average with a 95% interval derived from observed variance. Baseline only; not a guarantee of timing.",
  };
}

export function reviewerWorkload(municipalityId: string): { userId: string; name: string; open: number; overdue: number }[] {
  const rows = all<{ user_id: string; name: string; open: number; overdue: number }>(
    `SELECT u.id AS user_id, u.name,
       COUNT(p.id) AS open,
       SUM(CASE WHEN p.target_review_at IS NOT NULL AND p.target_review_at < ? THEN 1 ELSE 0 END) AS overdue
     FROM users u
     JOIN memberships m ON m.user_id = u.id AND m.municipality_id = ?
     LEFT JOIN permits p ON p.assigned_reviewer_id = u.id AND p.status NOT IN ('COMPLETED','WITHDRAWN','EXPIRED','DENIED')
     GROUP BY u.id HAVING open > 0 ORDER BY open DESC`,
    [new Date().toISOString(), municipalityId],
  );
  return rows.map((row) => ({
    userId: row.user_id,
    name: row.name,
    open: Number(row.open ?? 0),
    overdue: Number(row.overdue ?? 0),
  }));
}

export function analyticsSummary(municipalityId: string, range: Range) {
  return {
    kpis: kpis(municipalityId, range),
    departments: departmentQueues(municipalityId),
    stages: stageDurations(municipalityId),
    correctionCategories: correctionCategories(municipalityId),
    ai: aiReliability(municipalityId),
    workload: reviewerWorkload(municipalityId),
  };
}

/** Count helper used by the permit list (kept here to share the tenant filter). */
export function permitCountByStatus(municipalityId: string): Record<string, number> {
  const rows = all<{ status: string; c: number }>(
    "SELECT status, COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL GROUP BY status",
    [municipalityId],
  );
  return Object.fromEntries(rows.map((row) => [row.status, row.c]));
}

export function scalar(sql: string, params: SqlParam[] = []): number {
  return one<{ v: number }>(sql, params)?.v ?? 0;
}
