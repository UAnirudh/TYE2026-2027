import "server-only";
import { z } from "zod";
import { INSPECTION_RESULTS, REVIEWER_DISPOSITIONS, findTransition } from "@civiclayer/contracts";
import { can } from "@civiclayer/auth";
import { all, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import { ApiError } from "./api";
import { loadAssessmentReport } from "./assessments";
import type { SessionContext } from "./auth";
import { ensurePermitAccess, loadPermitOrThrow, transitionPermit } from "./permits";

/**
 * Review disposition, correction, and inspection work that is shared by the
 * API routes and the municipal simulation.
 *
 * Every function resolves the session, re-checks record access, and leaves the
 * legal decisions to the permit lifecycle. None of them changes a permit status
 * except through a role-checked `transitionPermit` call.
 */

export const inspectionResultSchema = z.object({
  result: z.enum(INSPECTION_RESULTS),
  notes: z.string().trim().min(5, "Describe what was observed.").max(5000),
  checklist: z.record(z.boolean()).optional(),
});

type RecordedDisposition = Exclude<(typeof REVIEWER_DISPOSITIONS)[number], "pending">;

/* -------------------------------------------------------------------------- */
/* Finding disposition                                                         */
/* -------------------------------------------------------------------------- */

export async function disposeFinding(input: {
  session: SessionContext;
  findingId: string;
  disposition: RecordedDisposition;
  reasoning: string;
}): Promise<{ findingId: string; disposition: string }> {
  if (!can(input.session.role, "finding.disposition")) {
    throw new ApiError(403, "forbidden", "Your role cannot record a finding disposition.");
  }
  const finding = one<{
    id: string;
    permit_id: string;
    title: string;
    reviewer_disposition: string;
    municipality_id: string;
    severity: string;
  }>(
    "SELECT id, permit_id, title, reviewer_disposition, municipality_id, severity FROM findings WHERE id = ? AND superseded_at IS NULL",
    [input.findingId],
  );
  if (!finding) throw new ApiError(404, "finding_not_found", "That finding does not exist or has been superseded.");
  const permit = loadPermitOrThrow(finding.permit_id);
  ensurePermitAccess(input.session, permit, true);
  if (finding.municipality_id !== permit.municipality_id) {
    throw new ApiError(404, "finding_not_found", "That finding does not exist.");
  }
  if (finding.reviewer_disposition !== "pending" && input.session.role !== "municipality_admin") {
    throw new ApiError(409, "already_disposed", "This recommendation already has a recorded disposition.");
  }
  // Confirming a finding is a decision about a specific sealed assessment. If
  // that record no longer verifies, the reviewer must resolve the listed
  // failures first; dismissing the finding stays available.
  if (input.disposition === "confirmed" || input.disposition === "modified") {
    const record = loadAssessmentReport(permit.id, permit.municipality_id).assessments.find(
      (assessment) => assessment.findingId === finding.id,
    );
    if (record?.integrity === "failed") {
      throw new ApiError(
        409,
        "assessment_failed",
        "This finding's sealed assessment failed verification. Resolve the listed failures before confirming it, or dismiss it.",
      );
    }
  }

  const now = nowIso();
  tx(() => {
    run(
      `UPDATE findings SET reviewer_id = ?, reviewer_disposition = ?, reviewer_reasoning = ?, decided_at = ?,
        resolved_at = CASE WHEN ? IN ('dismissed','confirmed','modified') THEN ? ELSE resolved_at END
       WHERE id = ?`,
      [input.session.user.id, input.disposition, input.reasoning, now, input.disposition, now, finding.id],
    );
    run(
      `INSERT INTO reviewer_decisions (id, finding_id, reviewer_id, disposition, reasoning, previous_values_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        uid("dec"),
        finding.id,
        input.session.user.id,
        input.disposition,
        input.reasoning,
        JSON.stringify({ disposition: finding.reviewer_disposition }),
        now,
      ],
    );
  });

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: `finding.${input.disposition}`,
    entityType: "permit",
    entityId: permit.id,
    metadata: { findingId: finding.id, title: finding.title, severity: finding.severity, reasoning: input.reasoning },
  });

  return { findingId: finding.id, disposition: input.disposition };
}

/* -------------------------------------------------------------------------- */
/* Correction notices                                                          */
/* -------------------------------------------------------------------------- */

export async function createCorrectionNotice(input: {
  session: SessionContext;
  permitId: string;
  findingIds: string[];
  summary: string;
  dueInDays: number;
}): Promise<{ noticeId: string; noticeNumber: string; status: "sent"; transitioned: boolean }> {
  if (!can(input.session.role, "correction.create")) {
    throw new ApiError(403, "forbidden", "Your role cannot issue a correction notice.");
  }
  const permit = loadPermitOrThrow(input.permitId);
  ensurePermitAccess(input.session, permit, true);
  const placeholder = input.findingIds;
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
     WHERE permit_id = ? AND id IN (${placeholder.map(() => "?").join(",")}) AND superseded_at IS NULL
       AND outcome IN ('potential_noncompliance','missing_information')
       AND regulation_section_id IS NOT NULL`,
    [permit.id, ...placeholder],
  );
  if (findings.length !== input.findingIds.length) {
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

  const transition = findTransition(permit.status, "staff.request_corrections");
  if (!transition) {
    throw new ApiError(
      409,
      "invalid_status",
      `A correction notice can only be sent while the application is in department review. The current status is ${permit.status.replace(/_/g, " ").toLowerCase()}.`,
    );
  }
  if (!transition.roles.includes(input.session.role)) {
    throw new ApiError(403, "forbidden_transition", "Your role cannot send a correction notice from this status.");
  }

  const year = new Date().getFullYear();
  const sequence =
    (one<{ c: number }>("SELECT COUNT(*) AS c FROM correction_notices WHERE municipality_id = ?", [
      permit.municipality_id,
    ])?.c ?? 0) + 1;
  const noticeId = uid("cor");
  const noticeNumber = `COR-${year}-${String(sequence).padStart(3, "0")}`;
  const now = nowIso();
  const dueAt = new Date(Date.now() + input.dueInDays * 86_400_000).toISOString();

  tx(() => {
    run(
      `INSERT INTO correction_notices (id, municipality_id, permit_id, notice_number, status, summary, created_by, created_at, sent_at, due_at)
       VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, NULL, ?)`,
      [noticeId, permit.municipality_id, permit.id, noticeNumber, input.summary, input.session.user.id, now, dueAt],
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
      session: input.session,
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
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: "correction.sent",
    entityType: "permit",
    entityId: permit.id,
    metadata: { noticeId, noticeNumber, items: findings.length, transitioned, dueAt },
  });

  return { noticeId, noticeNumber, status: "sent", transitioned };
}

export async function respondToCorrection(input: {
  session: SessionContext;
  noticeId: string;
  message: string;
  documentVersionIds: string[];
}): Promise<{ responseId: string; transitioned: boolean }> {
  const notice = one<{ id: string; permit_id: string; status: string }>(
    "SELECT id, permit_id, status FROM correction_notices WHERE id = ?",
    [input.noticeId],
  );
  if (!notice) throw new ApiError(404, "notice_not_found", "That correction notice does not exist.");
  const permit = loadPermitOrThrow(notice.permit_id);
  ensurePermitAccess(input.session, permit, true);
  if (input.session.role !== "applicant" && input.session.role !== "municipality_admin") {
    throw new ApiError(403, "forbidden", "Only the applicant can respond to a correction notice.");
  }
  if (input.session.role === "applicant" && permit.applicant_user_id !== input.session.user.id) {
    throw new ApiError(404, "notice_not_found", "That correction notice does not exist.");
  }
  if (notice.status !== "sent") {
    throw new ApiError(409, "notice_not_sent", "This notice is not open for a response.");
  }
  if (input.documentVersionIds.length > 0) {
    const valid = all<{ id: string }>(
      `SELECT v.id FROM document_versions v JOIN documents d ON d.id = v.document_id
       WHERE d.permit_id = ? AND v.id IN (${input.documentVersionIds.map(() => "?").join(",")})`,
      [permit.id, ...input.documentVersionIds],
    );
    if (valid.length !== input.documentVersionIds.length) {
      throw new ApiError(422, "invalid_versions", "One or more attached document versions do not belong to this application.");
    }
  }

  const now = nowIso();
  const responseId = uid("crr");
  tx(() => {
    run(
      `INSERT INTO correction_responses (id, notice_id, applicant_user_id, message, document_version_ids_json, submitted_at, status)
       VALUES (?, ?, ?, ?, ?, ?, 'submitted')`,
      [responseId, notice.id, input.session.user.id, input.message, JSON.stringify(input.documentVersionIds), now],
    );
    run("UPDATE correction_notices SET applicant_response_at = ?, status = 'responded' WHERE id = ?", [now, notice.id]);
    run("UPDATE correction_items SET status = 'response_submitted' WHERE notice_id = ? AND status = 'open'", [notice.id]);
    run("UPDATE permits SET updated_at = ? WHERE id = ?", [now, permit.id]);
  });

  let transitioned = false;
  if (permit.status === "CORRECTIONS_REQUIRED") {
    await transitionPermit({
      permitId: permit.id,
      trigger: "applicant.resubmit",
      session: input.session,
      reason: "Applicant responded to the correction notice.",
    });
    transitioned = true;
  }

  if (permit.assigned_reviewer_id) {
    notify({
      userId: permit.assigned_reviewer_id,
      municipalityId: permit.municipality_id,
      kind: "action",
      title: "Correction response received",
      body: `${permit.permit_number} — the applicant responded and attached ${input.documentVersionIds.length} revised file(s).`,
      link: `/staff/permits/${permit.id}`,
    });
  }

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: "correction.responded",
    entityType: "permit",
    entityId: permit.id,
    metadata: { noticeId: notice.id, responseId, documents: input.documentVersionIds.length, transitioned },
  });

  return { responseId, transitioned };
}

export async function resolveCorrectionItem(input: {
  session: SessionContext;
  itemId: string;
  note: string;
}): Promise<{ itemId: string; allResolved: boolean }> {
  if (!can(input.session.role, "correction.resolve")) {
    throw new ApiError(403, "forbidden", "Your role cannot resolve a correction item.");
  }
  const item = one<{
    id: string;
    notice_id: string;
    status: string;
    notice_status: string;
    permit_id: string;
    notice_number: string;
  }>(
    `SELECT ci.id, ci.notice_id, ci.status, cn.status AS notice_status, cn.permit_id, cn.notice_number
     FROM correction_items ci JOIN correction_notices cn ON cn.id = ci.notice_id
     WHERE ci.id = ?`,
    [input.itemId],
  );
  if (!item) throw new ApiError(404, "correction_not_found", "That correction item does not exist.");
  const permit = loadPermitOrThrow(item.permit_id);
  ensurePermitAccess(input.session, permit, true);
  if (item.notice_status !== "responded") {
    throw new ApiError(409, "response_required", "The applicant has not submitted a response for this notice.");
  }
  if (item.status !== "response_submitted") {
    throw new ApiError(409, "not_awaiting_resolution", "This item is not awaiting staff resolution.");
  }
  const now = nowIso();

  tx(() => {
    run(
      "UPDATE correction_items SET status = 'resolved', resolution_note = ?, resolved_by = ?, resolved_at = ? WHERE id = ?",
      [input.note, input.session.user.id, now, item.id],
    );
    const remaining = one<{ c: number }>(
      "SELECT COUNT(*) AS c FROM correction_items WHERE notice_id = ? AND status != 'resolved'",
      [item.notice_id],
    );
    if ((remaining?.c ?? 0) === 0) {
      run("UPDATE correction_notices SET status = 'resolved', resolved_at = ? WHERE id = ?", [now, item.notice_id]);
    }
  });

  const remaining = one<{ c: number }>(
    "SELECT COUNT(*) AS c FROM correction_items WHERE notice_id = ? AND status != 'resolved'",
    [item.notice_id],
  );
  const allResolved = (remaining?.c ?? 0) === 0;
  if (allResolved && permit.applicant_user_id) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: permit.municipality_id,
      kind: "success",
      title: "Corrections accepted",
      body: `${permit.permit_number} — ${item.notice_number}: all items were reviewed and accepted. Review can continue.`,
      link: `/portal/applications/${permit.id}/corrections`,
    });
  }

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: "correction.resolved",
    entityType: "permit",
    entityId: permit.id,
    metadata: { noticeId: item.notice_id, itemId: item.id, note: input.note, allResolved },
  });

  return { itemId: item.id, allResolved };
}

