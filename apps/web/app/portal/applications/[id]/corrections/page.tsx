import type { Metadata } from "next";
import { CheckCircle2, Clock } from "lucide-react";
import { all } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle, SeverityBadge } from "@civiclayer/ui";
import { formatDate, relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { loadPortalPermit } from "@/lib/portal";
import { CorrectionResponse } from "@/components/portal/correction-response";

export const metadata: Metadata = { title: "Corrections" };
export const dynamic = "force-dynamic";

export default async function PortalCorrectionsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireApplicant();
  const { id } = await params;
  const permit = loadPortalPermit(session, id);
  const notices = all<{
    id: string;
    notice_number: string;
    status: string;
    summary: string;
    sent_at: string | null;
    due_at: string | null;
    applicant_response_at: string | null;
  }>(
    `SELECT id, notice_number, status, summary, sent_at, due_at, applicant_response_at FROM correction_notices
     WHERE permit_id = ? AND status != 'draft' ORDER BY created_at DESC`,
    [permit.id],
  );
  const items = all<{
    id: string;
    notice_id: string;
    description: string;
    required_action: string | null;
    severity: string;
    status: string;
    code_ref: string | null;
    section_no: string | null;
    evidence_page: number | null;
  }>(
    `SELECT ci.id, ci.notice_id, ci.description, ci.required_action, ci.severity, ci.status,
            r.code_ref, s.section_no, f.evidence_page
     FROM correction_items ci
     LEFT JOIN findings f ON f.id = ci.finding_id
     LEFT JOIN regulations r ON r.id = f.regulation_id
     LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
     WHERE ci.notice_id IN (SELECT id FROM correction_notices WHERE permit_id = ?)`,
    [permit.id],
  );
  const responses = all<{ id: string; notice_id: string; message: string; submitted_at: string }>(
    `SELECT id, notice_id, message, submitted_at FROM correction_responses
     WHERE notice_id IN (SELECT id FROM correction_notices WHERE permit_id = ?) ORDER BY submitted_at DESC`,
    [permit.id],
  );

  return (
    <div className="space-y-4">
      {notices.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <CheckCircle2 className="mx-auto h-6 w-6 text-success" aria-hidden />
            <p className="mt-2 text-sm font-medium text-ink">No correction requests</p>
            <p className="mt-1 text-xs text-ink-muted">If a reviewer needs something from you, it will appear here with a due date.</p>
          </CardContent>
        </Card>
      ) : (
        notices.map((notice) => {
          const noticeItems = items.filter((item) => item.notice_id === notice.id);
          const noticeResponses = responses.filter((response) => response.notice_id === notice.id);
          const open = noticeItems.filter((item) => item.status === "open");
          const awaitingReview = noticeItems.filter((item) => item.status === "response_submitted").length;
          const badge =
            notice.status === "resolved"
              ? { tone: "success" as const, label: "Resolved" }
              : notice.status === "responded"
                ? { tone: "info" as const, label: awaitingReview > 0 ? `Response received · ${awaitingReview} awaiting staff review` : "Response received" }
                : open.length > 0
                  ? { tone: "warning" as const, label: `${open.length} open` }
                  : { tone: "neutral" as const, label: "Awaiting staff review" };
          return (
            <Card key={notice.id}>
              <CardHeader>
                <div>
                  <CardTitle className="flex flex-wrap items-center gap-2">
                    {notice.notice_number}
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </CardTitle>
                  <p className="mt-0.5 text-xs text-ink-muted">{notice.summary}</p>
                </div>
                <p className="flex items-center gap-1 text-2xs text-ink-subtle">
                  <Clock className="h-3 w-3" aria-hidden />
                  {notice.due_at ? `Respond by ${formatDate(notice.due_at)}` : `Sent ${formatDate(notice.sent_at)}`}
                </p>
              </CardHeader>
              <CardContent className="space-y-2">
                {noticeItems.map((item) => (
                  <div key={item.id} className="rounded border border-line p-2.5">
                    <p className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink">
                      <SeverityBadge severity={item.severity} /> {item.description}
                    </p>
                    {item.required_action ? <p className="mt-1 text-xs text-ink-muted">What to do: {item.required_action}</p> : null}
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-2xs text-ink-subtle">
                      <span>{item.code_ref ? `${item.code_ref} ${item.section_no ?? ""}` : "Staff determination"}</span>
                      {item.evidence_page ? <span>· evidence page {item.evidence_page}</span> : null}
                      <Badge tone={item.status === "resolved" ? "success" : item.status === "response_submitted" ? "info" : "warning"} size="sm">
                        {item.status.replace(/_/g, " ")}
                      </Badge>
                    </p>
                  </div>
                ))}

                {noticeResponses.length > 0 ? (
                  <div className="rounded border border-line bg-surface-2/50 p-2.5">
                    <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">Your responses</p>
                    {noticeResponses.map((response) => (
                      <div key={response.id} className="mt-1.5 text-xs">
                        <p className="whitespace-pre-wrap text-ink">{response.message}</p>
                        <p className="mt-0.5 text-2xs text-ink-subtle">{relativeTime(response.submitted_at)}</p>
                      </div>
                    ))}
                    <p className="mt-2 text-2xs text-ink-subtle">
                      A staff reviewer resolves each item after checking your evidence. Nothing is marked resolved automatically.
                    </p>
                  </div>
                ) : null}

                {notice.status === "sent" ? (
                  <CorrectionResponse
                    permitId={permit.id}
                    noticeId={notice.id}
                    items={noticeItems.map((item) => ({ id: item.id, requirement: item.required_action ?? item.description, status: item.status }))}
                  />
                ) : (
                  <p className="rounded border border-line bg-surface-2/50 p-2.5 text-xs text-ink-muted">
                    This request is {notice.status.replace(/_/g, " ")}. Staff will contact you if anything else is needed.
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
