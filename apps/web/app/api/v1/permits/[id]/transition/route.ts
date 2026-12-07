import { z } from "zod";
import { apiHandler, json, readJson } from "@/lib/api";
import { apiSession, assertSameOrigin, rateLimitRequest } from "@/lib/api";
import { transitionPermit } from "@/lib/permits";

export const runtime = "nodejs";

const schema = z.object({
  trigger: z.string().min(3).max(64),
  reason: z.string().max(2000).optional(),
  declaration: z
    .object({ text: z.string().min(20).max(4000), signatureName: z.string().min(2).max(120) })
    .optional(),
});

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("permits:transition", 60, 60_000);
  const body = await readJson(request, schema);
  const result = await transitionPermit({
    permitId: params.id,
    trigger: body.trigger,
    reason: body.reason,
    declaration: body.declaration,
    session,
  });
  return json({ ok: true, ...result });
});
