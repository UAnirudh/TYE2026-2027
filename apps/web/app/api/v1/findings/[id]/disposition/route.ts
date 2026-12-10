import { z } from "zod";
import { apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { disposeFinding } from "@/lib/review-workflow";

export const runtime = "nodejs";

const schema = z.object({
  disposition: z.enum(["confirmed", "modified", "dismissed", "additional_information_required"]),
  reasoning: z.string().trim().min(5, "Record why you reached this decision.").max(4000),
});

/**
 * A reviewer disposition is a human decision about an AI recommendation. It is
 * recorded immutably in reviewer_decisions and does not itself close a permit.
 */
export const PATCH = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("finding.disposition");
  const body = await readJson(request, schema);
  const result = await disposeFinding({
    session,
    findingId: params.id,
    disposition: body.disposition,
    reasoning: body.reasoning,
  });
  return json({ ok: true, ...result });
});
