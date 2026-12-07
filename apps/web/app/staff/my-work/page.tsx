import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckSquare, ClipboardCheck, Clock, Inbox } from "lucide-react";
import { all } from "@civiclayer/database";
import {
  Badge,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
  StatusBadge,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@civiclayer/ui";
import { daysOpen, formatDate, relativeTime } from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";

export const metadata: Metadata = { title: "My work" };
export const dynamic = "force-dynamic";

const OPEN_STATUSES = [
  "SUBMITTED",
  "INTAKE_REVIEW",
  "INCOMPLETE",
  "ACCEPTED",
  "DEPARTMENT_REVIEW",
  "CORRECTIONS_REQUIRED",
  "RESUBMITTED",
  "FINAL_REVIEW",
  "ON_HOLD",
  "APPEALED",
];

interface TaskRow {
  id: string;
  permit_id: string;
  permit_number: string;
  status: string;
  priority: string;
  address: string;
  due_at: string | null;
  title: string;
  pending_findings: number;
  submitted_at: string | null;
}

export default async function MyWorkPage() {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const now = new Date().toISOString();

  const tasks = all<TaskRow>(
    `SELECT t.id, t.permit_id, p.permit_number, p.status, p.priority, pr.address_line1 AS address, t.due_at, t.title,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending_findings,
            p.submitted_at
     FROM review_tasks t
     JOIN permits p ON p.id = t.permit_id
     JOIN properties pr ON pr.id = p.property_id
     WHERE t.assignee_id = ? AND t.status = 'open' AND p.municipality_id = ? AND p.deleted_at IS NULL
     ORDER BY CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END, t.due_at ASC
     LIMIT 100`,
    [session.user.id, municipalityId],
  );

  const assignedPermits = all<{
    id: string;
    permit_number: string;
    status: string;
    address: string;
    target_review_at: string | null;
    submitted_at: string | null;
    pending_findings: number;
  }>(
    `SELECT p.id, p.permit_number, p.status, pr.address_line1 AS address, p.target_review_at, p.submitted_at,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending_findings
     FROM permits p JOIN properties pr ON pr.id = p.property_id
     WHERE p.assigned_reviewer_id = ? AND p.municipality_id = ? AND p.deleted_at IS NULL
       AND p.status IN (${OPEN_STATUSES.map(() => "?").join(",")})
     ORDER BY CASE WHEN p.target_review_at IS NULL THEN 1 ELSE 0 END, p.target_review_at ASC
     LIMIT 20`,
    [session.user.id, municipalityId, ...OPEN_STATUSES],
  );

  const departmentUnassigned = session.departmentId
    ? all<TaskRow>(
        `SELECT t.id, t.permit_id, p.permit_number, p.status, p.priority, pr.address_line1 AS address, t.due_at, t.title,
                (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending_findings,
                p.submitted_at
         FROM review_tasks t
         JOIN permits p ON p.id = t.permit_id
         JOIN properties pr ON pr.id = p.property_id
         WHERE t.assignee_id IS NULL AND t.status = 'open' AND p.assigned_department_id = ? AND p.municipality_id = ?
           AND p.deleted_at IS NULL
         ORDER BY CASE WHEN t.due_at IS NULL THEN 1 ELSE 0 END, t.due_at ASC
         LIMIT 10`,
        [session.departmentId, municipalityId],
      )
    : [];

  const myInspections = all<{
    id: string;
    permit_id: string;
    permit_number: string;
    inspection_type: string;
    status: string;
    scheduled_for: string | null;
    address: string;
  }>(
    `SELECT i.id, i.permit_id, p.permit_number, i.inspection_type, i.status, i.scheduled_for, pr.address_line1 AS address
     FROM inspections i JOIN permits p ON p.id = i.permit_id JOIN properties pr ON pr.id = p.property_id
     WHERE i.inspector_id = ? AND i.municipality_id = ? AND i.status IN ('requested','scheduled') AND p.deleted_at IS NULL
     ORDER BY CASE WHEN i.scheduled_for IS NULL THEN 1 ELSE 0 END, i.scheduled_for ASC
     LIMIT 20`,
    [session.user.id, municipalityId],
  );

  const overdueTasks = tasks.filter((task) => task.due_at && task.due_at < now);
  const dueSoon = tasks.filter(
    (task) => task.due_at && task.due_at >= now && new Date(task.due_at).getTime() <= Date.now() + 7 * 86_400_000,
  );
  const later = tasks.filter(
    (task) => !task.due_at || new Date(task.due_at).getTime() > Date.now() + 7 * 86_400_000,
  );
  const pendingOnMine = assignedPermits.reduce((sum, permit) => sum + permit.pending_findings, 0);

  const sections: { label: string; tone: "danger" | "warning" | "neutral"; rows: TaskRow[] }[] = [
    { label: "Overdue", tone: "danger", rows: overdueTasks },
    { label: "Due in the next 7 days", tone: "warning", rows: dueSoon },
    { label: "Later", tone: "neutral", rows: later },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="My work"
        description={`Review tasks assigned to ${session.user.name}${session.departmentId ? " and unassigned work in your department" : ""}. All records are fictional demonstration data.`}
        actions={
          <Link href="/staff/permits?view=my_assigned" className="text-xs text-brand hover:underline">
            Open in permit list →
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Open tasks" value={tasks.length} detail="Assigned to you and not yet completed." />
        <MetricCard
          label="Overdue"
          value={overdueTasks.length}
          detail="Past the target date on the task."
          tone={overdueTasks.length > 0 ? "danger" : "neutral"}
        />
        <MetricCard
          label="Pending findings"
          value={pendingOnMine}
          detail="AI recommendations on your applications that need a human disposition."
          tone={pendingOnMine > 0 ? "warning" : "neutral"}
        />
        <MetricCard
          label="Unassigned in department"
          value={departmentUnassigned.length}
          detail="Open tasks with no reviewer in your department."
          tone={departmentUnassigned.length > 0 ? "brand" : "neutral"}
        />
      </div>

      {tasks.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CheckSquare className="h-6 w-6" aria-hidden />}
            title="No open tasks assigned to you"
            description="When a permit is assigned to you, its review task appears here. You can also pick up unassigned work from the permit queue."
            action={
              <Link href="/staff/permits?view=unassigned" className="text-xs text-brand hover:underline">
                Browse unassigned permits
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {sections
            .filter((section) => section.rows.length > 0)
            .map((section) => (
              <Card key={section.label}>
                <CardHeader>
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {section.label}
                      <Badge tone={section.tone === "danger" ? "danger" : section.tone === "warning" ? "warning" : "neutral"}>
                        {section.rows.length}
                      </Badge>
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {section.tone === "danger"
                        ? "Past the target review date. Act first."
                        : section.tone === "warning"
                          ? "Target date is within a week."
                          : "No immediate deadline."}
                    </p>
                  </div>
                </CardHeader>
                <TableWrap>
                  <Table>
                    <caption className="sr-only">
                      {section.label} review tasks assigned to you, with permit, status, due date, and age.
                    </caption>
                    <THead>
                      <TR>
                        <TH>Permit</TH>
                        <TH>Task</TH>
                        <TH>Status</TH>
                        <TH className="text-right">Findings</TH>
                        <TH>Due</TH>
                        <TH className="text-right">Age</TH>
                        <TH />
                      </TR>
                    </THead>
                    <TBody>
                      {section.rows.map((task) => (
                        <TR key={task.id}>
                          <TD>
                            <Link href={`/staff/permits/${task.permit_id}`} className="font-medium text-brand hover:underline">
                              {task.permit_number}
                            </Link>
                            <p className="text-2xs text-ink-subtle">{task.address}</p>
                          </TD>
                          <TD className="text-xs text-ink-muted">{task.title}</TD>
                          <TD>
                            <StatusBadge status={task.status} />
                          </TD>
                          <TD className="text-right text-xs">
                            {task.pending_findings > 0 ? (
                              <span className="inline-flex items-center gap-1 text-warning">
                                <AlertTriangle className="h-3 w-3" aria-hidden /> {task.pending_findings}
                              </span>
                            ) : (
                              <span className="text-ink-subtle">0</span>
                            )}
                          </TD>
                          <TD className="text-xs">
                            {task.due_at ? (
                              <span className={task.due_at < now ? "font-medium text-danger" : "text-ink-muted"}>
                                {formatDate(task.due_at)}
                              </span>
                            ) : (
                              <span className="text-ink-subtle">No date</span>
                            )}
                          </TD>
                          <TD className="text-right text-xs tabular-nums text-ink-muted">
                            {task.submitted_at ? `${daysOpen(task.submitted_at)}d` : "—"}
                          </TD>
                          <TD className="text-right">
                            <Link
                              href={`/staff/permits/${task.permit_id}/review`}
                              className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-brand hover:underline"
                            >
                              Review <ArrowRight className="h-3 w-3" aria-hidden />
                            </Link>
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </TableWrap>
              </Card>
            ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Applications assigned to you</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Open files where you are the reviewer of record.</p>
            </div>
            <Badge tone="neutral">{assignedPermits.length}</Badge>
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Open applications assigned to you, with status, target date, and pending findings.</caption>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Status</TH>
                  <TH>Target</TH>
                  <TH className="text-right">Findings</TH>
                </TR>
              </THead>
              <TBody>
                {assignedPermits.length === 0 ? (
                  <EmptyTableRow colSpan={4}>Nothing is assigned to you right now.</EmptyTableRow>
                ) : (
                  assignedPermits.map((permit) => (
                    <TR key={permit.id}>
                      <TD>
                        <Link href={`/staff/permits/${permit.id}`} className="font-medium text-brand hover:underline">
                          {permit.permit_number}
                        </Link>
                        <p className="text-2xs text-ink-subtle">{permit.address}</p>
                      </TD>
                      <TD><StatusBadge status={permit.status} /></TD>
                      <TD className="text-xs">
                        <span
                          className={
                            permit.target_review_at && permit.target_review_at < now ? "font-medium text-danger" : "text-ink-muted"
                          }
                        >
                          {permit.target_review_at ? formatDate(permit.target_review_at) : "Not set"}
                        </span>
                      </TD>
                      <TD className="text-right text-xs tabular-nums">
                        {permit.pending_findings > 0 ? (
                          <span className="text-warning">{permit.pending_findings}</span>
                        ) : (
                          <span className="text-ink-subtle">0</span>
                        )}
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
              <CardTitle>Unassigned work in your department</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">
                Tasks with no assignee. Picking one up assigns the reviewer on the permit record.
              </p>
            </div>
            <Inbox className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Unassigned open tasks in your department.</caption>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Status</TH>
                  <TH>Due</TH>
                  <TH className="text-right">Age</TH>
                </TR>
              </THead>
              <TBody>
                {departmentUnassigned.length === 0 ? (
                  <EmptyTableRow colSpan={4}>
                    {session.departmentId
                      ? "No unassigned tasks in your department."
                      : "Your account is not attached to a department."}
                  </EmptyTableRow>
                ) : (
                  departmentUnassigned.map((task) => (
                    <TR key={task.id}>
                      <TD>
                        <Link href={`/staff/permits/${task.permit_id}`} className="font-medium text-brand hover:underline">
                          {task.permit_number}
                        </Link>
                        <p className="text-2xs text-ink-subtle">{task.address}</p>
                      </TD>
                      <TD><StatusBadge status={task.status} /></TD>
                      <TD className="text-xs text-ink-muted">{task.due_at ? formatDate(task.due_at) : "No date"}</TD>
                      <TD className="text-right text-xs tabular-nums text-ink-muted">
                        {task.submitted_at ? `${daysOpen(task.submitted_at)}d` : "—"}
                      </TD>
                    </TR>
                  ))
                )}
              </TBody>
            </Table>
          </TableWrap>
        </Card>
      </div>

      {myInspections.length > 0 ? (
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                Inspections assigned to you
                <Badge tone="info">{myInspections.length}</Badge>
              </CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">
                Open field visits where you are the inspector of record. Record a result from the inspection record.
              </p>
            </div>
            <ClipboardCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <TableWrap>
            <Table>
              <caption className="sr-only">Open inspections assigned to you.</caption>
              <THead>
                <TR>
                  <TH>Permit</TH>
                  <TH>Inspection</TH>
                  <TH>Status</TH>
                  <TH>Scheduled</TH>
                  <TH />
                </TR>
              </THead>
              <TBody>
                {myInspections.map((inspection) => (
                  <TR key={inspection.id}>
                    <TD>
                      <Link href={`/staff/permits/${inspection.permit_id}`} className="font-medium text-brand hover:underline">
                        {inspection.permit_number}
                      </Link>
                      <p className="text-2xs text-ink-subtle">{inspection.address}</p>
                    </TD>
                    <TD className="text-xs capitalize text-ink-muted">{inspection.inspection_type}</TD>
                    <TD>
                      <Badge tone={inspection.status === "scheduled" ? "info" : "warning"} className="capitalize" dot>
                        {inspection.status}
                      </Badge>
                    </TD>
                    <TD className="text-xs text-ink-muted">
                      {inspection.scheduled_for ? formatDate(inspection.scheduled_for) : "Not scheduled"}
                    </TD>
                    <TD className="text-right">
                      <Link
                        href={`/staff/inspections/${inspection.id}`}
                        className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-brand hover:underline"
                      >
                        Open <ArrowRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </Card>
      ) : null}

      <p className="flex items-center gap-1.5 text-2xs text-ink-subtle">
        <Clock className="h-3 w-3" aria-hidden /> Task dates come from stored records. Nothing on this page is generated
        randomly.
      </p>
    </div>
  );
}
