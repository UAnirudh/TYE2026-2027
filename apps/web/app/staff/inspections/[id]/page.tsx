import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowLeft, ClipboardCheck, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { all, one, parseJson } from "@civiclayer/database";
import {
  Avatar,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Divider,
  PageHeader,
  StatusBadge,
} from "@civiclayer/ui";
import {
  INSPECTION_RESULT_LABELS,
  type InspectionResultValue,
  formatDateTime,
  relativeTime,
  truncate,
} from "@civiclayer/contracts";
import { requireStaff, sessionCan } from "@/lib/auth";
import { InspectionResultForm } from "@/components/ops/inspection-result-form";

export const metadata: Metadata = { title: "Inspection" };
export const dynamic = "force-dynamic";

interface InspectionDetail {
  id: string;
  municipality_id: string;
  permit_id: string;
  inspection_type: string;
  status: string;
  requested_by: string | null;
  scheduled_for: string | null;
  inspector_id: string | null;
  notes: string | null;
  result: string | null;
  completed_at: string | null;
  created_at: string;
  reinspection_of: string | null;
  permit_number: string;
  permit_status: string;
  applicant_name: string;
  applicant_email: string;
  applicant_user_id: string | null;
  address: string;
  city: string;
  state: string;
  postal_code: string;
  parcel_id: string | null;
  type_name: string;
  inspector_name: string | null;
  requested_by_name: string | null;
}

