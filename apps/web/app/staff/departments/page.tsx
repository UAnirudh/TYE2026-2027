import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Users } from "lucide-react";
import { all, count } from "@civiclayer/database";
import { ROLE_LABELS, formatNumber, type Role } from "@civiclayer/contracts";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  TableWrap,
} from "@civiclayer/ui";
import { requirePermission } from "@/lib/auth";
import { DemoNotice, TableEmptyRow } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Departments" };
export const dynamic = "force-dynamic";

export default async function DepartmentsPage() {
  const session = await requirePermission("settings.manage");
  const municipalityId = session.municipalityId ?? "";
  const now = new Date().toISOString();

  const departments = all<{
    id: string;
    name: string;
    code: string;
    description: string | null;
    review_sla_days: number;
    staff_count: number;
    open_permits: number;
    overdue_permits: number;
    open_tasks: number;
  }>(
    `SELECT d.id, d.name, d.code, d.description, d.review_sla_days,
       (SELECT COUNT(*) FROM memberships m WHERE m.department_id = d.id AND m.status = 'active') AS staff_count,
       (SELECT COUNT(*) FROM permits p WHERE p.assigned_department_id = d.id
          AND p.deleted_at IS NULL
          AND p.status NOT IN ('COMPLETED','WITHDRAWN','EXPIRED','DENIED','DRAFT')) AS open_permits,
       (SELECT COUNT(*) FROM permits p WHERE p.assigned_department_id = d.id
          AND p.deleted_at IS NULL AND p.target_review_at IS NOT NULL AND p.target_review_at < ?
          AND p.status NOT IN ('COMPLETED','WITHDRAWN','EXPIRED','DENIED')) AS overdue_permits,
       (SELECT COUNT(*) FROM review_tasks t JOIN permits p ON p.id = t.permit_id
          WHERE t.department_id = d.id AND t.status = 'open' AND p.municipality_id = d.municipality_id) AS open_tasks
     FROM departments d
     WHERE d.municipality_id = ?
     ORDER BY d.code ASC`,
    [now, municipalityId],
  );

  const staffByRole = all<{ role: string; c: number }>(
    `SELECT role, COUNT(*) AS c FROM memberships
     WHERE municipality_id = ? AND status = 'active' GROUP BY role ORDER BY c DESC`,
    [municipalityId],
  );

  const unassigned = count(
    `SELECT COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL
       AND status NOT IN ('DRAFT','COMPLETED','WITHDRAWN','EXPIRED','DENIED')`,
    [municipalityId],
  );

  const staffTotal = staffByRole.reduce((sum, row) => sum + row.c, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Departments"
        description="Review groups, service-level targets, and current queue ownership for the demonstration municipality."
        actions={
          <>
            <Badge tone="neutral">{departments.length} departments</Badge>
            <Badge tone="neutral">{formatNumber(staffTotal)} active members</Badge>
          </>
        }
      />

      <DemoNotice />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Department directory</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Targets are configured review durations in calendar days, not a statutory deadline.
            </p>
          </div>
          <Building2 className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">
              Departments with review targets, staff counts, open permits, overdue permits, and open tasks
            </caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Department</th>
                <th scope="col" className="h-9 px-3 font-medium">Review target</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Staff</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Open permits</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Overdue</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Open tasks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {departments.length === 0 ? (
                <TableEmptyRow colSpan={6} message="No departments are configured for this municipality." />
              ) : (
                departments.map((department) => (
                  <tr key={department.id} className="align-top hover:bg-surface-2/50">
                    <td className="px-3 py-3">
                      <p className="font-medium text-ink">
                        {department.name} <span className="font-mono text-2xs text-ink-subtle">{department.code}</span>
                      </p>
                      <p className="mt-0.5 max-w-md text-2xs leading-relaxed text-ink-muted">
                        {department.description ?? "No description recorded."}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-ink-muted">
                      {department.review_sla_days} days
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{department.staff_count}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      <Link href={`/staff/permits?department=${department.id}`} className="text-brand hover:underline">
                        {department.open_permits}
                      </Link>
                    </td>
                    <td className={`px-3 py-3 text-right tabular-nums ${department.overdue_permits > 0 ? "font-medium text-danger" : "text-ink-subtle"}`}>
                      {department.overdue_permits}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink-muted">{department.open_tasks}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableWrap>
        <div className="border-t border-line px-4 py-3 text-2xs text-ink-subtle">
          {formatNumber(unassigned)} open permit{unassigned === 1 ? "" : "s"} across all departments are currently in a
          non-terminal stage. Assignment is performed from the permit workspace and recorded in the audit trail.
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Role coverage</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Active memberships by role.</p>
            </div>
            <Users className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2">
            {staffByRole.length === 0 ? (
              <p className="text-xs text-ink-subtle">No active memberships.</p>
            ) : (
              staffByRole.map((row) => (
                <div key={row.role} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-ink-muted">{ROLE_LABELS[row.role as Role] ?? row.role}</span>
                  <span className="tabular-nums font-medium text-ink">{row.c}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Configuration scope</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">What this screen can and cannot change.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-2 text-xs leading-relaxed text-ink-muted">
            <p>
              Departments are stored per municipality and referenced by permits, review tasks, and correction items.
              This demonstration build exposes the directory as read-only.
            </p>
            <p>
              Creating, renaming, or retiring a department requires an audited configuration API. That API is not
              implemented here; the navigation labels future modules as unavailable rather than pretending they work.
            </p>
            <p>
              Role permissions are defined centrally in <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px]">packages/contracts/src/roles.ts</code>{" "}
              and enforced in server handlers, never in the browser.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
