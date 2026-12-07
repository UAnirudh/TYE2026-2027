import type { Metadata } from "next";
import { CalendarClock, CheckCircle2, XCircle } from "lucide-react";
import { all, one } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@civiclayer/ui";
import { INSPECTION_REQUESTABLE_STATUSES, formatDate, relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { loadPortalPermit } from "@/lib/portal";
import { InspectionRequest } from "@/components/portal/inspection-request";

export const metadata: Metadata = { title: "Inspections" };
export const dynamic = "force-dynamic";

export default async function PortalInspectionsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireApplicant();
  const { id } = await params;
  const permit = loadPortalPermit(session, id);
  const inspections = all<{
    id: string;
    inspection_type: string;
    status: string;
    scheduled_for: string | null;
    completed_at: string | null;
    notes: string | null;
    result: string | null;
  }>(
    `SELECT i.id, i.inspection_type, i.status, i.scheduled_for, i.completed_at, i.notes,
            (SELECT ir.result FROM inspection_results ir WHERE ir.inspection_id = i.id ORDER BY ir.recorded_at DESC LIMIT 1) AS result
     FROM inspections i WHERE i.permit_id = ? ORDER BY COALESCE(i.scheduled_for, i.created_at) DESC`,
    [permit.id],
  );
  const inspectorNames = all<{ inspection_id: string; name: string }>(
    `SELECT i.id AS inspection_id, u.name FROM inspections i JOIN users u ON u.id = i.inspector_id
     WHERE i.permit_id = ? AND i.inspector_id IS NOT NULL`,
    [permit.id],
  );
  const results = all<{ inspection_id: string; result: string; notes: string; recorded_at: string }>(
    `SELECT ir.inspection_id, ir.result, ir.notes, ir.recorded_at FROM inspection_results ir
     WHERE ir.inspection_id IN (SELECT id FROM inspections WHERE permit_id = ?) ORDER BY ir.recorded_at DESC`,
    [permit.id],
  );
  const canRequest = INSPECTION_REQUESTABLE_STATUSES.includes(permit.status as (typeof INSPECTION_REQUESTABLE_STATUSES)[number]);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <CardTitle>Inspections</CardTitle>
          <p className="text-2xs text-ink-subtle">Results are recorded by the inspector after the visit.</p>
        </CardHeader>
        <CardContent className="space-y-2">
          {inspections.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">No inspections requested yet.</p>
          ) : (
            inspections.map((inspection) => {
              const result = results.find((candidate) => candidate.inspection_id === inspection.id);
              const inspector = inspectorNames.find((candidate) => candidate.inspection_id === inspection.id);
              return (
                <div key={inspection.id} className="rounded-md border border-line p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-sm font-medium capitalize text-ink">
                      {inspection.result === "passed" || inspection.status === "passed" ? (
                        <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
                      ) : inspection.result === "failed" || inspection.status === "failed" ? (
                        <XCircle className="h-4 w-4 text-danger" aria-hidden />
                      ) : (
                        <CalendarClock className="h-4 w-4 text-ink-subtle" aria-hidden />
                      )}
                      {inspection.inspection_type} inspection
                    </p>
                    <Badge tone={inspection.status === "passed" ? "success" : inspection.status === "failed" ? "danger" : "neutral"} size="sm">
                      {inspection.status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    {inspection.scheduled_for ? `Scheduled ${formatDate(inspection.scheduled_for)}` : "Awaiting scheduling"}
                    {inspector ? ` · Inspector ${inspector.name}` : ""}
                    {inspection.completed_at ? ` · Completed ${relativeTime(inspection.completed_at)}` : ""}
                  </p>
                  {result ? (
                    <div className="mt-2 rounded border border-line bg-surface-2/50 p-2 text-xs">
                      <p className="font-medium capitalize text-ink">Result: {result.result}</p>
                      <p className="mt-0.5 whitespace-pre-wrap text-ink-muted">{result.notes}</p>
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
      <div className="space-y-3">
        {canRequest ? (
          <InspectionRequest permitId={permit.id} />
        ) : (
          <div className="rounded-card border border-line bg-surface-2/50 p-3 text-xs text-ink-muted">
            Inspections can be requested once your permit is issued. The current status is {permit.status.replace(/_/g, " ").toLowerCase()}.
          </div>
        )}
        <div className="rounded-card border border-line bg-surface-2/50 p-3 text-2xs leading-relaxed text-ink-muted">
          <p className="font-semibold text-ink">Before your inspection</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>Provide safe access to the work area.</li>
            <li>Have approved plans on site.</li>
            <li>Do not cover work that requires inspection.</li>
            <li>An inspector may record photos and field notes.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
