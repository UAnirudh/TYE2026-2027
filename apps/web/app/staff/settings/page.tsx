import type { Metadata } from "next";
import Link from "next/link";
import { Database, KeyRound, Lock, Settings as SettingsIcon, ShieldCheck } from "lucide-react";
import { all, count, one } from "@civiclayer/database";
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  formatNumber,
  type Permission,
  type Role,
} from "@civiclayer/contracts";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader, TableWrap, cn } from "@civiclayer/ui";
import { requirePermission } from "@/lib/auth";
import { DemoNotice, InfoNote, KeyValue, TableEmptyRow } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

const TENANT_ROLES: Role[] = [
  "municipality_admin",
  "department_manager",
  "permit_technician",
  "plan_reviewer",
  "inspector",
  "auditor",
  "applicant",
];

const PERMISSION_GROUPS: { label: string; description: string; permissions: Permission[] }[] = [
  {
    label: "Applications",
    description: "Read, create, assign, and change the lifecycle state of applications.",
    permissions: ["permit.read.all", "permit.create", "permit.assign", "permit.transition"],
  },
  {
    label: "Decisions",
    description: "Issue, deny, or close a permit. Legally significant and always human.",
    permissions: ["permit.issue", "permit.deny", "permit.close"],
  },
  {
    label: "AI review",
    description: "Run review pipelines and record a disposition on a finding.",
    permissions: ["review.run", "finding.disposition"],
  },
  {
    label: "Corrections",
    description: "Create and send correction notices, or resolve items.",
    permissions: ["correction.create", "correction.send", "correction.resolve"],
  },
  {
    label: "Documents",
    description: "Read private files and upload new versions.",
    permissions: ["document.read", "document.upload"],
  },
  {
    label: "Inspections",
    description: "Schedule inspections and record official results.",
    permissions: ["inspection.schedule", "inspection.record"],
  },
  {
    label: "Configuration",
    description: "Change permit types, regulations, workflows, or integrations.",
    permissions: ["settings.manage", "regulation.manage", "workflow.publish", "integrations.manage"],
  },
  {
    label: "Oversight",
    description: "Read analytics across the municipality and the audit trail.",
    permissions: ["analytics.read.all", "audit.read"],
  },
];

function roleCoverage(role: Role, permissions: Permission[]): "all" | "some" | "none" {
  const granted = ROLE_PERMISSIONS[role];
  const held = permissions.filter((permission) => granted.includes(permission)).length;
  if (held === 0) return "none";
  return held === permissions.length ? "all" : "some";
}

