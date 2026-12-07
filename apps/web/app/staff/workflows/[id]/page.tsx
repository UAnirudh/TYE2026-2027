import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { all, one, parseJson } from "@civiclayer/database";
import { can } from "@civiclayer/auth";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@civiclayer/ui";
import { formatDate, formatDateTime } from "@civiclayer/contracts";
import type { WorkflowGraph } from "@civiclayer/workflow-engine";
import { requirePermission } from "@/lib/auth";
import { WorkflowCanvas } from "@/components/workflow/workflow-canvas-loader";

export const dynamic = "force-dynamic";

interface Definition {
  id: string;
  name: string;
  description: string | null;
  status: string;
  current_version_id: string | null;
  updated_at: string;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const row = one<{ name: string }>("SELECT name FROM workflow_definitions WHERE id = ?", [id]);
  return { title: row?.name ?? "Workflow" };
}

export default async function WorkflowDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requirePermission("workflow.read");
  const municipalityId = session.municipalityId ?? "";
  const { id } = await params;

  const definition = one<Definition>(
    `SELECT id, name, description, status, current_version_id, updated_at
     FROM workflow_definitions WHERE id = ? AND municipality_id = ?`,
    [id, municipalityId],
  );
  if (!definition) notFound();

  const version = definition.current_version_id
    ? one<{ id: string; version_no: number; graph_json: string; status: string; created_at: string }>(
        "SELECT id, version_no, graph_json, status, created_at FROM workflow_versions WHERE id = ?",
        [definition.current_version_id],
      )
    : null;

  const published = one<{ version_no: number }>(
    "SELECT MAX(version_no) AS version_no FROM workflow_versions WHERE definition_id = ? AND status = 'published'",
    [definition.id],
  );

  const graph = parseJson<WorkflowGraph>(version?.graph_json ?? null, { nodes: [], edges: [] });

  const runs = all<{
    id: string;
    status: string;
    started_at: string;
    finished_at: string | null;
    log_json: string | null;
    error: string | null;
    actor: string | null;
  }>(
    `SELECT e.id, e.status, e.started_at, e.finished_at, e.log_json, e.error, u.name AS actor
     FROM workflow_executions e
     LEFT JOIN users u ON u.id = e.actor_user_id
     WHERE e.municipality_id = ?
       AND e.workflow_version_id IN (SELECT id FROM workflow_versions WHERE definition_id = ?)
     ORDER BY e.started_at DESC LIMIT 6`,
    [municipalityId, definition.id],
  );

  const canManage = can(session.role, "workflow.manage");
  const canPublish = can(session.role, "workflow.publish");

  return (
    <div className="space-y-4">
      <WorkflowCanvas
        definitionId={definition.id}
        name={definition.name}
        description={definition.description}
        status={definition.status}
        initialGraph={graph}
        currentVersionNo={version?.version_no ?? 0}
        publishedVersionNo={published?.version_no ?? null}
        canManage={canManage}
        canPublish={canPublish}
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recent executions</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Test runs and real workflow executions for this definition. Test runs change no permit records.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {runs.length === 0 ? (
            <p className="text-xs text-ink-subtle">No executions recorded yet. Use “Test run” to walk the graph.</p>
          ) : (
            <ul className="divide-y divide-line">
              {runs.map((runRow) => {
                const log = parseJson<unknown[]>(runRow.log_json, []);
                return (
                  <li key={runRow.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 text-xs">
                        <Badge
                          tone={
                            runRow.status === "completed"
                              ? "success"
                              : runRow.status.startsWith("paused")
                                ? "warning"
                                : runRow.status.startsWith("test")
                                  ? "info"
                                  : "danger"
                          }
                          size="sm"
                        >
                          {runRow.status.replace(/_/g, " ")}
                        </Badge>
                        <span className="font-medium text-ink">{runRow.actor ?? "System"}</span>
                        <span className="text-ink-subtle">{formatDateTime(runRow.started_at)}</span>
                      </p>
                      <p className="mt-0.5 text-2xs text-ink-subtle">
                        {log.length} step{log.length === 1 ? "" : "s"}
                        {runRow.error ? ` · ${runRow.error}` : ""}
                      </p>
                    </div>
                    <span className="text-2xs text-ink-subtle">
                      {runRow.finished_at ? `finished ${formatDate(runRow.finished_at)}` : "not finished"}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 border-t border-line pt-2 text-2xs text-ink-subtle">
            Audit events for draft saves, publications, and test runs are appended to the municipality&apos;s
            tamper-evident log. <Link href="/staff/audit" className="text-brand hover:underline">Open audit log</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