/* -------------------------------------------------------------------------- */
/* Inspections                                                                 */
/* -------------------------------------------------------------------------- */

const INSPECTION_TYPES = [
  "footing",
  "foundation",
  "framing",
  "electrical",
  "plumbing",
  "mechanical",
  "insulation",
  "final",
  "other",
] as const;

export async function requestInspection(input: {
  session: SessionContext;
  permitId: string;
  inspectionType: (typeof INSPECTION_TYPES)[number];
  scheduledFor?: string | null;
  inspectorId?: string | null;
  notes?: string | null;
}): Promise<{ inspectionId: string; status: "requested" | "scheduled" }> {
  if (!can(input.session.role, "inspection.schedule")) {
    throw new ApiError(403, "forbidden", "Your role cannot request inspections.");
  }
  if (!input.session.municipalityId) {
    throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");
  }
  if (!["permit_technician", "department_manager", "inspector", "municipality_admin"].includes(input.session.role)) {
    throw new ApiError(403, "forbidden", "Your role cannot request inspections.");
  }
  const permit = loadPermitOrThrow(input.permitId);
  ensurePermitAccess(input.session, permit);
  if (permit.municipality_id !== input.session.municipalityId) {
    throw new ApiError(404, "permit_not_found", "That application does not exist in this municipality.");
  }
  if (!["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS"].includes(permit.status)) {
    throw new ApiError(
      409,
      "permit_not_issued",
      "Inspections can only be requested after a permit is issued. Legal decisions are made by authorised staff.",
    );
  }
  const duplicate = one<{ c: number }>(
    `SELECT COUNT(*) AS c FROM inspections
     WHERE permit_id = ? AND inspection_type = ? AND status IN ('requested','scheduled')`,
    [permit.id, input.inspectionType],
  );
  if ((duplicate?.c ?? 0) > 0) {
    throw new ApiError(
      409,
      "inspection_already_open",
      `A ${input.inspectionType} inspection is already open for this permit. Record or cancel it before requesting another.`,
    );
  }

  let inspectorId: string | null = null;
  if (input.inspectorId) {
    if (input.session.role === "inspector" && input.inspectorId !== input.session.user.id) {
      throw new ApiError(403, "forbidden", "Inspectors can only assign an inspection to themselves.");
    }
    const inspector = one<{ id: string }>(
      `SELECT u.id FROM users u JOIN memberships m ON m.user_id = u.id
       WHERE u.id = ? AND m.municipality_id = ? AND m.role = 'inspector' AND m.status = 'active'`,
      [input.inspectorId, input.session.municipalityId],
    );
    if (!inspector) {
      throw new ApiError(404, "inspector_not_found", "That inspector is not an active member of this municipality.");
    }
    inspectorId = inspector.id;
  } else if (input.session.role === "inspector") {
    inspectorId = input.session.user.id;
  }

  const id = uid("ins");
  const createdAt = nowIso();
  const scheduledFor = input.scheduledFor || null;
  run(
    `INSERT INTO inspections (id, municipality_id, permit_id, inspection_type, status, requested_by, scheduled_for,
       inspector_id, notes, result, completed_at, created_at, reinspection_of)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, NULL)`,
    [
      id,
      input.session.municipalityId,
      permit.id,
      input.inspectionType,
      scheduledFor ? "scheduled" : "requested",
      input.session.user.id,
      scheduledFor,
      inspectorId,
      input.notes ?? null,
      createdAt,
    ],
  );

  appendAuditEvent({
    municipalityId: input.session.municipalityId,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: "inspection.requested",
    entityType: "inspection",
    entityId: id,
    metadata: {
      permitId: permit.id,
      permitNumber: permit.permit_number,
      inspectionType: input.inspectionType,
      scheduledFor,
    },
  });

  if (inspectorId && inspectorId !== input.session.user.id) {
    notify({
      userId: inspectorId,
      municipalityId: input.session.municipalityId,
      kind: "action",
      title: `Inspection assigned: ${permit.permit_number}`,
      body: `${input.inspectionType} inspection${scheduledFor ? ` on ${new Date(scheduledFor).toLocaleString("en-US")}` : " (date to be confirmed)"}.`,
      link: `/staff/inspections/${id}`,
    });
  }

  if (permit.applicant_user_id) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: input.session.municipalityId,
      kind: "info",
      title: scheduledFor ? "Inspection scheduled" : "Inspection requested",
      body: `${permit.permit_number} — ${input.inspectionType} inspection${
        scheduledFor ? ` scheduled for ${new Date(scheduledFor).toLocaleString("en-US")}` : " requested; scheduling to follow"
      }.`,
      link: `/portal/applications/${permit.id}`,
    });
  }

  return { inspectionId: id, status: scheduledFor ? "scheduled" : "requested" };
}

