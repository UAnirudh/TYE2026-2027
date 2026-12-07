import { z } from "zod";
import { nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent } from "@civiclayer/database";
import { validateGraph } from "@civiclayer/workflow-engine";
import { ApiError, apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { workflowGraphSchema } from "@/components/workflow/graph-schema";

export const runtime = "nodejs";

const schema = z.object({ graph: workflowGraphSchema });

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("workflow.publish");
  const municipalityId = session.municipalityId;
  if (!municipalityId) throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");

  const definition = one<{ id: string }>(
    "SELECT id FROM workflow_definitions WHERE id = ? AND municipality_id = ?",
    [params.id, municipalityId],
  );
  if (!definition) throw new ApiError(404, "workflow_not_found", "That workflow does not exist in this municipality.");

  const body = await readJson(request, schema);
  const validation = validateGraph(body.graph);

  if (!validation.valid) {
    throw new ApiError(422, "workflow_invalid", "This workflow has blocking validation errors and cannot be published.", {
      issues: validation.issues,
    });
  }
  if (validation.summary.approvals === 0) {
    throw new ApiError(
      422,
      "human_approval_required",
      "A workflow must contain at least one human approval node. CivicLayer will not publish a path that could decide a permit without a person.",
    );
  }

  const now = nowIso();
  const max = one<{ v: number }>(
    "SELECT COALESCE(MAX(version_no), 0) AS v FROM workflow_versions WHERE definition_id = ?",
    [definition.id],
  )?.v ?? 0;
  const versionNo = max + 1;
  const versionId = uid("wfv");

  tx(() => {
    run("UPDATE workflow_versions SET status = 'superseded' WHERE definition_id = ? AND status = 'published'", [
      definition.id,
    ]);
    run(
      `INSERT INTO workflow_versions (id, definition_id, version_no, graph_json, status, validation_json, created_by, created_at, published_at)
       VALUES (?, ?, ?, ?, 'published', ?, ?, ?, ?)`,
      [
        versionId,
        definition.id,
        versionNo,
        JSON.stringify(body.graph),
        JSON.stringify(validation),
        session.user.id,
        now,
        now,
      ],
    );
    run("UPDATE workflow_definitions SET current_version_id = ?, status = 'published', updated_at = ? WHERE id = ?", [
      versionId,
      now,
      definition.id,
    ]);
  });

  appendAuditEvent({
    municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "workflow.published",
    entityType: "workflow_definition",
    entityId: definition.id,
    metadata: {
      versionNo,
      versionId,
      nodes: validation.summary.nodes,
      edges: validation.summary.edges,
      approvals: validation.summary.approvals,
      warnings: validation.warnings.map((warning) => warning.code),
    },
  });

  return json({ ok: true, versionNo, versionId, validation });
});