export default async function InspectionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireStaff();
  const { id } = await params;
  const municipalityId = session.municipalityId ?? "";

  const inspection = one<InspectionDetail>(
    `SELECT i.id, i.municipality_id, i.permit_id, i.inspection_type, i.status, i.requested_by, i.scheduled_for,
            i.inspector_id, i.notes, i.result, i.completed_at, i.created_at, i.reinspection_of,
            p.permit_number, p.status AS permit_status, p.applicant_name, p.applicant_email, p.applicant_user_id,
            pr.address_line1 AS address, pr.city, pr.state, pr.postal_code, pr.parcel_id,
            pt.name AS type_name, u.name AS inspector_name, rb.name AS requested_by_name
     FROM inspections i
     JOIN permits p ON p.id = i.permit_id
     JOIN properties pr ON pr.id = p.property_id
     JOIN permit_types pt ON pt.id = p.permit_type_id
     LEFT JOIN users u ON u.id = i.inspector_id
     LEFT JOIN users rb ON rb.id = i.requested_by
     WHERE i.id = ?`,
    [id],
  );
  if (!inspection || inspection.municipality_id !== municipalityId) notFound();

  const results = all<{
    id: string;
    result: string;
    notes: string;
    checklist_json: string | null;
    recorded_at: string;
    recorder: string | null;
  }>(
    `SELECT r.id, r.result, r.notes, r.checklist_json, r.recorded_at, u.name AS recorder
     FROM inspection_results r LEFT JOIN users u ON u.id = r.recorded_by
     WHERE r.inspection_id = ? ORDER BY r.recorded_at DESC`,
    [inspection.id],
  );

  const previous = inspection.reinspection_of
    ? one<{ id: string; inspection_type: string; result: string | null; completed_at: string | null }>(
        "SELECT id, inspection_type, result, completed_at FROM inspections WHERE id = ?",
        [inspection.reinspection_of],
      )
    : null;

  const latest = results[0];
  const canRecord =
    sessionCan(session, "inspection.record") && ["inspector", "municipality_admin"].includes(session.role);
  const canAmend = session.role === "municipality_admin";

  return (
    <div className="space-y-5">
      <div>
        <Link href="/staff/inspections" className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
          <ArrowLeft className="h-3 w-3" aria-hidden /> All inspections
        </Link>
      </div>

      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {inspection.inspection_type.charAt(0).toUpperCase() + inspection.inspection_type.slice(1)} inspection
            <Badge tone={inspection.status === "completed" ? "success" : inspection.status === "scheduled" ? "info" : "warning"} dot>
              {inspection.status}
            </Badge>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href={`/staff/permits/${inspection.permit_id}`} className="text-brand hover:underline">
              {inspection.permit_number}
            </Link>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" aria-hidden /> {inspection.address}, {inspection.city}, {inspection.state}{" "}
              {inspection.postal_code}
            </span>
          </span>
        }
        actions={
          inspection.result ? (
            <Badge tone={inspection.result === "passed" ? "success" : inspection.result === "cancelled" ? "neutral" : "danger"} size="md">
              {INSPECTION_RESULT_LABELS[inspection.result as InspectionResultValue] ?? inspection.result}
            </Badge>
          ) : null
        }
      />

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Inspection record</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">Scheduling, assignment, and the recorded result.</p>
              </div>
              <ClipboardCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
            </CardHeader>
            <CardContent>
              <dl className="grid gap-x-6 gap-y-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-ink-subtle">Permit status</dt>
                  <dd className="mt-0.5"><StatusBadge status={inspection.permit_status} /></dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Scheduled for</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {inspection.scheduled_for ? formatDateTime(inspection.scheduled_for) : "Not scheduled"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Inspector</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-medium text-ink">
                    {inspection.inspector_name ? (
                      <>
                        <Avatar name={inspection.inspector_name} size="xs" tone="info" /> {inspection.inspector_name}
                      </>
                    ) : (
                      "Unassigned"
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Requested by</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {inspection.requested_by_name ?? "Applicant"} · {relativeTime(inspection.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Recorded</dt>
                  <dd className="mt-0.5 font-medium text-ink">
                    {inspection.completed_at ? `${formatDateTime(inspection.completed_at)} (${relativeTime(inspection.completed_at)})` : "Not yet"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-subtle">Parcel</dt>
                  <dd className="mt-0.5 font-mono text-[11px] text-ink-muted">{inspection.parcel_id ?? "—"}</dd>
                </div>
              </dl>
              {inspection.notes ? (
                <>
                  <Divider className="my-4" />
                  <div>
                    <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Request notes</p>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">{inspection.notes}</p>
                  </div>
                </>
              ) : null}
              <p className="mt-3 text-2xs text-ink-subtle">
                Times are shown in the server&apos;s local time zone. Scheduling is not yet calendar-synced.
              </p>
              {previous ? (
                <>
                  <Divider className="my-4" />
                  <p className="text-2xs text-ink-subtle">
                    Reinspection of{" "}
                    <Link href={`/staff/inspections/${previous.id}`} className="text-brand hover:underline">
                      the {previous.inspection_type} inspection
                    </Link>{" "}
                    {previous.result ? `(${previous.result.replace(/_/g, " ")}, ${relativeTime(previous.completed_at)})` : "(no result yet)"}
                  </p>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Result history</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">
                  Results are appended, never overwritten. Amendments keep the prior entry.
                </p>
              </div>
              <Badge tone="neutral">{results.length}</Badge>
            </CardHeader>
            <CardContent>
              {results.length === 0 ? (
                <div className="rounded-md border border-dashed border-line px-3 py-6 text-center text-xs text-ink-subtle">
                  No result has been recorded. The inspection stays open until an authorised inspector records one.
                </div>
              ) : (
                <ol className="space-y-4">
                  {results.map((result) => {
                    const items = parseJson<Record<string, boolean>>(result.checklist_json, {});
                    return (
                      <li key={result.id} className="rounded-md border border-line p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge tone={result.result === "passed" ? "success" : result.result === "cancelled" ? "neutral" : "danger"} dot>
                            {INSPECTION_RESULT_LABELS[result.result as InspectionResultValue] ?? result.result}
                          </Badge>
                          <span className="text-2xs text-ink-subtle">
                            {formatDateTime(result.recorded_at)} · {result.recorder ?? "Unknown staff"}
                          </span>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">{truncate(result.notes, 1200)}</p>
                        {Object.keys(items).length > 0 ? (
                          <ul className="mt-2 grid gap-1 text-2xs text-ink-muted sm:grid-cols-2">
                            {Object.entries(items).map(([key, value]) => (
                              <li key={key} className="flex items-center gap-1.5">
                                <span className={value ? "text-success" : "text-ink-subtle"} aria-hidden>
                                  {value ? "✓" : "—"}
                                </span>
                                <span className="capitalize">{key}</span>
                                <span className="sr-only">{value ? "checked" : "not checked"}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Record an official result</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">Inspector or municipal administrator only.</p>
              </div>
              <ShieldCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
            </CardHeader>
            <CardContent>
              {canRecord ? (
                <InspectionResultForm
                  inspectionId={inspection.id}
                  defaultResult={inspection.result}
                  defaultNotes={latest?.notes ?? null}
                  isFinal={inspection.status === "completed"}
                  canAmend={canAmend}
                />
              ) : (
                <p className="rounded-md border border-line bg-surface-2 px-3 py-2.5 text-xs leading-relaxed text-ink-muted">
                  Your role can view this inspection but cannot record an official result. Inspectors and municipal
                  administrators hold that authority.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Applicant</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">Contact for this permit.</p>
              </div>
              <UserRound className="h-4 w-4 text-ink-subtle" aria-hidden />
            </CardHeader>
            <CardContent className="space-y-1 text-xs">
              <p className="font-medium text-ink">{inspection.applicant_name}</p>
              <p className="text-ink-muted">{inspection.applicant_email}</p>
              <p className="pt-2 text-2xs text-ink-subtle">
                The applicant is notified when a result is recorded. Internal notes in the permit workspace stay
                internal.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Safety boundary</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">What this screen deliberately cannot do.</p>
              </div>
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />
            </CardHeader>
            <CardContent>
              <ul className="list-disc space-y-1.5 pl-4 text-2xs leading-relaxed text-ink-muted">
                <li>It cannot close or complete the permit. That is a separate legal decision with a written reason.</li>
                <li>It cannot be operated by AI. A signed-in human records the result.</li>
                <li>Amending a finalised result is limited to municipal administrators and is always audited.</li>
                <li>Photos are not implemented; the checklist is a structured record of what was observed.</li>
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
