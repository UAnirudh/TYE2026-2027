import { z } from "zod";
import { apiHandler, apiSession, assertSameOrigin, json, readJson } from "@/lib/api";
import { respondToCorrection } from "@/lib/review-workflow";

export const runtime = "nodejs";

const schema = z.object({
  message: z.string().trim().min(10, "Describe what changed.").max(4000),
  documentVersionIds: z.array(z.string()).max(20).default([]),
});

/** Applicant response to a correction notice. New versions are linked, never hidden. */
export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  const body = await readJson(request, schema);
  const result = await respondToCorrection({
    session,
    noticeId: params.id,
    message: body.message,
    documentVersionIds: body.documentVersionIds ?? [],
  });
  return json({ ok: true, ...result }, { status: 201 });
});