export default async function SettingsPage() {
  const session = await requirePermission("settings.manage");
  const municipalityId = session.municipalityId ?? "";

  const municipality = one<{
    name: string;
    slug: string;
    state: string;
    jurisdiction_code: string | null;
    timezone: string;
    population: number | null;
    data_notice: string | null;
  }>(
    "SELECT name, slug, state, jurisdiction_code, timezone, population, data_notice FROM municipalities WHERE id = ?",
    [municipalityId],
  );

  const settings = one<{
    ai_external_processing: number;
    ai_provider: string;
    retention_years: number;
    legal_hold: number;
    public_portal_enabled: number;
    require_human_approval: number;
    notification_email: number;
    updated_at: string;
  }>(
    `SELECT ai_external_processing, ai_provider, retention_years, legal_hold, public_portal_enabled,
            require_human_approval, notification_email, updated_at
     FROM tenant_settings WHERE municipality_id = ?`,
    [municipalityId],
  );

  const flags = all<{ key: string; name: string; description: string | null; default_enabled: number }>(
    "SELECT key, name, description, default_enabled FROM feature_flags ORDER BY key",
  );

  const users = count("SELECT COUNT(*) AS c FROM memberships WHERE municipality_id = ? AND status = 'active'", [
    municipalityId,
  ]);
  const documents = count(
    `SELECT COUNT(*) AS c FROM documents d WHERE d.municipality_id = ? AND d.deleted_at IS NULL`,
    [municipalityId],
  );
  const bytes = one<{ total: number | null }>(
    `SELECT SUM(v.size_bytes) AS total FROM document_versions v JOIN documents d ON d.id = v.document_id
     WHERE d.municipality_id = ? AND d.deleted_at IS NULL`,
    [municipalityId],
  )?.total;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description="Tenant configuration, data-handling policy, and the role matrix enforced by server handlers."
        actions={
          <>
            <Badge tone="neutral">{users} active members</Badge>
            <Badge tone="brand">{formatNumber(documents)} documents</Badge>
          </>
        }
      />

      <DemoNotice>{municipality?.data_notice ?? undefined}</DemoNotice>

      <InfoNote>
        This screen is read-only in the demonstration build. Editing policy, members, or retention requires an audited
        configuration API; the controls below deliberately do not pretend to save.
      </InfoNote>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Municipality</CardTitle>
            <SettingsIcon className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent>
            <dl>
              <KeyValue label="Name">{municipality?.name ?? "—"}</KeyValue>
              <KeyValue label="Slug">
                <code className="font-mono text-[11px]">{municipality?.slug ?? "—"}</code>
              </KeyValue>
              <KeyValue label="State">{municipality?.state ?? "—"}</KeyValue>
              <KeyValue label="Jurisdiction code">
                <code className="font-mono text-[11px]">{municipality?.jurisdiction_code ?? "—"}</code>
              </KeyValue>
              <KeyValue label="Timezone">{municipality?.timezone ?? "—"}</KeyValue>
              <KeyValue label="Population">{municipality?.population ? formatNumber(municipality.population) : "—"}</KeyValue>
              <KeyValue label="Storage in use">
                {bytes ? `${(Number(bytes) / (1024 * 1024)).toFixed(1)} MB` : "—"}
              </KeyValue>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Data handling</CardTitle>
            <Lock className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent>
            <dl>
              <KeyValue label="External AI processing">
                {settings?.ai_external_processing ? (
                  <span className="text-warning">Authorised</span>
                ) : (
                  <span className="text-success">Disabled</span>
                )}
              </KeyValue>
              <KeyValue label="AI provider mode">{settings?.ai_provider ?? "local"}</KeyValue>
              <KeyValue label="Retention period">{settings?.retention_years ?? 7} years</KeyValue>
              <KeyValue label="Legal hold">
                {settings?.legal_hold ? <span className="text-warning">Active</span> : "Not active"}
              </KeyValue>
              <KeyValue label="Public portal">
                {settings?.public_portal_enabled ? "Enabled" : "Disabled"}
              </KeyValue>
              <KeyValue label="Human approval required">
                {settings?.require_human_approval ? (
                  <span className="text-success">Always</span>
                ) : (
                  <span className="text-danger">Not enforced</span>
                )}
              </KeyValue>
              <KeyValue label="Email notifications">
                {settings?.notification_email ? "In-app + queued email" : "In-app only"}
              </KeyValue>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Security posture</CardTitle>
            <ShieldCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs leading-relaxed text-ink-muted">
            <p className="flex items-start gap-2">
              <KeyRound className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
              Passwords use scrypt. Sessions are opaque, HTTP-only, same-site cookies; the tenant and role come from the
              membership row, never from a request parameter.
            </p>
            <p className="flex items-start gap-2">
              <Database className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
              Every operational query is scoped by municipality. Cross-tenant reads return 404, not a permission error,
              so record existence is not disclosed.
            </p>
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
              Sensitive mutations check Origin, and sign-in, search, assistant, and export endpoints are rate-limited.
              Changes are recorded in the hash-chained{" "}
              <Link href="/staff/audit" className="text-brand hover:underline">
                audit log
              </Link>
              .
            </p>
            <p className="border-t border-line pt-2 text-2xs text-ink-subtle">
              No SOC 2, FedRAMP, or StateRAMP certification is claimed. A production pilot requires an independent
              security review.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Role permissions</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              ✓ means every permission in the group; ◐ means some; – means none. Enforced in server code, not by
              hiding buttons.
            </p>
          </div>
          <Badge tone="neutral">8 permission groups</Badge>
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">Role permission matrix by capability group</caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Capability</th>
                {TENANT_ROLES.map((role) => (
                  <th key={role} scope="col" className="h-9 whitespace-nowrap px-2 text-center font-medium">
                    {ROLE_LABELS[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {PERMISSION_GROUPS.map((group) => (
                <tr key={group.label} className="hover:bg-surface-2/50">
                  <th scope="row" className="px-3 py-2.5 text-left font-medium text-ink">
                    {group.label}
                    <p className="mt-0.5 max-w-xs text-2xs font-normal text-ink-subtle">{group.description}</p>
                  </th>
                  {TENANT_ROLES.map((role) => {
                    const coverage = roleCoverage(role, group.permissions);
                    return (
                      <td key={role} className="px-2 py-2.5 text-center">
                        <span
                          className={cn(
                            "inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold",
                            coverage === "all" && "bg-success-soft text-success",
                            coverage === "some" && "bg-warning-soft text-warning",
                            coverage === "none" && "bg-surface-2 text-ink-subtle",
                          )}
                          title={group.permissions.join(", ")}
                        >
                          <span aria-hidden>{coverage === "all" ? "✓" : coverage === "some" ? "◐" : "–"}</span>
                          <span className="sr-only">
                            {coverage === "all" ? "Full access" : coverage === "some" ? "Partial access" : "No access"}
                          </span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Roles</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">What each role is for, in plain language.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {TENANT_ROLES.map((role) => (
              <div key={role} className="border-b border-line/60 pb-2.5 last:border-0 last:pb-0">
                <p className="text-xs font-semibold text-ink">{ROLE_LABELS[role]}</p>
                <p className="mt-0.5 text-2xs leading-relaxed text-ink-muted">{ROLE_DESCRIPTIONS[role]}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Feature flags</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">
                Unimplemented modules are switched off and labelled, never shown as working.
              </p>
            </div>
          </CardHeader>
          <TableWrap>
            <table className="w-full border-collapse text-left text-[13px]">
              <caption className="sr-only">Feature flags and their default state</caption>
              <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                <tr>
                  <th scope="col" className="h-9 px-3 font-medium">Module</th>
                  <th scope="col" className="h-9 px-3 font-medium">State</th>
                  <th scope="col" className="h-9 px-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {flags.length === 0 ? (
                  <TableEmptyRow colSpan={3} message="No feature flags defined." />
                ) : (
                  flags.map((flag) => (
                    <tr key={flag.key} className="align-top">
                      <td className="px-3 py-2.5 font-medium text-ink">{flag.name}</td>
                      <td className="px-3 py-2.5">
                        <Badge tone={flag.default_enabled ? "success" : "neutral"} size="sm">
                          {flag.default_enabled ? "Enabled" : "Off"}
                        </Badge>
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-2xs leading-relaxed text-ink-muted">
                        {flag.description ?? "—"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </TableWrap>
          <div className="border-t border-line px-4 py-3 text-2xs text-ink-subtle">
            Flags are global defaults in this build. Per-organisation overrides are stored but not editable here.
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Not implemented</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Configuration surfaces that do not exist yet.</p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
          <p>• Member invitations, SSO/SAML, and SCIM provisioning.</p>
          <p>• Per-department SLA and fee editing (data exists; no write API).</p>
          <p>• Backup, restore, and retention-job controls.</p>
          <p>• Custom domains and public-facing portal branding.</p>
          <p>• Tenant-managed API keys and webhook subscriptions.</p>
          <p>• Data export and legal-hold attestations.</p>
        </CardContent>
      </Card>
    </div>
  );
}
