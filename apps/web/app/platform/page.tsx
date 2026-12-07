import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Building2, Database, FileText, Users } from "lucide-react";
import { all, count, one } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@civiclayer/ui";
import { formatCurrency as formatMoney, formatDate } from "@civiclayer/contracts";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Platform operations" };
export const dynamic = "force-dynamic";

export default async function PlatformPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/platform");
  if (session.role !== "platform_operator") redirect("/staff/dashboard");

  const orgs = all<{ id: string; name: string; slug: string; plan: string; status: string; created_at: string; municipalities: number; users: number }>(
    `SELECT o.id, o.name, o.slug, o.plan, o.status, o.created_at,
            (SELECT COUNT(*) FROM municipalities m WHERE m.org_id = o.id AND m.deleted_at IS NULL) AS municipalities,
            (SELECT COUNT(DISTINCT u.id) FROM users u JOIN memberships mem ON mem.user_id = u.id WHERE mem.org_id = o.id AND mem.status = 'active') AS users
     FROM organizations o WHERE o.deleted_at IS NULL ORDER BY o.created_at`,
  );
  const municipalities = all<{ id: string; name: string; state: string; is_demo: number; permits: number; documents: number; last_event: string | null }>(
    `SELECT m.id, m.name, m.state, m.is_demo,
            (SELECT COUNT(*) FROM permits p WHERE p.municipality_id = m.id AND p.deleted_at IS NULL) AS permits,
            (SELECT COUNT(*) FROM documents d WHERE d.municipality_id = m.id AND d.deleted_at IS NULL) AS documents,
            (SELECT MAX(ae.created_at) FROM audit_events ae WHERE ae.municipality_id = m.id) AS last_event
     FROM municipalities m WHERE m.deleted_at IS NULL ORDER BY m.name`,
  );
  const aiRuns = one<{ runs: number; cost_cents: number; tokens: number }>(
    "SELECT COUNT(*) AS runs, COALESCE(SUM(cost_cents), 0) AS cost_cents, COALESCE(SUM(tokens_in + tokens_out), 0) AS tokens FROM review_runs",
  );
  const jobs = all<{ status: string; c: number }>("SELECT status, COUNT(*) AS c FROM jobs GROUP BY status");
  const users = count("SELECT COUNT(*) AS c FROM users");
  const documents = count("SELECT COUNT(*) AS c FROM documents WHERE deleted_at IS NULL");
  const queued = jobs.find((job) => job.status === "queued")?.c ?? 0;
  const failed = jobs.find((job) => job.status === "failed")?.c ?? 0;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-white"><Building2 className="h-4 w-4" aria-hidden /></span>
            CivicLayer <span className="font-normal text-ink-subtle">Platform operations</span>
          </div>
          <div className="flex items-center gap-3 text-xs text-ink-muted">
            <span>{session.user.name}</span>
            <form action="/api/v1/auth/logout" method="post">
              <button type="submit" className="rounded border border-line px-2 py-1 hover:bg-surface-2">Sign out</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Platform overview</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Operators see aggregate tenant and usage data. This console does not expose applicant documents or permit contents.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card><CardContent><p className="text-xs text-ink-muted">Organizations</p><p className="metric mt-1 text-2xl font-semibold">{orgs.length}</p></CardContent></Card>
          <Card><CardContent><p className="text-xs text-ink-muted">Users</p><p className="metric mt-1 text-2xl font-semibold">{users}</p></CardContent></Card>
          <Card><CardContent><p className="text-xs text-ink-muted">Documents</p><p className="metric mt-1 text-2xl font-semibold">{documents}</p></CardContent></Card>
          <Card><CardContent><p className="text-xs text-ink-muted">AI processing cost (demo)</p><p className="metric mt-1 text-2xl font-semibold">{formatMoney(aiRuns?.cost_cents ?? 0)}</p></CardContent></Card>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Card>
            <CardHeader><CardTitle>Organizations</CardTitle><Badge tone="neutral">{orgs.length} tenants</Badge></CardHeader>
            <CardContent className="p-0">
              <table className="w-full text-xs">
                <thead className="bg-surface-2 text-2xs uppercase tracking-wide text-ink-subtle">
                  <tr><th className="px-4 py-2 text-left">Organization</th><th className="px-3 py-2 text-left">Plan</th><th className="px-3 py-2 text-right">Municipalities</th><th className="px-3 py-2 text-right">Users</th><th className="px-4 py-2 text-left">Status</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {orgs.map((org) => (
                    <tr key={org.id}>
                      <td className="px-4 py-2"><p className="font-medium text-ink">{org.name}</p><p className="text-2xs text-ink-subtle">{org.slug} · since {formatDate(org.created_at)}</p></td>
                      <td className="px-3 py-2 capitalize">{org.plan}</td>
                      <td className="tnum px-3 py-2 text-right">{org.municipalities}</td>
                      <td className="tnum px-3 py-2 text-right">{org.users}</td>
                      <td className="px-4 py-2"><Badge tone={org.status === "active" ? "success" : "neutral"} size="sm">{org.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Job queue</CardTitle></CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {jobs.length === 0 ? <p className="text-ink-subtle">No jobs recorded.</p> : jobs.map((job) => (
                  <div key={job.status} className="flex items-center justify-between">
                    <span className="capitalize text-ink-muted">{job.status}</span>
                    <span className="tnum font-medium text-ink">{job.c}</span>
                  </div>
                ))}
                {failed > 0 ? <p className="text-2xs text-danger">{failed} failed job(s) need operator attention.</p> : null}
                {queued > 0 ? <p className="text-2xs text-warning">{queued} queued job(s).</p> : null}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>AI processing</CardTitle></CardHeader>
              <CardContent className="space-y-1 text-xs text-ink-muted">
                <p className="flex justify-between"><span>Review runs</span><span className="tnum font-medium text-ink">{aiRuns?.runs ?? 0}</span></p>
                <p className="flex justify-between"><span>Tokens</span><span className="tnum font-medium text-ink">{aiRuns?.tokens ?? 0}</span></p>
                <p className="flex justify-between"><span>Estimated cost</span><span className="tnum font-medium text-ink">{formatMoney(aiRuns?.cost_cents ?? 0)}</span></p>
                <p className="pt-1 text-2xs text-ink-subtle">Model: local deterministic. External provider is not configured.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Commercial</CardTitle></CardHeader>
              <CardContent className="text-xs text-ink-muted">
                <p>Contracts are managed manually. No billing, invoicing, or payment records are implemented.</p>
                <p className="mt-2">An operator-scoped analytics view is not implemented; this console shows aggregate counts only.</p>
              </CardContent>
            </Card>
          </div>
        </div>

        <Card>
          <CardHeader><CardTitle>Municipalities</CardTitle><Badge tone="neutral">{municipalities.length}</Badge></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-xs">
              <thead className="bg-surface-2 text-2xs uppercase tracking-wide text-ink-subtle">
                <tr><th className="px-4 py-2 text-left">Municipality</th><th className="px-3 py-2 text-left">State</th><th className="px-3 py-2 text-right">Permits</th><th className="px-3 py-2 text-right">Documents</th><th className="px-4 py-2 text-left">Last activity</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {municipalities.map((municipality) => (
                  <tr key={municipality.id}>
                    <td className="px-4 py-2 font-medium text-ink">{municipality.name}{municipality.is_demo ? <Badge tone="info" size="sm" className="ml-1.5">demo</Badge> : null}</td>
                    <td className="px-3 py-2">{municipality.state}</td>
                    <td className="tnum px-3 py-2 text-right">{municipality.permits}</td>
                    <td className="tnum px-3 py-2 text-right">{municipality.documents}</td>
                    <td className="px-4 py-2 text-ink-subtle">{municipality.last_event ? formatDate(municipality.last_event) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <p className="text-2xs leading-relaxed text-ink-subtle">
          Platform operators can see aggregate tenant health only. Tenant content requires an authorized municipal membership. No
          subscriber, invoice, or payment data exists in this demonstration.
        </p>
      </main>
    </div>
  );
}
