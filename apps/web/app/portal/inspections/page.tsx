import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, CheckCircle2, XCircle } from "lucide-react";
import { all } from "@civiclayer/database";
import { Badge, Card, CardContent, EmptyState, PageHeader, buttonVariants } from "@civiclayer/ui";
import { formatDate, relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";

export const metadata: Metadata = { title: "Inspections" };
export const dynamic = "force-dynamic";

export default async function PortalInspectionsIndex() {
  const session = await requireApplicant();
  const inspections = all<{
    id: string;
    permit_id: string;
    permit_number: string;
    address: string;
    inspection_type: string;
    status: string;
    scheduled_for: string | null;
    completed_at: string | null;
    result: string | null;
    result_notes: string | null;
  }>(
    `SELECT i.id, i.permit_id, p.permit_number, pr.address_line1 AS address, i.inspection_type, i.status, i.scheduled_for, i.completed_at,
            ir.result, ir.notes AS result_notes
     FROM inspections i JOIN permits p ON p.id = i.permit_id JOIN properties pr ON pr.id = p.property_id
     LEFT JOIN inspection_results ir ON ir.id = (SELECT id FROM inspection_results WHERE inspection_id = i.id ORDER BY recorded_at DESC LIMIT 1)
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND p.deleted_at IS NULL
     ORDER BY COALESCE(i.scheduled_for, i.created_at) DESC`,
    [session.municipalityId ?? "", session.user.id],
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Inspections" description="Scheduled visits and results for your applications." />
      <Card>
        <CardContent className="space-y-2">
          {inspections.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-6 w-6" />}
              title="No inspections yet"
              description="Once a permit is issued you can request inspections from the application page."
              action={<Link href="/portal/applications" className={buttonVariants({ variant: "secondary", size: "sm" })}>View applications</Link>}
            />
          ) : (
            inspections.map((inspection) => (
              <Link
                key={inspection.id}
                href={`/portal/applications/${inspection.permit_id}/inspections`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2.5 hover:bg-surface-2"
              >
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-medium capitalize text-ink">
                    {inspection.result === "passed" || inspection.status === "passed" ? (
                      <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
                    ) : inspection.result === "failed" || inspection.status === "failed" ? (
                      <XCircle className="h-4 w-4 text-danger" aria-hidden />
                    ) : (
                      <CalendarClock className="h-4 w-4 text-ink-subtle" aria-hidden />
                    )}
                    {inspection.inspection_type} inspection · {inspection.permit_number}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">{inspection.address}</p>
                  <p className="text-2xs text-ink-subtle">
                    {inspection.scheduled_for ? `Scheduled ${formatDate(inspection.scheduled_for)}` : "Awaiting scheduling"}
                    {inspection.completed_at ? ` · completed ${relativeTime(inspection.completed_at)}` : ""}
                  </p>
                </div>
                <Badge tone={inspection.status === "passed" ? "success" : inspection.status === "failed" ? "danger" : "neutral"}>
                  {inspection.status.replace(/_/g, " ")}
                </Badge>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
