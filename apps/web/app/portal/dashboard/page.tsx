import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, ArrowRight, CalendarClock, FilePlus2, FileText, MessageSquare } from "lucide-react";
import { all, count } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader, StatusBadge, buttonVariants } from "@civiclayer/ui";
import { formatDate, relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";

export const metadata: Metadata = { title: "Your applications" };
export const dynamic = "force-dynamic";

export default async function PortalDashboard() {
  const session = await requireApplicant();
  const permits = all<{
    id: string;
    permit_number: string;
    status: string;
    address: string;
    type_name: string;
    updated_at: string;
    submitted_at: string | null;
    pending_findings: number;
    open_corrections: number;
  }>(
    `SELECT p.id, p.permit_number, p.status, pr.address_line1 AS address, t.name AS type_name, p.updated_at, p.submitted_at,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending_findings,
            (SELECT COUNT(*) FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id WHERE cn.permit_id = p.id AND ci.status = 'open' AND cn.status = 'sent') AS open_corrections
     FROM permits p JOIN properties pr ON pr.id = p.property_id LEFT JOIN permit_types t ON t.id = p.permit_type_id
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC`,
    [session.municipalityId ?? "", session.user.id],
  );

  const corrections = permits.filter((permit) => permit.open_corrections > 0);
  const drafts = permits.filter((permit) => permit.status === "DRAFT");
  const inspections = all<{
    id: string;
    permit_number: string;
    inspection_type: string;
    scheduled_for: string | null;
    status: string;
    permit_id: string;
  }>(
    `SELECT i.id, p.permit_number, i.inspection_type, i.scheduled_for, i.status, p.id AS permit_id
     FROM inspections i JOIN permits p ON p.id = i.permit_id
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND i.status IN ('requested','scheduled') ORDER BY i.scheduled_for ASC LIMIT 3`,
    [session.municipalityId ?? "", session.user.id],
  );
  const unread = count(
    `SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND municipality_id = ? AND read_at IS NULL`,
    [session.user.id, session.municipalityId ?? ""],
  );
  const messages = count(
    `SELECT COUNT(*) AS c FROM messages m JOIN permits p ON p.id = m.permit_id
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND m.visibility = 'applicant'`,
    [session.municipalityId ?? "", session.user.id],
  );

  const actionCount = corrections.length + drafts.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Welcome, ${session.user.name.split(" ")[0]}`}
        description="Track your applications, respond to requests, and start a new project. Plain-language updates appear here whenever something needs you."
        actions={
          <Link href="/portal/apply" className={buttonVariants({ variant: "primary", size: "lg" })}>
            <FilePlus2 className="h-4 w-4" aria-hidden /> Start an application
          </Link>
        }
      />

      {actionCount > 0 ? (
        <div className="rounded-card border border-warning/25 bg-warning-soft px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-medium text-warning">
            <AlertCircle className="h-4 w-4" aria-hidden />
            {actionCount} item{actionCount === 1 ? "" : "s"} need your attention
          </p>
          <ul className="mt-1.5 space-y-1 text-xs text-warning">
            {corrections.map((permit) => (
              <li key={permit.id}>
                <Link href={`/portal/applications/${permit.id}/corrections`} className="underline underline-offset-2">
                  {permit.permit_number}: {permit.open_corrections} correction item{permit.open_corrections === 1 ? "" : "s"} to address
                </Link>
              </li>
            ))}
            {drafts.map((permit) => (
              <li key={permit.id}>
                <Link href={`/portal/applications/${permit.id}`} className="underline underline-offset-2">
                  {permit.permit_number}: finish and submit your draft application
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs text-ink-muted">Active applications</p>
              <p className="metric mt-1 text-2xl font-semibold">{permits.length}</p>
            </div>
            <FileText className="h-5 w-5 text-ink-subtle" aria-hidden />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs text-ink-muted">Unread updates</p>
              <p className="metric mt-1 text-2xl font-semibold">{unread}</p>
            </div>
            <MessageSquare className="h-5 w-5 text-ink-subtle" aria-hidden />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs text-ink-muted">Upcoming inspections</p>
              <p className="metric mt-1 text-2xl font-semibold">{inspections.length}</p>
            </div>
            <CalendarClock className="h-5 w-5 text-ink-subtle" aria-hidden />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Your applications</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Everything you have submitted to {session.municipalityName}.</p>
          </div>
          <Link href="/portal/applications" className="inline-flex items-center gap-1 text-xs text-brand hover:underline">
            View all <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
        </CardHeader>
        <CardContent className="space-y-2">
          {permits.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-6 w-6" />}
              title="No applications yet"
              description="Start a residential, alteration, or accessory dwelling application. You can save a draft and come back."
              action={<Link href="/portal/apply" className={buttonVariants({ variant: "primary", size: "sm" })}>Start an application</Link>}
            />
          ) : (
            permits.slice(0, 5).map((permit) => (
              <Link
                key={permit.id}
                href={`/portal/applications/${permit.id}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2.5 transition-colors hover:border-brand/30 hover:bg-brand-soft/30"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium text-ink">
                    {permit.permit_number}
                    <StatusBadge status={permit.status} />
                  </p>
                  <p className="mt-0.5 truncate text-xs text-ink-muted">{permit.address} · {permit.type_name}</p>
                </div>
                <div className="flex items-center gap-2 text-2xs text-ink-subtle">
                  {permit.open_corrections > 0 ? <Badge tone="warning">{permit.open_corrections} to fix</Badge> : null}
                  <span>Updated {relativeTime(permit.updated_at)}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </div>
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Upcoming inspections</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {inspections.length === 0 ? (
              <p className="text-xs text-ink-subtle">No inspections are scheduled.</p>
            ) : (
              inspections.map((inspection) => (
                <div key={inspection.id} className="rounded-md border border-line px-3 py-2 text-xs">
                  <p className="font-medium capitalize text-ink">{inspection.inspection_type} inspection</p>
                  <p className="text-ink-muted">{inspection.permit_number} · {formatDate(inspection.scheduled_for)} · {inspection.status}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Messages</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-ink-muted">
              You have {messages} message{messages === 1 ? "" : "s"} about your applications. Messages are visible here and in
              each application.
            </p>
            <Link href="/portal/messages" className="mt-2 inline-flex items-center gap-1 text-xs text-brand hover:underline">
              Open messages <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          </CardContent>
        </Card>
      </div>

      <p className="text-2xs leading-relaxed text-ink-subtle">
        {session.municipalityName ?? "This municipality"} is a fictional demonstration tenant and this portal contains
        synthetic data. Do not upload real personal information or real government documents.
      </p>
    </div>
  );
}
