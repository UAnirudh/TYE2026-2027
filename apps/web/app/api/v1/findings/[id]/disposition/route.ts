import { z } from "zod";
import { REVIEWER_DISPOSITIONS } from "@civiclayer/contracts";
import { nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, readJson } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";

export const runtime = "nodejs";

const schema = z.object({
  disposition: z.enum(REVIEWER_DISPOSITIONS),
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

  const finding = one<{
    id: string;
    permit_id: string;
    title: string;
    reviewer_disposition: string;
    municipality_id: string;
    severity: string;
  }>("SELECT id, permit_id, title, reviewer_disposition, municipality_id, severity FROM findings WHERE id = ? AND superseded_at IS NULL", [
    params.id,
  ]);
  if (!finding) throw new ApiError(404, "finding_not_found", "That finding does not exist or has been superseded.");
  const permit = loadPermitOrThrow(finding.permit_id);
  ensurePermitAccess(session, permit, true);
  if (finding.municipality_id !== permit.municipality_id) {
    throw new ApiError(404, "finding_not_found", "That finding does not exist.");
  }
  if (finding.reviewer_disposition !== "pending" && session.role !== "municipality_admin") {
    throw new ApiError(409, "already_disposed", "This recommendation already has a recorded disposition.");
  }

  const now = nowIso();
  tx(() => {
    run(
      `UPDATE findings SET reviewer_id = ?, reviewer_disposition = ?, reviewer_reasoning = ?, decided_at = ?,
        resolved_at = CASE WHEN ? IN ('dismissed','confirmed','modified') THEN ? ELSE resolved_at END
       WHERE id = ?`,
      [session.user.id, body.disposition, body.reasoning, now, body.disposition, now, finding.id],
    );
    run(
      `INSERT INTO reviewer_decisions (id, finding_id, reviewer_id, disposition, reasoning, previous_values_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        uid("dec"),
        finding.id,
        session.user.id,
        body.disposition,
        body.reasoning,
        JSON.stringify({ disposition: finding.reviewer_disposition }),
        now,
      ],
    );
  });

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: `finding.${body.disposition}`,
    entityType: "permit",
    entityId: permit.id,
    metadata: { findingId: finding.id, title: finding.title, severity: finding.severity, reasoning: body.reasoning },
  });

  return json({ ok: true, disposition: body.disposition });
});
