import type { Metadata } from "next";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { all } from "@civiclayer/database";
import {
  Avatar,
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
} from "@civiclayer/ui";
import { formatDate, relativeTime } from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { MetricCard } from "@/components/ops/metric";
import { EmptyTableRow } from "@/components/ops/empty-table";

export const metadata: Metadata = { title: "Applicants" };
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
  "APPROVED",
  "ISSUED",
  "INSPECTION_PENDING",
  "INSPECTIONS_IN_PROGRESS",
  "ON_HOLD",
  "APPEALED",
];

interface ApplicantRow {
  id: string;
  name: string;
  email: string;
  created_at: string;
  last_login_at: string | null;
  phone: string | null;
  company: string | null;
  total_permits: number;
  open_permits: number;
  draft_permits: number;
  last_activity: string | null;
}

export default async function ApplicantsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const q = (params.q ?? "").trim().slice(0, 80);

  const conditions = ["m.municipality_id = ?", "m.role = 'applicant'", "m.status = 'active'"];
  const queryParams: (string | number)[] = [municipalityId];
  if (q) {
    conditions.push("(u.name LIKE ? OR u.email LIKE ?)");
    queryParams.push(`%${q}%`, `%${q}%`);
  }

  const applicants = all<ApplicantRow>(
    `SELECT u.id, u.name, u.email, u.created_at, u.last_login_at, ap.phone, ap.company,
            COUNT(p.id) AS total_permits,
            SUM(CASE WHEN p.status IN (${OPEN_STATUSES.map(() => "?").join(",")}) THEN 1 ELSE 0 END) AS open_permits,
            SUM(CASE WHEN p.status = 'DRAFT' THEN 1 ELSE 0 END) AS draft_permits,
            MAX(p.updated_at) AS last_activity
     FROM users u
     JOIN memberships m ON m.user_id = u.id
     LEFT JOIN applicant_profiles ap ON ap.user_id = u.id
     LEFT JOIN permits p ON p.applicant_user_id = u.id AND p.municipality_id = m.municipality_id AND p.deleted_at IS NULL
     WHERE ${conditions.join(" AND ")}
     GROUP BY u.id
     ORDER BY COALESCE(MAX(p.updated_at), u.created_at) DESC
     LIMIT 200`,
    [...OPEN_STATUSES, ...queryParams],
  );

  const summary = all<{ applicants: number; with_open: number; new_30d: number; no_permits: number }>(
    `SELECT COUNT(*) AS applicants,
            SUM(CASE WHEN EXISTS (
              SELECT 1 FROM permits p WHERE p.applicant_user_id = u.id AND p.municipality_id = m.municipality_id
                AND p.deleted_at IS NULL AND p.status IN (${OPEN_STATUSES.map(() => "?").join(",")})
            ) THEN 1 ELSE 0 END) AS with_open,
            SUM(CASE WHEN u.created_at >= ? THEN 1 ELSE 0 END) AS new_30d,
            SUM(CASE WHEN NOT EXISTS (
              SELECT 1 FROM permits p WHERE p.applicant_user_id = u.id AND p.municipality_id = m.municipality_id AND p.deleted_at IS NULL
            ) THEN 1 ELSE 0 END) AS no_permits
     FROM users u JOIN memberships m ON m.user_id = u.id AND m.municipality_id = ? AND m.role = 'applicant' AND m.status = 'active'`,
    [...OPEN_STATUSES, new Date(Date.now() - 30 * 86_400_000).toISOString(), municipalityId],
  )[0] ?? { applicants: 0, with_open: 0, new_30d: 0, no_permits: 0 };

  const permitSamples = all<{ permit_number: string; id: string; applicant_user_id: string }>(
    `SELECT p.permit_number, p.id, p.applicant_user_id
     FROM permits p JOIN users u ON u.id = p.applicant_user_id
     JOIN memberships m ON m.user_id = u.id AND m.municipality_id = p.municipality_id AND m.role = 'applicant'
     WHERE p.municipality_id = ? AND p.deleted_at IS NULL AND p.status NOT IN ('DRAFT')
     ORDER BY p.updated_at DESC LIMIT 60`,
    [municipalityId],
  );
  const samplesByApplicant = new Map<string, { id: string; permit_number: string }[]>();
  for (const permit of permitSamples) {
    const list = samplesByApplicant.get(permit.applicant_user_id) ?? [];
    if (list.length < 3) list.push({ id: permit.id, permit_number: permit.permit_number });
    samplesByApplicant.set(permit.applicant_user_id, list);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Applicants"
        description={`People and businesses with an applicant membership in ${session.municipalityName ?? "this municipality"}. Contact details come from their profile; no sensitive identity data is stored in this demonstration.`}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Applicants" value={Number(summary.applicants)} detail="Active applicant memberships in this municipality." />
        <MetricCard label="With open permits" value={Number(summary.with_open)} detail="At least one application still in progress." tone="brand" />
        <MetricCard label="New in 30 days" value={Number(summary.new_30d)} detail="Accounts created in the last 30 days." />
        <MetricCard label="No permit yet" value={Number(summary.no_permits)} detail="Registered but has not started an application." />
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Directory</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Sorted by latest permit activity. All permit records are fictional demonstration data.
            </p>
          </div>
          <form method="get" className="flex items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="q" className="block text-2xs font-medium text-ink-subtle">
                Search
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
                <Input id="q" name="q" defaultValue={q} placeholder="Name or email" className="h-8 w-48 pl-8 text-xs" />
              </div>
            </div>
            <Button type="submit" variant="secondary" size="sm">
              Apply
            </Button>
            {q ? (
              <Link href="/staff/applicants" className="pb-1.5 text-2xs text-ink-subtle hover:text-ink">
                Reset
              </Link>
            ) : null}
          </form>
        </CardHeader>

        {applicants.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden />}
            title={q ? "No applicants match that search" : "No applicant accounts yet"}
            description={q ? "Try a different name or email address." : "Applicants appear here when they create an account."}
            action={
              q ? (
                <Link href="/staff/applicants" className="text-xs text-brand hover:underline">
                  Clear search
                </Link>
              ) : undefined
            }
          />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">Applicant directory with permit counts and recent activity.</caption>
              <THead>
                <TR>
                  <TH>Applicant</TH>
                  <TH>Contact</TH>
                  <TH>Company</TH>
                  <TH className="text-right">Permits</TH>
                  <TH className="text-right">Open</TH>
                  <TH className="text-right">Drafts</TH>
                  <TH>Last activity</TH>
                  <TH>Recent permits</TH>
                </TR>
              </THead>
              <TBody>
                {applicants.map((applicant) => {
                  const samples = samplesByApplicant.get(applicant.id) ?? [];
                  return (
                    <TR key={applicant.id}>
                      <TD>
                        <div className="flex items-center gap-2">
                          <Avatar name={applicant.name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{applicant.name}</p>
                            <p className="truncate text-2xs text-ink-subtle">Joined {formatDate(applicant.created_at)}</p>
                          </div>
                        </div>
                      </TD>
                      <TD className="text-xs text-ink-muted">
                        <p>{applicant.email}</p>
                        <p className="text-2xs text-ink-subtle">{applicant.phone ?? "No phone on file"}</p>
                      </TD>
                      <TD className="text-xs text-ink-muted">{applicant.company ?? "—"}</TD>
                      <TD className="text-right text-xs tabular-nums">{Number(applicant.total_permits)}</TD>
                      <TD className="text-right text-xs tabular-nums">
                        {Number(applicant.open_permits) > 0 ? (
                          <span className="font-medium text-brand">{Number(applicant.open_permits)}</span>
                        ) : (
                          <span className="text-ink-subtle">0</span>
                        )}
                      </TD>
                      <TD className="text-right text-xs tabular-nums text-ink-muted">{Number(applicant.draft_permits)}</TD>
                      <TD className="text-xs text-ink-subtle">
                        {applicant.last_activity ? relativeTime(applicant.last_activity) : "No activity"}
                      </TD>
                      <TD className="text-xs">
                        {samples.length === 0 ? (
                          <span className="text-ink-subtle">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {samples.map((permit) => (
                              <Link
                                key={permit.id}
                                href={`/staff/permits/${permit.id}`}
                                className="rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-brand hover:border-brand/40"
                              >
                                {permit.permit_number.replace("BLD-", "")}
                              </Link>
                            ))}
                          </div>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <p className="text-2xs leading-relaxed text-ink-subtle">
        Showing up to 200 applicants, most recent permit activity first. Applicants can only see their own applications.
        Staff access is limited by role, and every permit lookup is scoped to this municipality at the query level.
      </p>
    </div>
  );
}
