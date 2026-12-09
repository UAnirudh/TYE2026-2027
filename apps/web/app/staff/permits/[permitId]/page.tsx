import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  Sparkles,
  UserRound,
  Wrench,
} from "lucide-react";
import { all, count, one } from "@civiclayer/database";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  StatusBadge,
  SeverityBadge,
  OutcomeBadge,
  VerificationBadge,
  PageHeader,
  buttonVariants,
  cn,
} from "@civiclayer/ui";
import {
  DOCUMENT_CATEGORY_LABELS,
  STATUS_LABELS,
  daysBetween,
  formatArea,
  formatCurrency,
  formatDate,
  formatDateTime,
  relativeTime,
  roleHasPermission,
  type DocumentCategory,
} from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { ensurePermitAccess, loadPermitOrThrow, permitTimeline } from "@/lib/permits";
import { PermitActions } from "@/components/permits/permit-actions";
import { CorrectionComposer } from "@/components/permits/correction-composer";
import { CorrectionResolve } from "@/components/permits/correction-resolve";
import { MessageComposer } from "@/components/permits/message-composer";
import { CompletenessPanel, completenessOutcomeLabel } from "@/components/permits/completeness-panel";
import { listCompletenessChecks, readLatestCompletenessCheck } from "@/lib/completeness";
import { documentCategoryProgress } from "@/lib/document-progress";

export const metadata: Metadata = { title: "Application" };
export const dynamic = "force-dynamic";

const TABS = [
  ["overview", "Overview"],
  ["application", "Application"],
  ["documents", "Documents"],
  ["completeness", "Completeness"],
  ["findings", "AI findings"],
  ["reviews", "Reviews"],
  ["corrections", "Corrections"],
  ["messages", "Communications"],
  ["inspections", "Inspections"],
  ["fees", "Fees"],
  ["activity", "Activity"],
] as const;

type TabKey = (typeof TABS)[number][0];

