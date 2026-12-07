import type { Metadata } from "next";
import { all } from "@civiclayer/database";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@civiclayer/ui";
import { formatDateTime, formatNumber } from "@civiclayer/contracts";
import { requirePermission } from "@/lib/auth";
import { AGENT_DEFINITIONS, AGENT_STAGE_LABELS } from "@/components/workflow/agent-definitions";

export const metadata: Metadata = { title: "AI agents" };
export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const session = await requirePermission("workflow.read");
  const municipalityId = session.municipalityId ?? "";

  const overrides = all<{
    agent_key: string;
    enabled: number;
    model: string | null;
    timeout_ms: number;
    max_cost_cents: number;
    version: number;
    updated_at: string;
  }>(
    `SELECT agent_key, enabled, model, timeout_ms, max_cost_cents, version, updated_at
     FROM agent_configurations WHERE municipality_id = ? ORDER BY agent_key`,
    [municipalityId],
  );
  const overrideByKey = new Map(overrides.map((row) => [row.agent_key, row]));

  const executions = all<{
    agent_key: string;
    total: number;
    succeeded: number;
    failed: number;
    last_run: string | null;
  }>(
    `SELECT agent_key, COUNT(*) AS total,
            SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
            SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
            MAX(started_at) AS last_run
     FROM agent_executions WHERE municipality_id = ? GROUP BY agent_key`,
    [municipalityId],
  );
  const executionByKey = new Map(executions.map((row) => [row.agent_key, row]));
  const totalRuns = executions.reduce((sum, row) => sum + Number(row.total ?? 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI agents"
        description="Nine agents with explicit contracts. Execution order is deterministic and configured by workflow nodes; there is no autonomous swarm."
        actions={<Badge tone="brand">{AGENT_DEFINITIONS.length} defined</Badge>}
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Recorded agent executions</p>
            <p className="metric text-lg font-semibold">{formatNumber(totalRuns)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Providers in use</p>
            <p className="metric text-lg font-semibold">Local deterministic</p>
            <p className="text-2xs text-ink-subtle">No external model is called by default</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Tenant overrides</p>
            <p className="metric text-lg font-semibold">{overrides.length}</p>
            <p className="text-2xs text-ink-subtle">Read-only in this demonstration</p>
          </CardContent>
        </Card>
      </div>

      <div className="rounded-card border border-line bg-surface-2/60 px-4 py-3 text-xs leading-relaxed text-ink-muted">
        <p className="font-medium text-ink">Model configuration is read-only in this demo.</p>
        <p className="mt-1">
          The definitions below are code contracts committed with the product. Per-tenant enablement, model, timeout and
          cost caps would live in <code className="font-mono text-[11px]">agent_configurations</code>; this instance
          shows the configured values but does not allow editing them, and never stores provider credentials in the
          browser. Local inference is the default so demonstration documents never leave the machine.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {AGENT_DEFINITIONS.map((agent, index) => {
          const Icon = agent.icon;
          const override = overrideByKey.get(agent.key);
          const stats = executionByKey.get(agent.key);
          const enabled = override ? Boolean(override.enabled) : true;
          return (
            <Card key={agent.key}>
              <CardHeader>
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <CardTitle className="flex flex-wrap items-center gap-1.5 text-[14px]">
                      <span className="text-2xs font-normal text-ink-subtle">{String(index + 1).padStart(2, "0")}</span>
                      {agent.name}
                      <Badge tone="neutral" size="sm">
                        {AGENT_STAGE_LABELS[agent.stage]}
                      </Badge>
                      <Badge tone={enabled ? "success" : "warning"} size="sm" dot>
                        {enabled ? "enabled" : "disabled"}
                      </Badge>
                    </CardTitle>
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{agent.summary}</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-2xs">
                <dl className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-ink-subtle">Input</dt>
                    <dd className="mt-0.5 break-words font-mono text-[11px] text-ink-muted">{agent.inputSchema}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase tracking-wide text-ink-subtle">Output</dt>
                    <dd className="mt-0.5 break-words font-mono text-[11px] text-ink-muted">{agent.outputSchema}</dd>
                  </div>
                </dl>

                <div>
                  <p className="font-semibold uppercase tracking-wide text-ink-subtle">Allowed tools</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {agent.tools.map((tool) => (
                      <span key={tool} className="rounded border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-line pt-2 sm:grid-cols-4">
                  <div>
                    <dt className="text-ink-subtle">Timeout</dt>
                    <dd className="tnum text-ink-muted">{Math.round((override?.timeout_ms ?? agent.timeoutMs) / 1000)}s</dd>
                  </div>
                  <div>
                    <dt className="text-ink-subtle">Cost cap</dt>
                    <dd className="tnum text-ink-muted">${((override?.max_cost_cents ?? agent.maxCostCents) / 100).toFixed(2)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-subtle">Version</dt>
                    <dd className="font-mono text-[10px] text-ink-muted">{agent.version}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-subtle">Runs</dt>
                    <dd className="tnum text-ink-muted">{stats ? `${stats.total}${stats.failed ? ` · ${stats.failed} failed` : ""}` : "0"}</dd>
                  </div>
                </dl>

                <div>
                  <p className="font-semibold uppercase tracking-wide text-ink-subtle">Model</p>
                  <p className="mt-0.5 text-ink-muted">{override?.model ?? agent.model}</p>
                  <p className="mt-0.5 text-ink-subtle">Retry: {agent.retry}</p>
                </div>

                <div>
                  <p className="font-semibold uppercase tracking-wide text-ink-subtle">Guardrails</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-relaxed text-ink-muted">
                    {agent.guardrails.map((guardrail) => (
                      <li key={guardrail}>{guardrail}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="font-semibold uppercase tracking-wide text-ink-subtle">Scoped permissions</p>
                  <p className="mt-0.5 font-mono text-[10px] leading-relaxed text-ink-muted">{agent.permissions.join(" · ")}</p>
                </div>

                {stats?.last_run ? (
                  <p className="text-2xs text-ink-subtle">Last execution {formatDateTime(stats.last_run)}</p>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recent agent activity</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Recorded per-agent runs. No execution is fabricated: an empty table means no agent run has been recorded.
            </p>
          </div>
        </CardHeader>
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Agent</TH>
                <TH className="text-right">Total</TH>
                <TH className="text-right">Succeeded</TH>
                <TH className="text-right">Failed</TH>
                <TH>Last run</TH>
              </TR>
            </THead>
            <TBody>
              {executions.length === 0 ? (
                <TR>
                  <TD colSpan={5} className="py-8 text-center text-xs text-ink-subtle">
                    No agent executions have been recorded for this municipality.
                  </TD>
                </TR>
              ) : (
                executions.map((row) => (
                  <TR key={row.agent_key}>
                    <TD className="font-mono text-[11px]">{row.agent_key}</TD>
                    <TD className="text-right text-xs tabular-nums">{row.total}</TD>
                    <TD className="text-right text-xs tabular-nums">{row.succeeded}</TD>
                    <TD className={`text-right text-xs tabular-nums ${Number(row.failed) > 0 ? "text-danger" : ""}`}>
                      {row.failed}
                    </TD>
                    <TD className="text-xs text-ink-muted">{row.last_run ? formatDateTime(row.last_run) : "—"}</TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </TableWrap>
      </Card>
    </div>
  );
}