export async function recordInspectionResult(input: {
  session: SessionContext;
  inspectionId: string;
  result: z.infer<typeof inspectionResultSchema>["result"];
  notes: string;
  checklist?: Record<string, boolean>;
}): Promise<{ inspectionId: string; result: string; completedAt: string; permitStatusUnchanged: string }> {
  if (!can(input.session.role, "inspection.record")) {
    throw new ApiError(403, "forbidden", "Your role cannot record inspection results.");
  }
  if (!["inspector", "municipality_admin"].includes(input.session.role)) {
    throw new ApiError(
      403,
      "forbidden",
      "Only an authorised inspector or municipal administrator can record an official inspection result.",
    );
  }
  const inspection = one<{
    id: string;
    municipality_id: string;
    permit_id: string;
    inspection_type: string;
    status: string;
    result: string | null;
    permit_number: string;
    permit_status: string;
    applicant_user_id: string | null;
  }>(
    `SELECT i.id, i.municipality_id, i.permit_id, i.inspection_type, i.status, i.result,
            p.permit_number, p.status AS permit_status, p.applicant_user_id
     FROM inspections i JOIN permits p ON p.id = i.permit_id
     WHERE i.id = ? AND p.deleted_at IS NULL`,
    [input.inspectionId],
  );
  if (!inspection || inspection.municipality_id !== (input.session.municipalityId ?? "")) {
    throw new ApiError(404, "inspection_not_found", "That inspection does not exist in this municipality.");
  }
  if (inspection.status === "cancelled") {
    throw new ApiError(409, "inspection_cancelled", "This inspection was cancelled and cannot receive a result.");
  }
  if (inspection.status === "completed" && input.session.role !== "municipality_admin") {
    throw new ApiError(
      409,
      "result_final",
      "This inspection result is already final. Only a municipal administrator can amend a finalised result, and the change is audited.",
    );
  }

  const recordedAt = nowIso();
  const previousResult = inspection.result;
  run(
    "UPDATE inspections SET status = 'completed', result = ?, completed_at = ?, inspector_id = ? WHERE id = ?",
    [input.result, recordedAt, input.session.user.id, inspection.id],
  );
  run(
    `INSERT INTO inspection_results (id, inspection_id, result, notes, checklist_json, photos_json, recorded_by, recorded_at)
     VALUES (?, ?, ?, ?, ?, '[]', ?, ?)`,
    [uid("inr"), inspection.id, input.result, input.notes, JSON.stringify(input.checklist ?? {}), input.session.user.id, recordedAt],
  );

  appendAuditEvent({
    municipalityId: inspection.municipality_id,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: previousResult ? "inspection.result_amended" : "inspection.result_recorded",
    entityType: "inspection",
    entityId: inspection.id,
    metadata: {
      permitId: inspection.permit_id,
      permitNumber: inspection.permit_number,
      inspectionType: inspection.inspection_type,
      result: input.result,
      previousResult,
      amended: Boolean(previousResult),
    },
  });

  if (inspection.applicant_user_id) {
    notify({
      userId: inspection.applicant_user_id,
      municipalityId: inspection.municipality_id,
      kind: input.result === "passed" ? "success" : "action",
      title: `Inspection result: ${input.result.replace(/_/g, " ")}`,
      body: `${inspection.permit_number} — ${inspection.inspection_type} inspection. ${input.notes}`,
      link: `/portal/applications/${inspection.permit_id}`,
    });
  }

  return {
    inspectionId: inspection.id,
    result: input.result,
    completedAt: recordedAt,
    permitStatusUnchanged: inspection.permit_status,
  };
}

