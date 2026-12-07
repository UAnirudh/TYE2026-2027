import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Clock,
  Copy,
  MapPin,
  MessageSquare,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@civiclayer/ui";
import { formatDateTime, relativeTime } from "@civiclayer/contracts";
import { can } from "@civiclayer/auth";
import { requirePermission } from "@/lib/auth";
import { ensureServiceRequestsSeeded } from "@/lib/seed/service-requests";
import {
  requestForStaffEditor,
  serviceRequestDetail,
  serviceRequestEvents,
} from "@/lib/service-requests";
import { AI_DISCLOSURE, PRIORITY_TARGET_HOURS, categoryLabel, type ServicePriority } from "@/lib/service-request-catalog";
import { RequestPriorityBadge, RequestStatusBadge } from "@/components/requests/request-status";
import { RequestActions } from "@/components/requests/request-actions";

export const metadata: Metadata = { title: "Service request" };
export const dynamic = "force-dynamic";

export default async function StaffRequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePermission("service_request.read");
  ensureServiceRequestsSeeded();
  const { id } = await params;
  const request = serviceRequestDetail(session.municipalityId ?? "", id);
  if (!request) notFound();
  const events = serviceRequestEvents(request.id);
  const options = requestForStaffEditor(session.municipalityId ?? "");
  const canManage = can(session.role, "service_request.manage") && !["closed", "rejected"].includes(request.status);

  const hours = (Date.now() - new Date(request.created_at).getTime()) / 3_600_000;
  const target = PRIORITY_TARGET_HOURS[(request.priority as ServicePriority) ?? "normal"] ?? 168;
  const overdue = !["resolved", "closed", "rejected"].includes(request.status) && hours > target;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={
          <Link href="/staff/requests" className="inline-flex items-center gap-1 hover:text-ink">
            <ArrowLeft className="h-3 w-3" aria-hidden /> 311 requests
          </Link>
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[22px] tracking-tight">{request.reference}</span>
            <RequestStatusBadge status={request.status} />
            <RequestPriorityBadge priority={request.priority} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" aria-hidden /> {request.address_line1}, {request.city}, {request.state}{" "}
              {request.postal_code ?? ""}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden /> received {formatDateTime(request.created_at)} ({relativeTime(request.created_at)})
            </span>
          </span>
        }
      />

      {overdue ? (
        <div className="flex items-start gap-2 rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger" role="status">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            This request is past its internal response target ({target} hours for {request.priority} priority). This is an
            operational target, not a statutory deadline.
          </span>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>What was reported</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">{categoryLabel(request.category)}</p>
              </div>
              {request.is_anonymous ? <Badge tone="neutral">Anonymous reporter</Badge> : null}
            </CardHeader>
            <CardContent>
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink">{request.description}</p>
              <dl className="mt-4 grid gap-3 border-t border-line pt-4 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Department</dt>
                  <dd className="mt-0.5 font-medium text-ink">{request.department_name ?? "Unrouted"}</dd>
                </div>
                <div>
                  <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Assigned to</dt>
                  <dd className="mt-0.5 font-medium text-ink">{request.assignee_name ?? "Unassigned"}</dd>
                </div>
                <div>
                  <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Last updated</dt>
                  <dd className="mt-0.5 font-medium text-ink">{relativeTime(request.updated_at)}</dd>
                </div>
              </dl>
              {request.resolution_note ? (
                <div className="mt-4 rounded-md border border-success/20 bg-success-soft p-3 text-xs text-success">
                  <p className="font-medium">Resolution note</p>
                  <p className="mt-1 leading-relaxed">{request.resolution_note}</p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Timeline</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">Public updates are visible with the tracking reference. Internal notes are staff-only.</p>
              </div>
              <MessageSquare className="h-4 w-4 text-ink-subtle" aria-hidden />
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-4 border-l border-line pl-4">
                {events.map((event) => (
                  <li key={event.id} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1.5 h-2 w-2 rounded-full ${
                        event.visibility === "public" ? "bg-brand" : "bg-line-strong"
                      }`}
                      aria-hidden
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={event.visibility === "public" ? "brand" : "neutral"} size="sm">
                        {event.visibility === "public" ? "Public" : "Internal"}
                      </Badge>
                      <span className="text-2xs text-ink-subtle">{event.kind.replace(/_/g, " ")}</span>
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink">{event.body}</p>
                    <p className="mt-0.5 text-2xs text-ink-subtle">
                      {event.actor_name ?? event.actor_label ?? "System"} · {formatDateTime(event.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Update this request</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">Status changes, assignment, and public or internal updates.</p>
              </div>
            </CardHeader>
            <CardContent>
              {canManage ? (
                <RequestActions
                  requestId={request.id}
                  status={request.status}
                  priority={request.priority}
                  departmentId={request.department_id}
                  assignedTo={request.assigned_to}
                  departments={options.departments}
                  staff={options.staff}
                />
              ) : (
                <p className="text-xs text-ink-muted">
                  {can(session.role, "service_request.manage")
                    ? "This request is closed and cannot be changed."
                    : "Your role has read-only access to service requests."}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-ink-subtle" aria-hidden /> Rule-based suggestions
              </CardTitle>
              <Badge tone="info" size="sm">Suggestion only</Badge>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div>
                <p className="text-2xs uppercase tracking-wide text-ink-subtle">Suggested category</p>
                <p className="mt-0.5 font-medium text-ink">{categoryLabel(request.ai_category ?? request.category)}</p>
              </div>
              <div>
                <p className="text-2xs uppercase tracking-wide text-ink-subtle">Confidence label</p>
                <p className="mt-0.5 font-medium capitalize text-ink">{(request.ai_confidence_label ?? "unknown").replace(/_/g, " ")}</p>
              </div>
              {request.ai_summary ? <p className="leading-relaxed text-ink-muted">{request.ai_summary}</p> : null}
              {request.duplicate_reference ? (
                <div className="rounded-md border border-warning/20 bg-warning-soft p-2.5 text-warning">
                  <p className="flex items-center gap-1 font-medium">
                    <Copy className="h-3 w-3" aria-hidden /> Possible duplicate
                  </p>
                  <Link href={`/staff/requests/${request.duplicate_of}`} className="mt-0.5 inline-block font-mono text-2xs underline">
                    {request.duplicate_reference}
                  </Link>
                  <p className="mt-1 text-2xs leading-relaxed">Rule-based match on category, address, or proximity. Not confirmed.</p>
                </div>
              ) : null}
              <p className="border-t border-line pt-2 leading-relaxed text-ink-subtle">{AI_DISCLOSURE}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-ink-subtle" aria-hidden /> Reporter
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {request.is_anonymous ? (
                <p className="text-ink-muted">
                  This resident chose to report anonymously. No contact details were stored. Only the reference can be used
                  for tracking.
                </p>
              ) : (
                <>
                  <p className="font-medium text-ink">{request.reporter_name ?? "No name given"}</p>
                  <p className="text-ink-muted">{request.reporter_email ?? "No email"}</p>
                  <p className="text-ink-muted">{request.reporter_phone ?? "No phone"}</p>
                </>
              )}
            </CardContent>
          </Card>

          <div className="rounded-card border border-line bg-surface-2/60 p-3 text-2xs leading-relaxed text-ink-muted">
            <p className="flex items-center gap-1.5 font-medium text-ink">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Human authority
            </p>
            <p className="mt-1">
              AI cannot change status, assign work, reject a request, or close it. Every action here is attributed to{" "}
              {session.user.name} in the audit trail.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
