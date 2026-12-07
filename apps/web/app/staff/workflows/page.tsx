import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, GitBranch, ShieldCheck, Workflow } from "lucide-react";
import { all, parseJson } from "@civiclayer/database";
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
import { formatDate, relativeTime } from "@civiclayer/contracts";
import type { WorkflowGraph } from "@civiclayer/workflow-engine";
import { requirePermission } from "@/lib/auth";

export const metadata: Metadata = { title: "Workflow builder" };
export const dynamic = "force-dynamic";

interface Row {
  id: string;
  name: string;
  description: string | null;
  status: string;
  updated_at: string;
  version_no: number | null;
  graph_json: string | null;
  runs: number;
  published_version: number | null;
}

export default async function WorkflowsPage() {
  const session = await requirePermission("workflow.read");
  const municipalityId = session.municipalityId ?? "";
  const rows = all<Row>(
    `SELECT d.id, d.name, d.description, d.status, d.updated_at,
            v.version_no, v.graph_json, v.id AS version_id,
            (SELECT COUNT(*) FROM workflow_executions e JOIN workflow_versions ev ON ev.id = e.workflow_version_id WHERE ev.definition_id = d.id) AS runs,
            (SELECT MAX(pv.version_no) FROM workflow_versions pv WHERE pv.definition_id = d.id AND pv.status = 'published') AS published_version
     FROM workflow_definitions d
     LEFT JOIN workflow_versions v ON v.id = d.current_version_id
     WHERE d.municipality_id = ?
     ORDER BY d.updated_at DESC`,
    [municipalityId],
  );

  const parsed = rows.map((row) => {
    const graph = parseJson<WorkflowGraph>(row.graph_json, { nodes: [], edges: [] });
    return {
      ...row,
      nodes: graph.nodes.length,
      edges: graph.edges.length,
      approvals: graph.nodes.filter((node) => node.type === "human_approval").length,
      waits: graph.nodes.filter((node) => node.type === "wait_for_applicant").length,
    };
  });

  const published = parsed.filter((row) => row.status === "published").length;
  const drafts = parsed.filter((row) => row.status !== "published").length;
  const totalRuns = parsed.reduce((sum, row) => sum + Number(row.runs ?? 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workflow builder"
        description="Deterministic review workflows. Every published path must contain a human approval gate; loops must pass through a pause."
        actions={
          <Badge tone="info" dot>
            {parsed.length} workflow{parsed.length === 1 ? "" : "s"}
          </Badge>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 py-3.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-soft text-success">
              <ShieldCheck className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="text-2xs text-ink-subtle">Published</p>
              <p className="text-lg font-semibold leading-tight">{published}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-3.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-2 text-ink-muted">
              <Workflow className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="text-2xs text-ink-subtle">Draft revisions</p>
              <p className="text-lg font-semibold leading-tight">{drafts}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-3.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <GitBranch className="h-4 w-4" aria-hidden />
            </span>
            <div>
              <p className="text-2xs text-ink-subtle">Recorded executions</p>
              <p className="text-lg font-semibold leading-tight">{totalRuns}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Workflow definitions</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Each definition has immutable published versions. Editing creates a draft; publishing supersedes the
              previous published version.
            </p>
          </div>
        </CardHeader>
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Workflow</TH>
                <TH>Status</TH>
                <TH className="text-right">Version</TH>
                <TH className="text-right">Nodes</TH>
                <TH className="text-right">Approval gates</TH>
                <TH className="text-right">Executions</TH>
                <TH>Updated</TH>
                <TH><span className="sr-only">Open</span></TH>
              </TR>
            </THead>
            <TBody>
              {parsed.length === 0 ? (
                <TR>
                  <TD colSpan={8} className="py-10 text-center text-xs text-ink-subtle">
                    No workflows are configured for this municipality.
                  </TD>
                </TR>
              ) : (
                parsed.map((row) => (
                  <TR key={row.id}>
                    <TD>
                      <Link href={`/staff/workflows/${row.id}`} className="font-medium text-brand hover:underline">
                        {row.name}
                      </Link>
                                            {row.description ? (
                        <p className="mt-0.5 max-w-xl text-2xs leading-relaxed text-ink-subtle">{row.description}</p>
                      ) : null}
                    </TD>
                    <TD>
                      <Badge
                        tone={row.status === "published" ? "success" : row.status === "draft" ? "warning" : "neutral"}
                        size="sm"
                        dot
                      >
                        {row.status}
                      </Badge>
                    </TD>
                    <TD className="text-right text-xs tabular-nums">
                      v{row.version_no ?? "—"}
                      {row.published_version && row.published_version !== row.version_no ? (
                        <span className="block text-2xs text-ink-subtle">published v{row.published_version}</span>
                      ) : null}
                    </TD>
                    <TD className="text-right text-xs tabular-nums">{row.nodes}</TD>
                    <TD className="text-right text-xs tabular-nums">
                      <span className={row.approvals === 0 ? "font-medium text-danger" : "text-ink"}>
                        {row.approvals}
                      </span>
                    </TD>
                    <TD className="text-right text-xs tabular-nums">{row.runs}</TD>
                    <TD className="text-xs text-ink-muted">
                      <span title={formatDate(row.updated_at, { dateStyle: "medium", timeStyle: "short" })}>
                        {relativeTime(row.updated_at)}
                      </span>
                    </TD>
                    <TD className="text-right">
                      <Link
                        href={`/staff/workflows/${row.id}`}
                        className="inline-flex items-center gap-1 text-xs text-brand hover:underline"
                      >
                        Open <ArrowRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </TD>
                  </TR>
                ))
              )}
            </TBody>
          </Table>
        </TableWrap>
      </Card>

      <p className="text-2xs leading-relaxed text-ink-subtle">
        Workflow graphs are executed by the deterministic engine in <code className="font-mono">@civiclayer/workflow-engine</code>.
        AI agents are invoked only by configured nodes, and no agent can approve, deny, or issue a permit. This builder
        validates the same graph the engine runs; it is not a decorative editor.
      </p>
    </div>
  );
}
