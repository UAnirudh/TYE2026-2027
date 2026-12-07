import type { Metadata } from "next";
import { Plug, ShieldCheck } from "lucide-react";
import { all, one, parseJson } from "@civiclayer/database";
import { INTEGRATION_CATALOG, getEmailAdapter, getStorage } from "@civiclayer/integrations";
import { getAiProvider } from "@civiclayer/document-intelligence";
import { formatDateTime, relativeTime } from "@civiclayer/contracts";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader, TableWrap } from "@civiclayer/ui";
import { requirePermission } from "@/lib/auth";
import { DemoNotice, InfoNote, IntegrationStatus, TableEmptyRow, humanize } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Integrations" };
export const dynamic = "force-dynamic";

const ADAPTER_NOTES: Record<string, { works: string; notVerified: string }> = {
  csv: {
    works: "Parser and exporter implemented in-repo.",
    notVerified: "Not wired to a scheduled import, and no municipality-specific column mapping has been validated.",
  },
  local_storage: {
    works: "Private filesystem adapter exercised by the seed and document pipeline.",
    notVerified: "Single-node only; no replication or off-host backup.",
  },
  s3: {
    works: "SigV4 signing and adapter implemented.",
    notVerified: "Never executed against MinIO, AWS, or R2 in this build.",
  },
  socrata: {
    works: "Read adapter implemented with paging and app-token support.",
    notVerified: "No live municipal dataset has been queried; field mapping is unvalidated.",
  },
  arcgis: {
    works: "Geocode and parcel lookup adapter implemented.",
    notVerified: "No authorised ArcGIS service has been called; licensing and attribution must be confirmed per deployment.",
  },
  accela: {
    works: "Configuration surface and provider identity only.",
    notVerified: "Construct API calls, auth, and record mapping are not implemented.",
  },
  opengov: {
    works: "Configuration surface and provider identity only.",
    notVerified: "OpenGov API calls and record mapping are not implemented.",
  },
  smtp: {
    works: "Email templates and a console adapter that writes to data/outbox.",
    notVerified: "No SMTP server is configured; nothing is sent externally.",
  },
};

