import { z } from "zod";
import { nowIso, one, run, uid } from "@civiclayer/database";
import { appendAuditEvent } from "@civiclayer/database";
import { executeWorkflow } from "@civiclayer/workflow-engine";
import { ApiError, apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { workflowGraphSchema } from "@/components/workflow/graph-schema";

export const runtime = "nodejs";

const schema = z.object({
  graph: workflowGraphSchema,
  facts: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

/**
 * Deterministic dry run. Waits are simulated so the graph can be walked end to
 * end, but human-approval nodes have no actor and therefore still pause. No
 * permit record is touched; the execution log is stored for traceability.
 */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  // Test runs are an authoring action: they write an execution log and audit
  // event, so read-only roles (auditors) must not trigger them.
  const session = await requireApiPermission("workflow.manage");
  const municipalityId = session.municipalityId;
  if (!municipalityId) throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");

  const definition = one<{ id: string; current_version_id: string | null }>(
    "SELECT id, current_version_id FROM workflow_definitions WHERE id = ? AND municipality_id = ?",
    [params.id, municipalityId],
  );
  if (!definition) throw new ApiError(404, "workflow_not_found", "That workflow does not exist in this municipality.");

  const body = await readJson(request, schema);
  const startedAt = nowIso();
  const result = await executeWorkflow(body.graph, {
    facts: body.facts ?? {
      "findings.confirmed": 0,
      "findings.pending": 0,
      "documents.complete": true,
      "application.valuation": 250000,
    },
    permit: { id: "test-run", number: "TEST-RUN", status: "SUBMITTED", valuationCents: 25_000_000 },
    simulate: true,
  });

  let persisted = false;
  const runId = uid("wfx");
  if (definition.current_version_id) {
    run(
      `INSERT INTO workflow_executions (id, municipality_id, workflow_version_id, permit_id, status, started_at, finished_at, log_json, error, actor_user_id)
       VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      [
        runId,
        municipalityId,
        definition.current_version_id,
        `test_${result.status}`,
        startedAt,
        nowIso(),
        JSON.stringify(result.log),
        result.error ?? null,
        session.user.id,
      ],
    );
    persisted = true;
  }

  appendAuditEvent({
    municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "workflow.test_run",
    entityType: "workflow_definition",
    entityId: definition.id,
    metadata: { status: result.status, steps: result.log.length, persisted },
  });

  return json({ ...result, persisted, runId: persisted ? runId : undefined });
});
