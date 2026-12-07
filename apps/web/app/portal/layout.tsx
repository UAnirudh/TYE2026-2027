import type { Metadata } from "next";
import { all, count } from "@civiclayer/database";
import { requireApplicant } from "@/lib/auth";
import { AppShell } from "@/components/shell/app-shell";
import { PORTAL_NAV } from "@/components/shell/nav";

export const metadata: Metadata = { title: "Applicant portal" };
export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireApplicant();
  const notifications = all<{
    id: string;
    title: string;
    body: string;
    link: string | null;
    kind: string;
    read_at: string | null;
    created_at: string;
  }>(
    `SELECT id, title, body, link, kind, read_at, created_at FROM notifications
     WHERE user_id = ? AND municipality_id = ? ORDER BY created_at DESC LIMIT 8`,
    [session.user.id, session.municipalityId ?? ""],
  );
  const unread = count("SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND municipality_id = ? AND read_at IS NULL", [
    session.user.id,
    session.municipalityId ?? "",
  ]);
  const messages = count(
    `SELECT COUNT(*) AS c FROM messages m JOIN permits p ON p.id = m.permit_id
     WHERE p.municipality_id = ? AND p.applicant_user_id = ? AND m.visibility = 'applicant'`,
    [session.municipalityId ?? "", session.user.id],
  );

  return (
    <AppShell
      variant="portal"
      session={{
        name: session.user.name,
        email: session.user.email,
        role: session.role,
        title: session.title,
        municipalityName: session.municipalityName,
        municipalityState: session.municipalityState,
        isDemo: session.municipalityIsDemo,
      }}
      items={PORTAL_NAV}
      notifications={notifications}
      unread={unread}
      counts={{ inbox: messages }}
    >
      {children}
    </AppShell>
  );
}