export default async function IntegrationsPage() {
  const session = await requirePermission("integrations.manage");
  const municipalityId = session.municipalityId ?? "";

  const ai = getAiProvider().info();
  let storageDriver = "unknown";
  try {
    storageDriver = getStorage().driver;
  } catch {
    storageDriver = "not configured";
  }
  const email = getEmailAdapter();

  const connections = all<{
    id: string;
    provider: string;
    name: string;
    status: string;
    health: string;
    last_sync_at: string | null;
  }>(
    `SELECT id, provider, name, status, health, last_sync_at FROM integration_connections
     WHERE municipality_id = ? ORDER BY provider`,
    [municipalityId],
  );

  const syncJobs = all<{
    id: string;
    provider: string;
    direction: string;
    status: string;
    started_at: string | null;
    finished_at: string | null;
    stats_json: string | null;
    error: string | null;
  }>(
    `SELECT j.id, c.provider, j.direction, j.status, j.started_at, j.finished_at, j.stats_json, j.error
     FROM integration_sync_jobs j JOIN integration_connections c ON c.id = j.integration_id
     WHERE c.municipality_id = ? ORDER BY j.created_at DESC LIMIT 20`,
    [municipalityId],
  );

  const settings = one<{ ai_external_processing: number; ai_provider: string }>(
    "SELECT ai_external_processing, ai_provider FROM tenant_settings WHERE municipality_id = ?",
    [municipalityId],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Integrations"
        description="Adapters that connect CivicLayer to existing municipal systems, with an explicit statement of what has actually been exercised."
        actions={
          <>
            <Badge tone="success" dot>{storageDriver} storage</Badge>
            <Badge tone="neutral">{email.driver} email</Badge>
          </>
        }
      />

      <DemoNotice>
        This page reports implementation state, not a support commitment. No external municipal system is connected in
        this demonstration, and no credentials are configured.
      </DemoNotice>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>AI provider</CardTitle>
            <Badge tone={ai.mode === "local" ? "brand" : "warning"}>{ai.mode === "local" ? "Local" : "External"}</Badge>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-ink-muted">
            <p><span className="text-ink-subtle">Provider:</span> {ai.provider}</p>
            <p><span className="text-ink-subtle">Text model:</span> {ai.textModel}</p>
            <p><span className="text-ink-subtle">Embeddings:</span> {ai.embeddingModel}</p>
            <p><span className="text-ink-subtle">Vision:</span> {ai.capabilities.vision ? "available" : "not available"}</p>
            <p>
              <span className="text-ink-subtle">External document processing:</span>{" "}
              {ai.externalProcessingEnabled && settings?.ai_external_processing
                ? "authorised by this tenant"
                : "disabled"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Document storage</CardTitle>
            <Badge tone={storageDriver === "local" ? "brand" : "warning"}>{storageDriver}</Badge>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-ink-muted">
            <p>Files are private. Downloads use short-lived signed URLs; storage keys are validated against traversal.</p>
            <p>Every version stores a SHA-256 checksum and is never overwritten. Deletion is soft and respects legal holds.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Email delivery</CardTitle>
            <Badge tone="neutral">{email.driver}</Badge>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs text-ink-muted">
            <p>In-app notifications are created synchronously. Email is a separate adapter.</p>
            <p>
              {email.driver === "console"
                ? "The console adapter writes messages to data/outbox instead of sending them."
                : "SMTP is configured but has not been verified against a live mail server."}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Adapter catalogue</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              “Implemented · not verified” means code exists but was never run against the vendor&apos;s service.
            </p>
          </div>
          <Plug className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">Integration adapters with state, credentials requirement, and verification notes</caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Provider</th>
                <th scope="col" className="h-9 px-3 font-medium">Kind</th>
                <th scope="col" className="h-9 px-3 font-medium">State</th>
                <th scope="col" className="h-9 px-3 font-medium">Credentials</th>
                <th scope="col" className="h-9 px-3 font-medium">What is real</th>
                <th scope="col" className="h-9 px-3 font-medium">Not verified</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {INTEGRATION_CATALOG.map((entry) => {
                const notes = ADAPTER_NOTES[entry.provider];
                return (
                  <tr key={entry.provider} className="align-top hover:bg-surface-2/50">
                    <td className="px-3 py-3">
                      <p className="font-medium text-ink">{entry.name}</p>
                      <p className="mt-0.5 max-w-xs text-2xs leading-relaxed text-ink-muted">{entry.description}</p>
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted">{humanize(entry.kind)}</td>
                    <td className="px-3 py-3"><IntegrationStatus status={entry.status} /></td>
                    <td className="px-3 py-3 text-xs text-ink-muted">
                      {entry.requiresCredentials ? "Required" : "None"}
                    </td>
                    <td className="max-w-xs px-3 py-3 text-2xs leading-relaxed text-ink-muted">
                      {notes?.works ?? "—"}
                    </td>
                    <td className="max-w-xs px-3 py-3 text-2xs leading-relaxed text-ink-subtle">
                      {notes?.notVerified ?? "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Configured connections</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Tenant-scoped connections and health.</p>
            </div>
          </CardHeader>
          <TableWrap>
            <table className="w-full border-collapse text-left text-[13px]">
              <caption className="sr-only">Configured integration connections</caption>
              <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                <tr>
                  <th scope="col" className="h-9 px-3 font-medium">Connection</th>
                  <th scope="col" className="h-9 px-3 font-medium">Status</th>
                  <th scope="col" className="h-9 px-3 font-medium">Health</th>
                  <th scope="col" className="h-9 px-3 font-medium">Last sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {connections.length === 0 ? (
                  <TableEmptyRow colSpan={4} message="No external connections are configured in this demonstration." />
                ) : (
                  connections.map((connection) => (
                    <tr key={connection.id}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-ink">{connection.name}</p>
                        <p className="text-2xs text-ink-subtle">{connection.provider}</p>
                      </td>
                      <td className="px-3 py-2.5"><IntegrationStatus status={connection.status} /></td>
                      <td className="px-3 py-2.5 text-xs text-ink-muted">{humanize(connection.health)}</td>
                      <td className="px-3 py-2.5 text-xs text-ink-muted">
                        {connection.last_sync_at ? relativeTime(connection.last_sync_at) : "Never"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </TableWrap>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Recent sync jobs</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Idempotent jobs with stored statistics and errors.</p>
            </div>
          </CardHeader>
          <TableWrap>
            <table className="w-full border-collapse text-left text-[13px]">
              <caption className="sr-only">Recent integration synchronisation jobs</caption>
              <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                <tr>
                  <th scope="col" className="h-9 px-3 font-medium">Provider</th>
                  <th scope="col" className="h-9 px-3 font-medium">Direction</th>
                  <th scope="col" className="h-9 px-3 font-medium">Status</th>
                  <th scope="col" className="h-9 px-3 font-medium">Finished</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {syncJobs.length === 0 ? (
                  <TableEmptyRow colSpan={4} message="No sync jobs have run." />
                ) : (
                  syncJobs.map((job) => {
                    const stats = parseJson<Record<string, unknown>>(job.stats_json, {});
                    return (
                      <tr key={job.id} className="align-top">
                        <td className="px-3 py-2.5 font-medium text-ink">{job.provider}</td>
                        <td className="px-3 py-2.5 text-xs text-ink-muted">{humanize(job.direction)}</td>
                        <td className="px-3 py-2.5">
                          <IntegrationStatus status={job.status} />
                          {job.error ? <p className="mt-1 max-w-[180px] text-2xs text-danger">{job.error}</p> : null}
                        </td>
                        <td className="px-3 py-2.5 text-xs text-ink-muted">
                          {job.finished_at ? formatDateTime(job.finished_at) : "—"}
                          {Object.keys(stats).length > 0 ? (
                            <span className="block text-2xs text-ink-subtle">{Object.entries(stats).map(([key, value]) => `${key}: ${String(value)}`).join(", ")}</span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      </div>

      <InfoNote>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Credential handling
        </span>
        <p className="mt-1">
          Stored integration credentials are encrypted with AES-256-GCM using a key derived from the application secret.
          In production this must move to a managed KMS key. No live webhook has been received, and webhook signature
          verification has not been exercised end to end.
        </p>
      </InfoNote>
    </div>
  );
}
