import { z } from "zod";
import { one } from "@civiclayer/database";
import { validateGraph } from "@civiclayer/workflow-engine";
import { ApiError, apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { workflowGraphSchema } from "@/components/workflow/graph-schema";

export const runtime = "nodejs";

const schema = z.object({ graph: workflowGraphSchema });

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("workflow.read");
  const definition = one<{ id: string }>(
    "SELECT id FROM workflow_definitions WHERE id = ? AND municipality_id = ?",
    [params.id, session.municipalityId ?? ""],
  );
  if (!definition) throw new ApiError(404, "workflow_not_found", "That workflow does not exist in this municipality.");
  const body = await readJson(request, schema);
  const validation = validateGraph(body.graph);
  return json({ validation });
});
