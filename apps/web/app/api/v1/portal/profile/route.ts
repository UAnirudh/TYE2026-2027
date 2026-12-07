import { z } from "zod";
import { nowIso, one, run, uid } from "@civiclayer/database";
import { ApiError, apiHandler, apiSession, assertSameOrigin, json, readJson } from "@/lib/api";

export const runtime = "nodejs";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(40).nullable().optional(),
  company: z.string().trim().max(160).nullable().optional(),
});

export const PATCH = apiHandler(async (request) => {
  await assertSameOrigin();
  const session = await apiSession();
  if (session.role !== "applicant") throw new ApiError(403, "forbidden", "This profile is for applicant accounts.");
  const body = await readJson(request, schema);
  const now = nowIso();
  run("UPDATE users SET name = ? WHERE id = ?", [body.name, session.user.id]);
  const existing = one<{ id: string }>("SELECT id FROM applicant_profiles WHERE user_id = ?", [session.user.id]);
  if (existing) {
    run("UPDATE applicant_profiles SET phone = ?, company = ?, updated_at = ? WHERE user_id = ?", [
      body.phone || null,
      body.company || null,
      now,
      session.user.id,
    ]);
  } else {
    run(
      "INSERT INTO applicant_profiles (id, user_id, phone, company, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      [uid("apr"), session.user.id, body.phone || null, body.company || null, now, now],
    );
  }
  return json({ ok: true });
});
