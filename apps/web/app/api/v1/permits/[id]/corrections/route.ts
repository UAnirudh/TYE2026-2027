import { z } from "zod";
import { findTransition, type TransitionTrigger } from "@civiclayer/contracts";
import { nowIso, one, run, tx, uid, all } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { ApiError, apiHandler, assertSameOrigin, json, readJson } from "@/lib/api";
import { requireApiPermission } from "@/lib/api";
import { ensurePermitAccess, loadPermitOrThrow, transitionPermit } from "@/lib/permits";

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
  const permit = loadPermitOrThrow(params.id);
  ensurePermitAccess(session, permit, true);
  const body = await readJson(request, schema);

  const placeholders = body.findingIds.map(() => "?").join(",");
  const findings = all<{
    id: string;
    title: string;
    explanation: string;
    category: string;
    severity: string;
    reviewer_disposition: string;
    outcome: string;
    regulation_section_id: string | null;
  }>(
    `SELECT id, title, explanation, category, severity, reviewer_disposition, outcome, regulation_section_id
     FROM findings
     WHERE permit_id = ? AND id IN (${placeholders}) AND superseded_at IS NULL
       AND outcome IN ('potential_noncompliance','missing_information')
       AND regulation_section_id IS NOT NULL`,
    [permit.id, ...body.findingIds],
  );
  if (findings.length !== body.findingIds.length) {
    throw new ApiError(
      422,
      "finding_not_actionable",
      "Every correction item must be an actionable finding (potential noncompliance or missing information) with an approved regulation citation on this application. Compliant or uncited items cannot be sent as corrections.",
    );
  }
  const unreviewed = findings.filter((finding) => !["confirmed", "modified"].includes(finding.reviewer_disposition));
  if (unreviewed.length > 0) {
    throw new ApiError(
      409,
      "unreviewed_findings",
      `${unreviewed.length} selected finding(s) have not been confirmed by a reviewer. AI recommendations are never sent without human confirmation.`,
    );
  }

  const transition = findTransition(permit.status, "staff.request_corrections" as TransitionTrigger);
  if (!transition) {
    throw new ApiError(
      409,
      "invalid_status",
      `A correction notice can only be sent while the application is in department review. The current status is ${permit.status.replace(/_/g, " ").toLowerCase()}.`,
    );
  }
  if (!transition.roles.includes(session.role)) {
    throw new ApiError(403, "forbidden_transition", `Your role cannot send a correction notice from this status.`);
  }

  const year = new Date().getFullYear();
  const sequence =
    (one<{ c: number }>("SELECT COUNT(*) AS c FROM correction_notices WHERE municipality_id = ?", [
      permit.municipality_id,
    ])?.c ?? 0) + 1;
  const noticeId = uid("cor");
  const noticeNumber = `COR-${year}-${String(sequence).padStart(3, "0")}`;
  const now = nowIso();
  const dueInDays = body.dueInDays ?? 14;
  const dueAt = new Date(Date.now() + dueInDays * 86_400_000).toISOString();

  // Create the notice as a draft first. If the lifecycle transition fails, the
  // draft is removed so a "sent" notice can never exist without the permit
  // entering CORRECTIONS_REQUIRED.
  tx(() => {
    run(
      `INSERT INTO correction_notices (id, municipality_id, permit_id, notice_number, status, summary, created_by, created_at, sent_at, due_at)
       VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, NULL, ?)`,
      [noticeId, permit.municipality_id, permit.id, noticeNumber, body.summary, session.user.id, now, dueAt],
    );
    for (const finding of findings) {
      run(
        `INSERT INTO correction_items (id, notice_id, finding_id, department_id, description, required_action, document_category, severity, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
        [
          uid("cori"),
          noticeId,
          finding.id,
          permit.assigned_department_id,
          `${finding.title}. ${finding.explanation.split("\n")[0]}`,
          "Revise the drawings and upload the corrected sheets, then describe the change in your response.",
          null,
          finding.severity,
        ],
      );
    }
  });

  let transitioned = false;
  try {
    await transitionPermit({
      permitId: permit.id,
      trigger: "staff.request_corrections",
      session,
      reason: `Correction notice ${noticeNumber} issued.`,
    });
  } catch (error) {
    tx(() => {
      run("DELETE FROM correction_items WHERE notice_id = ?", [noticeId]);
      run("DELETE FROM correction_notices WHERE id = ?", [noticeId]);
    });
    throw error;
  }
  tx(() => {
    run("UPDATE correction_notices SET status = 'sent', sent_at = ? WHERE id = ?", [now, noticeId]);
  });
  transitioned = true;

  if (permit.applicant_user_id) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: permit.municipality_id,
      kind: "action",
      title: "Corrections requested",
      body: `${permit.permit_number} — ${noticeNumber}: ${findings.length} item${findings.length === 1 ? "" : "s"} to address by ${new Date(dueAt).toLocaleDateString("en-US")}.`,
      link: `/portal/applications/${permit.id}/corrections`,
    });
  }

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "correction.sent",
    entityType: "permit",
    entityId: permit.id,
    metadata: { noticeId, noticeNumber, items: findings.length, transitioned, dueAt },
  });

  return json(
    { ok: true, noticeId, noticeNumber, status: "sent", transitioned },
    { status: 201 },
  );
});
