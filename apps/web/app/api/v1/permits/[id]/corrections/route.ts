import { z } from "zod";
import { apiHandler, assertSameOrigin, json, readJson, requireApiPermission } from "@/lib/api";
import { createCorrectionNotice } from "@/lib/review-workflow";

export const runtime = "nodejs";

const schema = z.object({
  findingIds: z.array(z.string().min(3)).min(1).max(30),
  summary: z.string().trim().min(10).max(4000),
  dueInDays: z.number().int().min(3).max(60).default(14),
});

/**
 * Build a correction notice from findings the reviewer has already confirmed.
 * AI output cannot be sent directly: every item must reference a human-reviewed
 * disposition, and only actionable outcomes (potential noncompliance or missing
 * information) may become applicant work.
 */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await requireApiPermission("correction.create");
  const body = await readJson(request, schema);
  const result = await createCorrectionNotice({
    session,
    permitId: params.id,
    findingIds: body.findingIds,
    summary: body.summary,
    dueInDays: body.dueInDays ?? 14,
  });
  return json({ ok: true, ...result }, { status: 201 });
});
