import { z } from "zod";
import { all, nowIso, one, run, uid } from "@civiclayer/database";
import { appendAuditEvent, parseJson } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { workflowGraphSchema } from "@/components/workflow/graph-schema";
import type { WorkflowGraph } from "@civiclayer/workflow-engine";

export const runtime = "nodejs";

interface DefinitionRow {
  id: string;
  municipality_id: string;
  name: string;
  description: string | null;
  status: string;
  current_version_id: string | null;
  updated_at: string;
}

function loadDefinition(id: string, municipalityId: string): DefinitionRow {
  const definition = one<DefinitionRow>(
    `SELECT id, municipality_id, name, description, status, current_version_id, updated_at
     FROM workflow_definitions WHERE id = ? AND municipality_id = ?`,
    [id, municipalityId],
  );
  if (!definition) throw new ApiError(404, "workflow_not_found", "That workflow does not exist in this municipality.");
  return definition;
}

export const GET = apiHandler(async (request, { params }) => {
  const session = await requireApiPermission("workflow.read");
  const definition = loadDefinition(params.id, session.municipalityId ?? "");
  const version = definition.current_version_id
    ? one<{ id: string; version_no: number; graph_json: string; status: string; validation_json: string | null }>(
        "SELECT id, version_no, graph_json, status, validation_json FROM workflow_versions WHERE id = ?",
        [definition.current_version_id],
      )
    : null;
  const history = all<{ id: string; version_no: number; status: string; created_at: string; published_at: string | null }>(
    "SELECT id, version_no, status, created_at, published_at FROM workflow_versions WHERE definition_id = ? ORDER BY version_no DESC LIMIT 10",
    [definition.id],
  );
  return json({
    definition,
    version,
    graph: parseJson<WorkflowGraph>(version?.graph_json ?? null, { nodes: [], edges: [] }),
    history,
  });
});

const saveSchema = z.object({ graph: workflowGraphSchema });

/** Save the canvas as a draft version. Published versions are never mutated. */
export const PATCH = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("workflow.manage");
  const municipalityId = session.municipalityId;
  if (!municipalityId) throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");
  const definition = loadDefinition(params.id, municipalityId);
  const body = await readJson(request, saveSchema);

  const current = definition.current_version_id
    ? one<{ id: string; status: string; version_no: number }>(
        "SELECT id, status, version_no FROM workflow_versions WHERE id = ?",
        [definition.current_version_id],
      )
    : null;

  const now = nowIso();
  let versionNo: number;

  if (current && current.status === "draft") {
    run("UPDATE workflow_versions SET graph_json = ?, validation_json = NULL WHERE id = ?", [
      JSON.stringify(body.graph),
      current.id,
    ]);
    versionNo = current.version_no;
  } else {
    const max = one<{ v: number }>(
      "SELECT COALESCE(MAX(version_no), 0) AS v FROM workflow_versions WHERE definition_id = ?",
      [definition.id],
    )?.v ?? 0;
    versionNo = max + 1;
    const versionId = uid("wfv");
    run(
      `INSERT INTO workflow_versions (id, definition_id, version_no, graph_json, status, validation_json, created_by, created_at)
       VALUES (?, ?, ?, ?, 'draft', NULL, ?, ?)`,
      [versionId, definition.id, versionNo, JSON.stringify(body.graph), session.user.id, now],
    );
    run("UPDATE workflow_definitions SET current_version_id = ?, status = 'draft', updated_at = ? WHERE id = ?", [
      versionId,
      now,
      definition.id,
    ]);
  }

  appendAuditEvent({
    municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "workflow.draft_saved",
    entityType: "workflow_definition",
    entityId: definition.id,
    metadata: { versionNo, nodes: body.graph.nodes.length, edges: body.graph.edges.length },
  });

  return json({ ok: true, versionNo, status: "draft" });
});
