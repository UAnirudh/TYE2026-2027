import { z } from "zod";
import { apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { resolveCorrectionItem } from "@/lib/review-workflow";

export const runtime = "nodejs";

const schema = z.object({
  note: z.string().trim().min(5, "Record what you verified.").max(2000),
});

/**
 * A reviewer accepts an applicant's correction response for one item. This is
 * administrative verification, not a legal decision, and it never changes the
 * permit status. A notice is only marked resolved when every item is resolved.
 */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("correction.resolve");
  const body = await readJson(request, schema);
  const result = await resolveCorrectionItem({ session, itemId: params.id, note: body.note });
  return json({ ok: true, ...result });
});
