import type { Metadata } from "next";
import { all } from "@civiclayer/database";
import { Card, CardContent, CardHeader, CardTitle } from "@civiclayer/ui";
import { relativeTime } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { loadPortalPermit } from "@/lib/portal";
import { MessageComposer } from "@/components/permits/message-composer";

export const metadata: Metadata = { title: "Messages" };
export const dynamic = "force-dynamic";

export default async function PortalMessagesPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireApplicant();
  const { id } = await params;
  const permit = loadPortalPermit(session, id);
  const messages = all<{ id: string; body: string; created_at: string; author_name: string; author_id: string; author_role: string }>(
    `SELECT m.id, m.body, m.created_at, u.name AS author_name, u.id AS author_id, COALESCE(mem.role, 'staff') AS author_role
     FROM messages m JOIN users u ON u.id = m.author_user_id
     LEFT JOIN memberships mem ON mem.user_id = u.id AND mem.municipality_id = ?
     WHERE m.permit_id = ? AND m.visibility = 'applicant' ORDER BY m.created_at ASC`,
    [permit.municipality_id, permit.id],
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <CardTitle>Messages</CardTitle>
          <p className="text-2xs text-ink-subtle">{messages.length} message(s) on {permit.permit_number}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          {messages.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">No messages yet. Send a question to the review team below.</p>
          ) : (
            messages.map((message) => {
              const mine = message.author_id === session.user.id;
              return (
                <div key={message.id} className={mine ? "ml-6 rounded-md border border-brand/20 bg-brand-soft/40 p-2.5" : "mr-6 rounded-md border border-line bg-surface p-2.5"}>
                  <p className="text-2xs font-medium text-ink">
                    {mine ? "You" : `${message.author_name} (${message.author_role.replace(/_/g, " ")})`}
                    <span className="ml-1 font-normal text-ink-subtle">· {relativeTime(message.created_at)}</span>
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-ink">{message.body}</p>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
      <div className="space-y-3">
        <Card>
          <CardHeader><CardTitle>Send a message</CardTitle></CardHeader>
          <CardContent>
            <MessageComposer permitId={permit.id} applicantView />
          </CardContent>
        </Card>
        <p className="text-2xs leading-relaxed text-ink-subtle">
          Messages are part of the public record for this application. Do not include passwords, payment details, or sensitive
          personal information.
        </p>
      </div>
    </div>
  );
}
