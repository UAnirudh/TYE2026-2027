import { z } from "zod";
import { all, nowIso, run, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, readJson } from "@/lib/api";
import { apiSession } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

export const GET = apiHandler(async (request, { params }) => {
  const session = await apiSession();
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  const visibility = session.role === "applicant" ? "applicant" : null;
  const messages = all<{
    id: string;
    author_user_id: string;
    author_name: string | null;
    visibility: string;
    body: string;
    created_at: string;
  }>(
    `SELECT m.id, m.author_user_id, u.name AS author_name, m.visibility, m.body, m.created_at
     FROM messages m LEFT JOIN users u ON u.id = m.author_user_id
     WHERE m.permit_id = ? ${visibility ? "AND m.visibility = 'applicant'" : ""}
     ORDER BY m.created_at ASC`,
    [permit.id],
  );
  return json({ messages });
});

const schema = z.object({
  body: z.string().trim().min(2).max(5000),
  visibility: z.enum(["internal", "applicant"]).default("applicant"),
});

export const POST = apiHandler(async (request, { params }) => {
  await assertSameOrigin();
  const session = await apiSession();
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit);
  const body = await readJson(request, schema);
  const visibility = body.visibility ?? "applicant";
  if (session.role === "applicant" && visibility === "internal") {
    throw new ApiError(403, "forbidden", "Applicants cannot write internal notes.");
  }
  const messageId = uid("msg");
  const now = nowIso();
  run(
    "INSERT INTO messages (id, permit_id, author_user_id, visibility, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    [messageId, permit.id, session.user.id, visibility, body.body, now],
  );
  run("UPDATE permits SET updated_at = ? WHERE id = ?", [now, permit.id]);

  if (visibility === "applicant" && permit.applicant_user_id && permit.applicant_user_id !== session.user.id) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: permit.municipality_id,
      kind: "info",
      title: `New message about ${permit.permit_number}`,
      body: body.body.slice(0, 140),
      link: `/portal/applications/${permit.id}/messages`,
    });
  }
  if (visibility === "applicant" && session.role === "applicant" && permit.assigned_reviewer_id) {
    notify({
      userId: permit.assigned_reviewer_id,
      municipalityId: permit.municipality_id,
      kind: "info",
      title: `Applicant message on ${permit.permit_number}`,
      body: body.body.slice(0, 140),
      link: `/staff/permits/${permit.id}`,
    });
  }

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: visibility === "internal" ? "message.internal_note" : "message.sent",
    entityType: "permit",
    entityId: permit.id,
    metadata: { messageId },
  });

  return json({ ok: true, messageId }, { status: 201 });
});
