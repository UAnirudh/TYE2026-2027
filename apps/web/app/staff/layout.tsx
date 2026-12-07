import type { Metadata } from "next";
import { all, count } from "@civiclayer/database";
import { requireStaff } from "@/lib/auth";
import { visibleStaffNav } from "@/lib/staff-nav";
import { AppShell } from "@/components/shell/app-shell";

export const metadata: Metadata = { title: "Workspace" };
export const dynamic = "force-dynamic";

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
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
    [session.user.id, municipalityId],
  );
  const unread = count(
    "SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND municipality_id = ? AND read_at IS NULL",
    [session.user.id, municipalityId],
  );
  const pendingFindings = count(
    `SELECT COUNT(*) AS c FROM findings f JOIN permits p ON p.id = f.permit_id
     WHERE p.municipality_id = ? AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL`,
    [municipalityId],
  );
  // The inbox badge counts internal notes on this tenant's files from the last
  // seven days. messages has no read state, so we do not pretend to track it.
  const inbox = count(
    `SELECT COUNT(*) AS c FROM messages m JOIN permits p ON p.id = m.permit_id
     WHERE p.municipality_id = ? AND m.visibility = 'internal' AND m.created_at >= ?`,
    [municipalityId, new Date(Date.now() - 7 * 86_400_000).toISOString()],
  );

  return (
    <AppShell
      variant="staff"
      session={{
        name: session.user.name,
        email: session.user.email,
        role: session.role,
        title: session.title,
        municipalityName: session.municipalityName,
        municipalityState: session.municipalityState,
        isDemo: session.municipalityIsDemo,
      }}
      groups={visibleStaffNav(session)}
      notifications={notifications}
      unread={unread}
      counts={{ findings: pendingFindings, inbox }}
    >
      {children}
    </AppShell>
  );
}