export default async function PermitDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const session = await requireStaff();
  const { permitId } = await params;
  const { tab: tabParam } = await searchParams;
  const tab: TabKey = TABS.some(([key]) => key === tabParam) ? (tabParam as TabKey) : "overview";

  let permit;
  try {
    permit = loadPermitOrThrow(permitId);
    ensurePermitAccess(session, permit);
  } catch {
    notFound();
  }

  const property = one<{
    address_line1: string;
    address_line2: string | null;
    city: string;
    state: string;
    postal_code: string;
    parcel_id: string | null;
    zoning: string | null;
    lot_area_sqft: number | null;
    year_built: number | null;
    latitude: number | null;
    longitude: number | null;
  }>("SELECT * FROM properties WHERE id = ?", [permit.property_id]);
  const type = one<{ name: string; code: string; category: string; fee_cents: number; required_documents_json: string }>(
    "SELECT name, code, category, fee_cents, required_documents_json FROM permit_types WHERE id = ?",
    [permit.permit_type_id],
  );
  const department = permit.assigned_department_id
    ? one<{ name: string; code: string }>("SELECT name, code FROM departments WHERE id = ?", [permit.assigned_department_id])
    : null;
  const reviewer = permit.assigned_reviewer_id
    ? one<{ id: string; name: string; title: string | null }>(
        `SELECT u.id, u.name, m.title FROM users u
         LEFT JOIN memberships m ON m.user_id = u.id AND m.municipality_id = ?
         WHERE u.id = ?`,
        [permit.municipality_id, permit.assigned_reviewer_id],
      )
    : null;
  const applicant = one<{ id: string; name: string; email: string; phone: string | null; company: string | null } | null>(
    permit.applicant_user_id
      ? "SELECT u.id, u.name, u.email, ap.phone, ap.company FROM users u LEFT JOIN applicant_profiles ap ON ap.user_id = u.id WHERE u.id = ?"
      : "SELECT NULL AS id, ? AS name, ? AS email, NULL AS phone, NULL AS company",
    permit.applicant_user_id ? [permit.applicant_user_id] : [permit.applicant_name, ""],
  );

  const documents = all<{
    id: string;
    name: string;
    category: string;
    current_version_id: string | null;
    filename: string | null;
    version_no: number | null;
    processing_status: string | null;
    page_count: number | null;
    version_count: number;
  }>(
    `SELECT d.id, d.name, d.category, d.current_version_id, v.filename, v.version_no, v.processing_status, v.page_count,
            (SELECT COUNT(*) FROM document_versions vv WHERE vv.document_id = d.id) AS version_count
     FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at`,
    [permit.id],
  );
  const findings = all<{
    id: string;
    title: string;
    explanation: string;
    severity: string;
    outcome: string;
    verification_status: string;
    reviewer_disposition: string;
    category: string;
    code_ref: string | null;
    section_no: string | null;
    evidence_page: number | null;
    created_at: string;
  }>(
    `SELECT f.id, f.title, f.explanation, f.severity, f.outcome, f.verification_status, f.reviewer_disposition, f.category,
            r.code_ref, s.section_no, f.evidence_page, f.created_at
     FROM findings f LEFT JOIN regulations r ON r.id = f.regulation_id LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
     WHERE f.permit_id = ? AND f.superseded_at IS NULL
     ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, f.created_at`,
    [permit.id],
  );
  const runs = all<{
    id: string;
    status: string;
    started_at: string | null;
    finished_at: string | null;
    checks_performed: number | null;
    checks_skipped: number | null;
    model: string | null;
    cost_cents: number | null;
  }>(
    "SELECT id, status, started_at, finished_at, checks_performed, COALESCE(json_array_length(checks_skipped_json), 0) AS checks_skipped, model, cost_cents FROM review_runs WHERE permit_id = ? ORDER BY created_at DESC LIMIT 10",
    [permit.id],
  );
  const notices = all<{
    id: string;
    notice_number: string;
    status: string;
    summary: string;
    sent_at: string | null;
    due_at: string | null;
    created_at: string;
    item_count: number;
    open_count: number;
    resolved_count: number;
  }>(
    `SELECT n.id, n.notice_number, n.status, n.summary, n.sent_at, n.due_at, n.created_at,
            (SELECT COUNT(*) FROM correction_items ci WHERE ci.notice_id = n.id) AS item_count,
            (SELECT COUNT(*) FROM correction_items ci WHERE ci.notice_id = n.id AND ci.status = 'open') AS open_count,
            (SELECT COUNT(*) FROM correction_items ci WHERE ci.notice_id = n.id AND ci.status = 'resolved') AS resolved_count
     FROM correction_notices n WHERE n.permit_id = ? ORDER BY n.created_at DESC`,
    [permit.id],
  );
  const corrections = all<{
    id: string;
    description: string;
    required_action: string | null;
    severity: string;
    status: string;
    notice_id: string;
    notice_number: string;
    finding_id: string | null;
    code_ref: string | null;
    section_no: string | null;
    evidence_page: number | null;
  }>(
    `SELECT ci.id, ci.description, ci.required_action, ci.severity, ci.status, ci.notice_id, cn.notice_number, ci.finding_id,
            r.code_ref, s.section_no, f.evidence_page
     FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id
     LEFT JOIN findings f ON f.id = ci.finding_id
     LEFT JOIN regulations r ON r.id = f.regulation_id
     LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
     WHERE cn.permit_id = ? ORDER BY cn.created_at DESC, ci.rowid`,
    [permit.id],
  );
  const inspections = all<{
    id: string;
    inspection_type: string;
    status: string;
    scheduled_for: string | null;
    result: string | null;
    inspector: string | null;
    notes: string | null;
  }>(
    `SELECT i.id, i.inspection_type, i.status, i.scheduled_for, i.result, u.name AS inspector, i.notes
     FROM inspections i LEFT JOIN users u ON u.id = i.inspector_id WHERE i.permit_id = ? ORDER BY i.created_at DESC`,
    [permit.id],
  );
  const messages = all<{
    id: string;
    body: string;
    visibility: string;
    created_at: string;
    author_name: string | null;
    author_role: string | null;
  }>(
    `SELECT m.id, m.body, m.visibility, m.created_at, u.name AS author_name,
            (SELECT role FROM memberships mm WHERE mm.user_id = m.author_user_id LIMIT 1) AS author_role
     FROM messages m LEFT JOIN users u ON u.id = m.author_user_id WHERE m.permit_id = ? ORDER BY m.created_at ASC`,
    [permit.id],
  );
  const answers = all<{ field_key: string; value: string | null }>("SELECT field_key, value FROM application_answers WHERE permit_id = ?", [
    permit.id,
  ]);
  const timeline = permitTimeline(permit.id);
  const pendingFindings = findings.filter((finding) => finding.reviewer_disposition === "pending").length;
  const confirmedFindings = findings.filter((finding) => ["confirmed", "modified"].includes(finding.reviewer_disposition));
  const actionableFindings = confirmedFindings.filter(
    (finding) =>
      ["potential_noncompliance", "missing_information"].includes(finding.outcome) && Boolean(finding.code_ref),
  );
  const requiredDocuments = (() => {
    try {
      return JSON.parse(type?.required_documents_json ?? "[]") as string[];
    } catch {
      return [];
    }
  })();
  // Reduce each category the same way the completeness engine does: any
  // current ready version is usable, even when a second document in that
  // category is still queued or failed. A queued upload alone is not usable.
  const documentProgress = documentCategoryProgress(documents);
  const presentCategories = new Set(
    [...documentProgress].filter(([, progress]) => progress.status === "ready").map(([category]) => category),
  );
  const missingDocuments = requiredDocuments.filter((category) => !presentCategories.has(category));
  const latestCompleteness = readLatestCompletenessCheck(permit);
  const completenessHistory = listCompletenessChecks(permit.id, permit.municipality_id);
  const age = permit.submitted_at ? Math.max(0, daysBetween(permit.submitted_at)) : 0;
  const overdue = permit.target_review_at ? new Date(permit.target_review_at) < new Date() : false;
  const unreadMessages = messages.length;

  const base = `/staff/permits/${permit.id}`;

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2.5">
            {permit.permit_number}
            <StatusBadge status={permit.status} />
            {overdue ? <Badge tone="danger">Overdue</Badge> : null}
            {pendingFindings > 0 ? <Badge tone="warning">{pendingFindings} pending findings</Badge> : null}
            {latestCompleteness ? (
              latestCompleteness.stale ? (
                <Badge tone="warning">Completeness check out of date</Badge>
              ) : latestCompleteness.report.outcome !== "complete" ? (
                <Badge tone={latestCompleteness.report.outcome === "configuration_invalid" ? "danger" : "warning"}>
                  Completeness: {completenessOutcomeLabel(latestCompleteness.report.outcome)}
                </Badge>
              ) : null
            ) : null}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{property?.address_line1}</span>
            <span className="text-ink-subtle">·</span>
            <span>{type?.name}</span>
            <span className="text-ink-subtle">·</span>
            <span>{department?.name ?? "No department assigned"}</span>
            <span className="text-ink-subtle">·</span>
            <span>Submitted {permit.submitted_at ? relativeTime(permit.submitted_at) : "not yet"}</span>
          </span>
        }
        actions={
          <>
            <Link href={`${base}/review`} className={buttonVariants({ variant: "secondary" })}>
              <Sparkles className="h-3.5 w-3.5" aria-hidden /> Review workbench
            </Link>
            <Link href={`${base}/compare`} className={buttonVariants({ variant: "secondary" })}>
              <FileText className="h-3.5 w-3.5" aria-hidden /> Compare revisions
            </Link>
            <PermitActions
              permitId={permit.id}
              status={permit.status}
              role={session.role}
              reviewerId={permit.assigned_reviewer_id}
              currentUserId={session.user.id}
              pendingFindings={pendingFindings}
              confirmedFindings={actionableFindings.length}
              hasDocuments={documents.length > 0}
              openCorrections={corrections.filter((item) => item.status !== "resolved").length}
            />
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <div className="scrollbar-thin overflow-x-auto border-b border-line">
            <nav aria-label="Application sections" className="flex min-w-max gap-0.5">
              {TABS.map(([key, label]) => {
                const completenessAttention = latestCompleteness
                  ? latestCompleteness.report.missingFields.length + latestCompleteness.report.missingDocuments.length
                  : 0;
                const badge =
                  key === "findings"
                    ? pendingFindings
                    : key === "corrections"
                      ? corrections.filter((item) => item.status !== "resolved").length
                      : key === "messages"
                        ? unreadMessages
                        : key === "completeness"
                          ? completenessAttention
                          : 0;
                return (
                  <Link
                    key={key}
                    href={`${base}?tab=${key}`}
                    aria-current={tab === key ? "page" : undefined}
                    className={cn(
                      "-mb-px border-b-2 px-3 py-2.5 text-[13px] font-medium transition-colors",
                      tab === key ? "border-brand text-brand" : "border-transparent text-ink-muted hover:text-ink",
                    )}
                  >
                    {label}
                    {badge ? <span className="ml-1.5 rounded-full bg-surface-3 px-1.5 text-2xs text-ink-muted">{badge}</span> : null}
                  </Link>
                );
              })}
            </nav>
          </div>

          {tab === "overview" ? (
            <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>Project summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm">
                    <p className="leading-relaxed text-ink">{permit.description}</p>
                    <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-ink-subtle">Type</dt>
                        <dd className="mt-0.5 font-medium">{type?.name}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Valuation</dt>
                        <dd className="mt-0.5 font-medium">{formatCurrency(permit.valuation_cents)}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Zoning</dt>
                        <dd className="mt-0.5 font-medium">{property?.zoning ?? "Not provided"}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Parcel</dt>
                        <dd className="mt-0.5 font-medium">{property?.parcel_id ?? "Not provided"}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Lot area</dt>
                        <dd className="mt-0.5 font-medium">{formatArea(property?.lot_area_sqft)}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Year built</dt>
                        <dd className="mt-0.5 font-medium">{property?.year_built ?? "Unknown"}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Application age</dt>
                        <dd className="mt-0.5 font-medium">{permit.submitted_at ? `${age} days` : "Not submitted"}</dd>
                      </div>
                      <div>
                        <dt className="text-ink-subtle">Target review</dt>
                        <dd className={cn("mt-0.5 font-medium", overdue && "text-danger")}>
                          {formatDate(permit.target_review_at)}
                        </dd>
                      </div>
                    </dl>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Document checklist</CardTitle>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        Required by the {type?.name ?? "permit type"} configuration.
                      </p>
                    </div>
                    <Link href={`${base}?tab=documents`} className="text-xs text-brand hover:underline">
                      Open documents
                    </Link>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {requiredDocuments.length === 0 ? (
                      <p className="text-xs text-ink-subtle">No documents are required for this permit type.</p>
                    ) : (
                      requiredDocuments.map((category) => {
                        const progress = documentProgress.get(category);
                        const ready = progress?.status === "ready";
                        const failed = progress?.status === "failed";
                        const processing = progress?.status === "processing";
                        return (
                          <div key={category} className="flex items-center justify-between gap-3 rounded-md border border-line px-2.5 py-2 text-xs">
                            <span className="flex items-center gap-2">
                              {ready ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />
                              ) : failed ? (
                                <AlertTriangle className="h-3.5 w-3.5 text-danger" aria-hidden />
                              ) : processing ? (
                                <Clock className="h-3.5 w-3.5 text-info" aria-hidden />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-hidden />
                              )}
                              <span className="font-medium text-ink">
                                {DOCUMENT_CATEGORY_LABELS[category as DocumentCategory] ?? category.replace(/_/g, " ")}
                              </span>
                            </span>
                            <span className={ready ? "text-ink-subtle" : failed ? "text-danger" : processing ? "text-info" : "text-warning"}>
                              {ready
                                ? `${progress?.versionCount ?? 0} version${(progress?.versionCount ?? 0) === 1 ? "" : "s"}`
                                : failed
                                  ? "Processing failed"
                                  : processing
                                    ? "Processing"
                                    : "Missing"}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Review stage progress</CardTitle>
                      <p className="mt-0.5 text-xs text-ink-muted">Status history recorded by the lifecycle engine.</p>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ol className="space-y-2.5">
                      {timeline.slice(-8).map((entry, index) => (
                        <li key={entry.id} className="flex gap-2.5 text-xs">
                          <span
                            className={cn(
                              "mt-1 h-2 w-2 shrink-0 rounded-full",
                              index === timeline.slice(-8).length - 1 ? "bg-brand" : "bg-line-strong",
                            )}
                            aria-hidden
                          />
                          <div className="min-w-0">
                            <p className="text-ink">
                              {entry.from_status ? `${STATUS_LABELS[entry.from_status as keyof typeof STATUS_LABELS] ?? entry.from_status} → ` : ""}
                              <span className="font-medium">{STATUS_LABELS[entry.to_status as keyof typeof STATUS_LABELS] ?? entry.to_status}</span>
                            </p>
                            <p className="text-2xs text-ink-subtle">
                              {formatDateTime(entry.created_at)} · {entry.actor_name ?? "System"}
                              {entry.reason ? ` · ${entry.reason}` : ""}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle>People</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div>
                      <p className="text-ink-subtle">Applicant</p>
                      <p className="mt-0.5 flex items-center gap-1.5 font-medium text-ink">
                        <UserRound className="h-3.5 w-3.5" aria-hidden /> {permit.applicant_name}
                      </p>
                      <p className="text-ink-muted">{permit.applicant_email}</p>
                      {permit.applicant_phone ? <p className="text-ink-muted">{permit.applicant_phone}</p> : null}
                      <p className="mt-0.5 capitalize text-ink-subtle">{permit.applicant_relationship?.replace(/_/g, " ")}</p>
                    </div>
                    <div className="border-t border-line pt-2">
                      <p className="text-ink-subtle">Assigned reviewer</p>
                      <p className="mt-0.5 font-medium text-ink">{reviewer?.name ?? "Unassigned"}</p>
                      <p className="text-ink-muted">{reviewer?.title ?? department?.name ?? ""}</p>
                    </div>
                    <div className="border-t border-line pt-2">
                      <p className="text-ink-subtle">Department</p>
                      <p className="mt-0.5 font-medium text-ink">{department?.name ?? "Not routed"}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Deadlines</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-ink-muted"><CalendarClock className="h-3.5 w-3.5" aria-hidden /> Target review</span>
                      <span className={cn("font-medium", overdue ? "text-danger" : "text-ink")}>{formatDate(permit.target_review_at)}</span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-ink-muted"><Clock className="h-3.5 w-3.5" aria-hidden /> Service target</span>
                      <span className="font-medium text-ink">{permit.sla_days} days</span>
                    </p>
                    {notices[0]?.due_at ? (
                      <p className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-ink-muted"><Wrench className="h-3.5 w-3.5" aria-hidden /> Correction due</span>
                        <span className="font-medium text-ink">{formatDate(notices[0].due_at)}</span>
                      </p>
                    ) : null}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Review summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <p className="flex justify-between"><span className="text-ink-muted">Findings</span><span className="font-medium">{findings.length}</span></p>
                    <p className="flex justify-between"><span className="text-ink-muted">Pending disposition</span><span className="font-medium">{pendingFindings}</span></p>
                    <p className="flex justify-between"><span className="text-ink-muted">Confirmed</span><span className="font-medium">{confirmedFindings.length}</span></p>
                    <p className="flex justify-between"><span className="text-ink-muted">AI review runs</span><span className="font-medium">{runs.length}</span></p>
                    <p className="flex justify-between"><span className="text-ink-muted">Last run</span><span className="font-medium">{runs[0]?.finished_at ? relativeTime(runs[0].finished_at) : "Never"}</span></p>
                    <Link href={`${base}?tab=findings`} className="mt-1 inline-flex items-center gap-1 text-brand hover:underline">
                      Review findings <ArrowRight className="h-3 w-3" aria-hidden />
                    </Link>
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}

          {tab === "application" ? (
            <Card>
              <CardHeader>
                <CardTitle>Application information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Address</dt>
                    <dd className="mt-1 text-sm">
                      {property?.address_line1}
                      {property?.address_line2 ? `, ${property.address_line2}` : ""}
                      <br />
                      {property?.city}, {property?.state} {property?.postal_code}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Applicant</dt>
                    <dd className="mt-1 text-sm">{permit.applicant_name} · {applicant?.email ?? permit.applicant_email}</dd>
                  </div>
                  <div>
                    <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Description</dt>
                    <dd className="mt-1 text-sm leading-relaxed">{permit.description}</dd>
                  </div>
                  <div>
                    <dt className="text-2xs uppercase tracking-wide text-ink-subtle">Declared valuation</dt>
                    <dd className="mt-1 text-sm">{formatCurrency(permit.valuation_cents)}</dd>
                  </div>
                </dl>
                <div className="border-t border-line pt-3">
                  <p className="text-2xs uppercase tracking-wide text-ink-subtle">Submitted answers</p>
                  {answers.length === 0 ? (
                    <p className="mt-1 text-xs text-ink-subtle">No structured answers were recorded.</p>
                  ) : (
                    <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                      {answers.map((answer) => (
                        <div key={answer.field_key} className="rounded border border-line px-2.5 py-2 text-xs">
                          <dt className="capitalize text-ink-subtle">{answer.field_key.replace(/_/g, " ")}</dt>
                          <dd className="mt-0.5 font-medium">{answer.value ?? "—"}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : null}

          {tab === "completeness" ? (
            <CompletenessPanel
              permitId={permit.id}
              latest={latestCompleteness}
              history={completenessHistory}
              canRun={session.role !== "auditor"}
              disabledReason="Auditors can read a stored check but cannot run a new one."
            />
          ) : null}

          {tab === "documents" ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Documents and versions</CardTitle>
                  <p className="mt-0.5 text-xs text-ink-muted">Immutable versions with extraction status. Files are private.</p>
                </div>
                <Link href={`${base}/review`} className="text-xs text-brand hover:underline">Open workbench</Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {documents.length === 0 ? (
                  <EmptyState icon={<FileText className="h-6 w-6" />} title="No documents" description="The applicant has not uploaded any plan sets yet." />
                ) : (
                  documents.map((document) => (
                    <div key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{document.name}</p>
                        <p className="text-2xs text-ink-subtle">
                          {DOCUMENT_CATEGORY_LABELS[document.category as DocumentCategory] ?? document.category} ·{" "}
                          {document.filename} · v{document.version_no} · {document.page_count ?? "?"} pages
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={document.processing_status === "ready" ? "success" : document.processing_status === "failed" ? "danger" : "info"}>
                          {document.processing_status?.replace(/_/g, " ") ?? "queued"}
                        </Badge>
                        {document.current_version_id ? (
                          <a
                            href={`/api/v1/documents/${document.id}/file`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-brand hover:underline"
                          >
                            Open PDF
                          </a>
                        ) : null}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ) : null}

          {tab === "findings" ? (
            <div className="space-y-3">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>AI findings</CardTitle>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Recommendations only. Each links to a regulation section and document evidence; a person decides.
                    </p>
                  </div>
                  <Badge tone={pendingFindings > 0 ? "warning" : "success"}>{pendingFindings} pending</Badge>
                </CardHeader>
                <CardContent className="space-y-2">
                  {findings.length === 0 ? (
                    <EmptyState
                      icon={<Sparkles className="h-6 w-6" />}
                      title="No findings on file"
                      description="Run the review pipeline from the workbench to analyse the current document versions."
                    />
                  ) : (
                    findings.map((finding) => (
                      <Link
                        key={finding.id}
                        href={`${base}/review?finding=${finding.id}`}
                        className="block rounded-md border border-line p-3 transition-colors hover:border-brand/30 hover:bg-brand-soft/30"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <SeverityBadge severity={finding.severity} />
                          <OutcomeBadge outcome={finding.outcome} />
                          <VerificationBadge status={finding.verification_status} />
                          <Badge tone={finding.reviewer_disposition === "pending" ? "warning" : "neutral"}>
                            {finding.reviewer_disposition.replace(/_/g, " ")}
                          </Badge>
                        </div>
                        <p className="mt-1.5 text-[13px] font-medium text-ink">{finding.title}</p>
                        <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">{finding.explanation}</p>
                        <p className="mt-1 text-2xs text-ink-subtle">
                          {finding.code_ref ? `${finding.code_ref} ${finding.section_no ?? ""}` : "No citation"} · page {finding.evidence_page ?? "—"}
                        </p>
                      </Link>
                    ))
                  )}
                </CardContent>
              </Card>
              {actionableFindings.length > 0 && permit.status === "DEPARTMENT_REVIEW" ? (
                <CorrectionComposer
                  permitId={permit.id}
                  findings={actionableFindings.map((finding) => ({
                    id: finding.id,
                    title: finding.title,
                    severity: finding.severity,
                  }))}
                />
              ) : null}
              {actionableFindings.length > 0 && permit.status !== "DEPARTMENT_REVIEW" ? (
                <p className="text-2xs text-ink-subtle">
                  {actionableFindings.length} actionable finding(s) are confirmed. A correction notice can be sent once the application is in
                  department review.
                </p>
              ) : null}
            </div>
          ) : null}

          {tab === "reviews" ? (
            <Card>
              <CardHeader>
                <CardTitle>Review runs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {runs.length === 0 ? (
                  <EmptyState title="No review runs" description="Run the pipeline from the review workbench." />
                ) : (
                  runs.map((run) => (
                    <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium text-ink">{run.status} · {run.model ?? "local"}</p>
                        <p className="text-2xs text-ink-subtle">
                          {run.started_at ? formatDateTime(run.started_at) : "—"} · {run.checks_performed ?? 0} rules evaluated
                          {run.checks_skipped ? ` · ${run.checks_skipped} skipped` : ""}
                        </p>
                      </div>
                      <span className="text-ink-subtle">{run.cost_cents ? formatCurrency(run.cost_cents) : "$0.00"}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ) : null}

          {tab === "corrections" ? (
            <div className="space-y-3">
              {notices.length === 0 ? (
                <Card>
                  <CardContent>
                    <EmptyState
                      icon={<Wrench className="h-6 w-6" />}
                      title="No correction notices"
                      description="Confirm findings, then compose a notice from the AI findings tab."
                    />
                  </CardContent>
                </Card>
              ) : (
                notices.map((notice) => (
                  <Card key={notice.id}>
                    <CardHeader>
                      <div>
                        <CardTitle>{notice.notice_number}</CardTitle>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {notice.status} · sent {formatDate(notice.sent_at)} · due {formatDate(notice.due_at)} ·{" "}
                          {notice.resolved_count} of {notice.item_count} resolved
                        </p>
                      </div>
                      <Badge tone={notice.resolved_count === notice.item_count ? "success" : "warning"}>{notice.status}</Badge>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <p className="text-xs text-ink-muted">{notice.summary}</p>
                      {corrections
                        .filter((item) => item.notice_id === notice.id)
                        .map((item) => (
                          <div key={item.id} className="rounded border border-line px-2.5 py-2 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1.5">
                                <SeverityBadge severity={item.severity} />
                                <span className="font-medium">{item.status}</span>
                              </span>
                            </div>
                            <p className="mt-1 text-ink">{item.description}</p>
                            {item.required_action ? <p className="mt-0.5 text-ink-subtle">{item.required_action}</p> : null}
                            <p className="mt-1 text-2xs text-ink-subtle">
                              {item.code_ref ? `${item.code_ref} ${item.section_no ?? ""}` : "No citation on file"}
                              {item.evidence_page ? ` · evidence page ${item.evidence_page}` : ""}
                            </p>
                            {item.status === "response_submitted" && roleHasPermission(session.role, "correction.resolve") ? (
                              <CorrectionResolve itemId={item.id} />
                            ) : null}
                          </div>
                        ))}
                    </CardContent>
                  </Card>
                ))
              )}
            </div>
          ) : null}

          {tab === "messages" ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Communications</CardTitle>
                  <p className="mt-0.5 text-xs text-ink-muted">Internal notes are never visible to the applicant.</p>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  {messages.length === 0 ? (
                    <p className="text-xs text-ink-subtle">No messages yet.</p>
                  ) : (
                    messages.map((message) => (
                      <div
                        key={message.id}
                        className={cn(
                          "rounded-md border px-3 py-2 text-xs",
                          message.visibility === "internal" ? "border-warning/20 bg-warning-soft/40" : "border-line bg-surface-2/50",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-ink">
                            {message.author_name ?? "System"}
                            <span className="ml-1.5 font-normal text-ink-subtle">
                              {message.visibility === "internal" ? "internal note" : "applicant-visible"}
                            </span>
                          </span>
                          <span className="text-2xs text-ink-subtle">{relativeTime(message.created_at)}</span>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-ink-muted">{message.body}</p>
                      </div>
                    ))
                  )}
                </div>
                <MessageComposer permitId={permit.id} />
              </CardContent>
            </Card>
          ) : null}

          {tab === "inspections" ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Inspections</CardTitle>
                  <p className="mt-0.5 text-xs text-ink-muted">Only an authorised inspector can finalise a result.</p>
                </div>
                <Link href="/staff/inspections" className="text-xs text-brand hover:underline">Inspection board</Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {inspections.length === 0 ? (
                  <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="No inspections" description="Inspections can be requested once the permit is issued." />
                ) : (
                  inspections.map((inspection) => (
                    <div key={inspection.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2 text-xs">
                      <div>
                        <p className="font-medium capitalize text-ink">{inspection.inspection_type} inspection</p>
                        <p className="text-2xs text-ink-subtle">
                          {inspection.status} · {formatDate(inspection.scheduled_for)} · {inspection.inspector ?? "unassigned"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {inspection.result ? <Badge tone={inspection.result === "passed" ? "success" : "warning"}>{inspection.result.replace(/_/g, " ")}</Badge> : null}
                        <Link href={`/staff/inspections/${inspection.id}`} className="text-brand hover:underline">Open</Link>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          ) : null}

          {tab === "fees" ? (
            <Card>
              <CardHeader>
                <CardTitle>Fees</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="flex justify-between border-b border-line pb-2 text-xs">
                  <span className="text-ink-muted">Permit type base fee</span>
                  <span className="font-medium">{formatCurrency(type?.fee_cents ?? 0)}</span>
                </p>
                <p className="flex justify-between border-b border-line pb-2 text-xs">
                  <span className="text-ink-muted">Valuation-based estimate</span>
                  <span className="font-medium">{formatCurrency(Math.round(permit.valuation_cents * 0.0065))}</span>
                </p>
                <p className="flex justify-between text-sm font-semibold">
                  <span>Estimated total</span>
                  <span>{formatCurrency((type?.fee_cents ?? 0) + Math.round(permit.valuation_cents * 0.0065))}</span>
                </p>
                <p className="text-2xs text-ink-subtle">
                  Fee calculation is illustrative and configurable; no payment is collected in this demonstration.
                </p>
              </CardContent>
            </Card>
          ) : null}

          {tab === "activity" ? (
            <Card>
              <CardHeader>
                <CardTitle>Audit trail</CardTitle>
              </CardHeader>
              <CardContent>
                <ol className="space-y-3 border-l border-line pl-4">
                  {timeline.map((entry) => (
                    <li key={entry.id} className="relative text-xs">
                      <span className="absolute -left-[22px] mt-1.5 h-2 w-2 rounded-full border border-surface bg-line-strong" aria-hidden />
                      <p className="text-ink">
                        <span className="font-medium">{entry.actor_name ?? "System"}</span>{" "}
                        {entry.trigger?.replace(/[._]/g, " ") ?? "updated status"}
                      </p>
                      <p className="text-2xs text-ink-subtle">
                        {formatDateTime(entry.created_at)} · {STATUS_LABELS[entry.to_status as keyof typeof STATUS_LABELS] ?? entry.to_status}
                        {entry.reason ? ` · ${entry.reason}` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
                <p className="mt-3 text-2xs text-ink-subtle">
                  Every status change is written to the tenant&apos;s tamper-evident audit chain. Verification is available under
                  Audit log.
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle>Workflow</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p className="flex items-center gap-2 text-ink-muted"><Clock className="h-3.5 w-3.5" aria-hidden /> {STATUS_LABELS[permit.status]}</p>
              <p className="flex items-center gap-2 text-ink-muted"><FileText className="h-3.5 w-3.5" aria-hidden /> {documents.length} documents · {missingDocuments.length} not ready</p>
              <p className="flex items-center gap-2 text-ink-muted"><MessageSquare className="h-3.5 w-3.5" aria-hidden /> {messages.length} messages</p>
              <p className="flex items-center gap-2 text-ink-muted"><AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {pendingFindings} findings awaiting review</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Internal notes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {messages.filter((message) => message.visibility === "internal").slice(-3).map((message) => (
                <p key={message.id} className="rounded bg-surface-2 px-2 py-1.5 text-2xs text-ink-muted">{message.body}</p>
              ))}
              {messages.filter((message) => message.visibility === "internal").length === 0 ? (
                <p className="text-2xs text-ink-subtle">No internal notes yet. Use Communications to add one.</p>
              ) : null}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
