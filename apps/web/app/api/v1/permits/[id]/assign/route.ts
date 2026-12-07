import { z } from "zod";
import { apiHandler, json, readJson } from "@/lib/api";
import { apiSession, assertSameOrigin, rateLimitRequest } from "@/lib/api";
import { assignPermit } from "@/lib/permits";

export const runtime = "nodejs";

const schema = z.object({ reviewerId: z.string().nullable(), departmentId: z.string().nullable().optional(), note: z.string().max(500).optional() });

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  await rateLimitRequest("permits:assign", 60, 60_000);
  const body = await readJson(request, schema);
  await assignPermit({
    permitId: params.id,
    reviewerId: body.reviewerId,
    departmentId: body.departmentId ?? null,
    note: body.note,
    session,
  });
  return json({ ok: true });
});
