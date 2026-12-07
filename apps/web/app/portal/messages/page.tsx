import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { all } from "@civiclayer/database";
import { Card, CardContent, EmptyState, PageHeader } from "@civiclayer/ui";
import { relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";

export const metadata: Metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

export default async function PortalMessagesIndex() {
  const session = await requireApplicant();
  const threads = all<{
    permit_id: string;
    permit_number: string;
    address: string;
    last_message: string;
    last_at: string;
    message_count: number;
    unread: number;
  }>(
    `SELECT p.id AS permit_id, p.permit_number, pr.address_line1 AS address,
            (SELECT m.body FROM messages m WHERE m.permit_id = p.id AND m.visibility = 'applicant' ORDER BY m.created_at DESC LIMIT 1) AS last_message,
            (SELECT MAX(m.created_at) FROM messages m WHERE m.permit_id = p.id AND m.visibility = 'applicant') AS last_at,
            (SELECT COUNT(*) FROM messages m WHERE m.permit_id = p.id AND m.visibility = 'applicant') AS message_count,
            0 AS unread
     FROM permits p JOIN properties pr ON pr.id = p.property_id
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND p.deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM messages m WHERE m.permit_id = p.id AND m.visibility = 'applicant')
     ORDER BY last_at DESC`,
    [session.municipalityId ?? "", session.user.id],
  );

  return (
    <div className="space-y-4">
      <PageHeader title="Messages" description="Conversations with the review team, grouped by application." />
      <Card>
        <CardContent className="space-y-2">
          {threads.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-6 w-6" />}
              title="No messages yet"
              description="Open an application to send a question to the review team."
              action={<Link href="/portal/applications" className="text-sm text-brand hover:underline">View applications</Link>}
            />
          ) : (
            threads.map((thread) => (
              <Link
                key={thread.permit_id}
                href={`/portal/applications/${thread.permit_id}/messages`}
                className="block rounded-md border border-line px-3 py-2.5 hover:bg-surface-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-ink">{thread.permit_number}</p>
                  <p className="text-2xs text-ink-subtle">{thread.last_at ? relativeTime(thread.last_at) : ""} · {thread.message_count} message(s)</p>
                </div>
                <p className="text-2xs text-ink-subtle">{thread.address}</p>
                <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{thread.last_message}</p>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
