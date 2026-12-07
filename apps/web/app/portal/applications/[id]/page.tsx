import type { Metadata } from "next";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Clock, FileWarning, ShieldCheck } from "lucide-react";
import { all, one } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle, SeverityBadge, StatusBadge, buttonVariants } from "@civiclayer/ui";
import { formatDate, relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { loadPortalPermit } from "@/lib/portal";
import { ApplicationSubmit } from "@/components/portal/application-submit";
import { ApplicationResubmit } from "@/components/portal/application-resubmit";

export const metadata: Metadata = { title: "Application" };
export const dynamic = "force-dynamic";

const STATUS_GUIDANCE: Record<string, { title: string; body: string }> = {
  DRAFT: { title: "Draft", body: "Your application has not been submitted. Add every required document and submit when you are ready." },
  SUBMITTED: { title: "Submitted", body: "Staff have your application. Intake checks usually complete within two business days." },
  INTAKE_REVIEW: { title: "Intake review", body: "Staff are checking that the application and required documents are complete." },
  INCOMPLETE: { title: "Incomplete — action needed", body: "Staff need more information. Upload the missing items and contact the department through messages so intake can resume." },
  ACCEPTED: { title: "Accepted for review", body: "Intake is complete and the application is being routed to a reviewer." },
  DEPARTMENT_REVIEW: { title: "Under review", body: "A reviewer is checking your documents against the applicable code sections." },
  CORRECTIONS_REQUIRED: { title: "Corrections requested", body: "The reviewer identified items to address. Revise your documents and respond in the corrections tab." },
  RESUBMITTED: { title: "Resubmitted", body: "Your response is with the reviewer. Review usually resumes within one business day." },
  FINAL_REVIEW: { title: "Final review", body: "The review is complete and an authorized staff member is preparing the decision." },
  APPROVED: { title: "Approved", body: "An authorized staff member approved your application. The permit is issued as a separate step; wait for the issued status before starting work." },
  ISSUED: { title: "Permit issued", body: "Your permit is active. Request inspections before covering work that requires inspection." },
  INSPECTION_PENDING: { title: "Inspection pending", body: "Your permit is issued and an inspection is being scheduled. Request inspections as work progresses." },
  INSPECTIONS_IN_PROGRESS: { title: "Inspections in progress", body: "Your permit is in the inspection phase. Request the next inspection when the work is ready." },
  COMPLETED: { title: "Completed", body: "This permit is closed out. Contact the department if you need a copy of the record." },
  DENIED: { title: "Denied", body: "An authorized staff member denied this application. The decision letter explains the basis and appeal options." },
  ON_HOLD: { title: "On hold", body: "Processing is paused. Read staff updates for what is needed to resume." },
  WITHDRAWN: { title: "Withdrawn", body: "This application was withdrawn." },
  EXPIRED: { title: "Expired", body: "This application expired before it was completed. Contact the department for options." },
  APPEALED: { title: "Under appeal", body: "A decision on this application is under appeal. Staff will post updates in messages." },
};

const TIMELINE_LABELS: Record<string, string> = {
  "permit.created": "Application started",
  "permit.submitted": "Application submitted",
  "permit.status_changed": "Status updated",
  "permit.assigned": "Reviewer assigned",
  "document.uploaded": "Document uploaded",
  "document.processed": "Document processed",
  "correction.sent": "Correction notice sent",
  "correction.responded": "You responded",
  "correction.resolved": "Correction resolved",
  "inspection.scheduled": "Inspection scheduled",
  "inspection.completed": "Inspection completed",
  "permit.issued": "Permit issued",
  "permit.closed": "Permit closed",
  "permit.decision_recorded": "Decision recorded",
};

export default async function PortalApplicationOverview({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ submitted?: string }>;
}) {
  const session = await requireApplicant();
  const { id } = await params;
  const { submitted } = await searchParams;
  const permit = loadPortalPermit(session, id);
  const property = one<{ address_line1: string }>("SELECT address_line1 FROM properties WHERE id = ?", [permit.property_id]);
  const type = one<{ name: string; sla_days: number }>("SELECT name, sla_days FROM permit_types WHERE id = ?", [permit.permit_type_id]);
  const department = one<{ name: string }>(
    "SELECT name FROM departments WHERE id = ?",
    [permit.assigned_department_id ?? ""],
  );
  const openCorrections = one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id
     WHERE cn.permit_id = ? AND ci.status = 'open' AND cn.status = 'sent'`,
    [permit.id],
  );
  const sharedFindings = all<{
    id: string;
    title: string;
    explanation: string;
    severity: string;
    code_ref: string | null;
    section_no: string | null;
    evidence_page: number | null;
    disposition: string;
  }>(
    `SELECT f.id, f.title, f.explanation, f.severity, r.code_ref, s.section_no, f.evidence_page, f.reviewer_disposition AS disposition
     FROM findings f LEFT JOIN regulations r ON r.id = f.regulation_id LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
     WHERE f.permit_id = ? AND f.superseded_at IS NULL AND f.reviewer_disposition IN ('confirmed','modified')
     ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END`,
    [permit.id],
  );
  const inspections = all<{ id: string; inspection_type: string; scheduled_for: string | null; status: string }>(
    "SELECT id, inspection_type, scheduled_for, status FROM inspections WHERE permit_id = ? ORDER BY COALESCE(scheduled_for, created_at) DESC LIMIT 3",
    [permit.id],
  );
  const timeline = all<{ action: string; created_at: string; metadata_json: string | null }>(
    `SELECT action, created_at, metadata_json FROM audit_events
     WHERE entity_type = 'permit' AND entity_id = ?
       AND action IN ('permit.created','permit.submitted','permit.status_changed','permit.assigned','document.uploaded',
                      'correction.sent','correction.responded','correction.resolved','inspection.scheduled',
                      'inspection.completed','permit.issued','permit.closed','permit.decision_recorded')
     ORDER BY created_at DESC LIMIT 12`,
    [permit.id],
  );
  const isDraft = permit.status === "DRAFT";
  const isIncomplete = permit.status === "INCOMPLETE";
  const guidance = STATUS_GUIDANCE[permit.status] ?? {
    title: permit.status.replace(/_/g, " ").toLowerCase(),
    body: "Open the tabs for documents, corrections, messages, and inspections.",
  };

  return (
    <div className="space-y-4">
      {submitted ? (
        <div role="status" className="flex items-start gap-2 rounded-card border border-success/25 bg-success-soft px-3 py-2.5 text-sm text-success">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">Application submitted</p>
            <p className="text-xs">We emailed a confirmation to {session.user.email}. You can track every update on this page.</p>
          </div>
        </div>
      ) : null}

      {openCorrections && openCorrections.c > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning">
          <p className="flex items-center gap-2"><AlertCircle className="h-4 w-4" aria-hidden /> {openCorrections.c} correction item(s) need your response.</p>
          <Link href={`/portal/applications/${permit.id}/corrections`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Review corrections
          </Link>
        </div>
      ) : null}

      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-2xs font-semibold uppercase tracking-wide text-brand">What this status means</p>
            <p className="mt-0.5 text-sm font-semibold text-ink">{guidance.title}</p>
            <p className="mt-0.5 max-w-xl text-xs text-ink-muted">{guidance.body}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 text-2xs text-ink-subtle">
            <StatusBadge status={permit.status} />
            {permit.target_review_at ? <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" aria-hidden /> Target {formatDate(permit.target_review_at)}</span> : null}
          </div>
        </CardContent>
      </Card>

      {isDraft ? <ApplicationSubmit permitId={permit.id} applicantName={session.user.name} /> : null}
      {isIncomplete ? (
        <div className="rounded-card border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning">
          <p className="font-medium">Intake needs more information</p>
          <p className="mt-0.5 text-xs">
            Upload the missing documents, then resubmit so intake can resume. Nothing is approved or waived by resubmitting.
          </p>
          <ApplicationResubmit permitId={permit.id} />
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Application details</CardTitle>
            <Link href={`/portal/applications/${permit.id}/documents`} className="text-xs text-brand hover:underline">View documents</Link>
          </CardHeader>
          <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
            <div><p className="text-2xs text-ink-subtle">Application type</p><p className="mt-0.5 font-medium text-ink">{type?.name}</p></div>
            <div><p className="text-2xs text-ink-subtle">Property</p><p className="mt-0.5 font-medium text-ink">{property?.address_line1}</p></div>
            <div><p className="text-2xs text-ink-subtle">Review department</p><p className="mt-0.5 font-medium text-ink">{department?.name ?? "Intake — not yet assigned"}</p></div>
            <div><p className="text-2xs text-ink-subtle">Review target</p><p className="mt-0.5 font-medium text-ink">{type ? `${type.sla_days} business days after a complete submission` : "—"}</p></div>
            <div className="sm:col-span-2"><p className="text-2xs text-ink-subtle">Your description</p><p className="mt-0.5 whitespace-pre-wrap text-ink">{permit.description}</p></div>
            <div className="sm:col-span-2">
              <p className="text-2xs text-ink-subtle">Next inspections</p>
              {inspections.length === 0 ? (
                <p className="mt-0.5 text-ink-muted">None scheduled. You can request one from the inspections tab when work is ready.</p>
              ) : (
                <ul className="mt-0.5 space-y-1 text-ink">
                  {inspections.map((inspection) => (
                    <li key={inspection.id} className="capitalize">
                      {inspection.inspection_type} · {inspection.status.replace(/_/g, " ")} · {inspection.scheduled_for ? formatDate(inspection.scheduled_for) : "date pending"}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent activity</CardTitle></CardHeader>
          <CardContent>
            <ol className="space-y-2.5">
              {timeline.length === 0 ? <li className="text-xs text-ink-subtle">No activity yet.</li> : null}
              {timeline.map((event, index) => (
                <li key={`${event.action}-${event.created_at}-${index}`} className="relative border-l border-line pb-1 pl-3">
                  <span className="absolute -left-[3px] top-1 h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />
                  <p className="text-xs text-ink">{TIMELINE_LABELS[event.action] ?? event.action}</p>
                  <p className="text-2xs text-ink-subtle">{relativeTime(event.created_at)}</p>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Review findings shared with you</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Only findings a staff reviewer confirmed are shown. AI suggestions that staff dismissed are not disclosed as
              findings.
            </p>
          </div>
          <Badge tone="neutral"><ShieldCheck className="h-3 w-3" aria-hidden /> Human-reviewed</Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          {sharedFindings.length === 0 ? (
            <p className="flex items-center gap-1.5 text-xs text-ink-muted">
              <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden /> No staff-confirmed findings are currently shared.
            </p>
          ) : (
            sharedFindings.map((finding) => (
              <div key={finding.id} className="rounded border border-line p-2.5">
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink">
                  <SeverityBadge severity={finding.severity} /> {finding.title}
                </p>
                <p className="mt-1 text-xs text-ink-muted">{finding.explanation}</p>
                <p className="mt-1 text-2xs text-ink-subtle">
                  {finding.code_ref ? `${finding.code_ref} ${finding.section_no ?? ""}` : "No citation"} ·{" "}
                  <Link href={`/portal/applications/${permit.id}/documents`} className="text-brand hover:underline">
                    evidence{finding.evidence_page ? ` on page ${finding.evidence_page}` : ""}
                  </Link>
                </p>
              </div>
            ))
          )}
          <p className="flex items-start gap-1.5 pt-1 text-2xs text-ink-subtle">
            <FileWarning className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
            Absence of a finding is not a statement that the project complies with every requirement. Review the decision
            letter and inspection results for the complete record.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
