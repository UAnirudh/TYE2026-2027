import "server-only";
import {
  APPLICANT_ACTION_STATUSES,
  PERMIT_STATUSES,
  TERMINAL_STATUSES,
  findTransition,
  type PermitStatus,
  type TransitionTrigger,
} from "@civiclayer/contracts";
import { all, count, json, nowIso, one, run, tx, uid } from "@civiclayer/database";
import { appendAuditEvent, enqueueJob, nextPermitNumber, notify } from "@civiclayer/database";
import { createOpaqueToken, hashPassword } from "@civiclayer/auth";
import { getEmailAdapter } from "@civiclayer/integrations";
import { randomBytes } from "node:crypto";
import { ApiError } from "./api";
import type { SessionContext } from "./auth";

export interface PermitAccess {
  id: string;
  municipality_id: string;
  permit_number: string;
  status: PermitStatus;
  applicant_user_id: string | null;
  applicant_name: string;
  applicant_email: string;
  applicant_phone: string | null;
  applicant_relationship: string | null;
  permit_type_id: string;
  property_id: string;
  assigned_reviewer_id: string | null;
  assigned_department_id: string | null;
  submitted_at: string | null;
  target_review_at: string | null;
  sla_days: number;
  description: string;
  valuation_cents: number;
}

const STAFF_READERS = new Set([
  "municipality_admin",
  "department_manager",
  "permit_technician",
  "plan_reviewer",
  "inspector",
  "auditor",
]);

export function loadPermitOrThrow(permitId: string): PermitAccess {
  const permit = one<PermitAccess>(
    `SELECT id, municipality_id, permit_number, status, applicant_user_id, applicant_name, applicant_email, applicant_phone,
            applicant_relationship, permit_type_id, property_id, assigned_reviewer_id, assigned_department_id, submitted_at,
            target_review_at, sla_days, description, valuation_cents
     FROM permits WHERE id = ? AND deleted_at IS NULL`,
    [permitId],
  );
  if (!permit) throw new ApiError(404, "permit_not_found", "That application does not exist.");
  return permit;
}

/** Tenant isolation plus record-level authorisation. */
export function ensurePermitAccess(session: SessionContext, permit: PermitAccess, write = false): void {
  if (!permit.municipality_id || permit.municipality_id !== session.municipalityId) {
    throw new ApiError(404, "permit_not_found", "That application does not exist.");
  }
  if (session.role === "platform_operator") {
    throw new ApiError(
      403,
      "support_access_required",
      "Platform operators cannot open tenant records without a time-limited support grant.",
    );
  }
  if (session.role === "applicant") {
    if (permit.applicant_user_id !== session.user.id) {
      throw new ApiError(404, "permit_not_found", "That application does not exist.");
    }
    if (write && !["DRAFT", "INCOMPLETE", "CORRECTIONS_REQUIRED"].includes(permit.status)) {
      throw new ApiError(409, "not_applicant_action", "This application cannot be changed at its current stage.");
    }
    return;
  }
  if (!STAFF_READERS.has(session.role)) {
    throw new ApiError(403, "forbidden", "Your role cannot access applications.");
  }
  if (write && session.role === "auditor") {
    throw new ApiError(403, "read_only", "Auditors have read-only access.");
  }
}

interface DocumentRow {
  id: string;
  category: string;
  current_version_id: string | null;
  version_id: string | null;
  processing_status: string | null;
}

function permitDocuments(permitId: string): DocumentRow[] {
  return all<DocumentRow>(
    `SELECT d.id, d.category, d.current_version_id, v.id AS version_id, v.processing_status
     FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL`,
    [permitId],
  );
}

function requiredDocumentCategories(permitTypeId: string): string[] {
  const row = one<{ required_documents_json: string }>("SELECT required_documents_json FROM permit_types WHERE id = ?", [
    permitTypeId,
  ]);
  try {
    return JSON.parse(row?.required_documents_json ?? "[]") as string[];
  } catch {
    return [];
  }
}

export interface TransitionResult {
  permitId: string;
  status: PermitStatus;
  previousStatus: PermitStatus;
  message: string;
  jobId?: string | null;
}

/**
 * Apply a lifecycle transition with role, precondition, and audit enforcement.
 *
 * Preconditions are evaluated against stored records, not client input. AI has
 * no path into this function: the actor is always a signed-in human session.
 */
export async function transitionPermit(input: {
  permitId: string;
  trigger: TransitionTrigger | string;
  reason?: string;
  /** Required for applicant.submit: the signed declaration shown in the UI. */
  declaration?: { text: string; signatureName: string };
  session: SessionContext;
  requestId?: string;
}): Promise<TransitionResult> {
  const permit = loadPermitOrThrow(input.permitId);
  // Whether a record may be written depends on the transition, not on one
  // blanket status list. The state machine already limits each trigger to its
  // own source statuses and roles, so an applicant can withdraw from SUBMITTED
  // even though they cannot upload a new document at that stage.
  ensurePermitAccess(input.session, permit, false);

  const current = permit.status;
  const definition = findTransition(current, input.trigger as TransitionTrigger);
  if (!definition) {
    throw new ApiError(
      409,
      "invalid_transition",
      `"${input.trigger}" is not allowed while the application is ${current.replace(/_/g, " ").toLowerCase()}.`,
    );
  }
  if (!definition.roles.includes(input.session.role)) {
    throw new ApiError(403, "forbidden_transition", `Your role cannot perform "${definition.label}".`);
  }
  if (definition.requiresReason && !input.reason?.trim()) {
    throw new ApiError(422, "reason_required", "A written reason is required for this action.");
  }
  if (input.session.role === "applicant" && definition.trigger.startsWith("official.")) {
    throw new ApiError(403, "forbidden_transition", "Applicants cannot approve, deny, or issue permits.");
  }

  const documents = permitDocuments(permit.id);
  const required = requiredDocumentCategories(permit.permit_type_id);
  const processed = new Set(
    documents.filter((document) => document.version_id && document.processing_status === "ready").map((document) => document.category),
  );
  const present = new Set(documents.filter((document) => document.version_id).map((document) => document.category));

  let jobId: string | null = null;

  switch (definition.trigger) {
    case "applicant.submit": {
      if (permit.description.trim().length < 20) {
        throw new ApiError(422, "description_required", "Add a project description before submitting.");
      }
      if (!input.declaration || input.declaration.text.trim().length < 20 || input.declaration.signatureName.trim().length < 2) {
        throw new ApiError(
          422,
          "declaration_required",
          "Sign the declaration before submitting. The acknowledgement is stored with your application.",
        );
      }
      const missing = required.filter((category) => !present.has(category));
      if (missing.length > 0) {
        throw new ApiError(
          422,
          "documents_required",
          `Attach every required document before submitting. Missing: ${missing
            .map((item) => item.replace(/_/g, " "))
            .join(", ")}.`,
          { missing },
        );
      }
      break;
    }
    case "staff.accept": {
      const missing = required.filter((category) => !present.has(category));
      if (missing.length > 0) {
        throw new ApiError(
          422,
          "checklist_incomplete",
          `The checklist is incomplete: ${missing.map((item) => item.replace(/_/g, " ")).join(", ")}.`,
          { missing },
        );
      }
      break;
    }
    case "staff.request_corrections": {
      const confirmed = count(
        "SELECT COUNT(*) AS c FROM findings WHERE permit_id = ? AND reviewer_disposition IN ('confirmed','modified') AND superseded_at IS NULL AND outcome IN ('potential_noncompliance','missing_information')",
        [permit.id],
      );
      if (confirmed === 0) {
        throw new ApiError(
          422,
          "no_confirmed_findings",
          "Confirm at least one finding before issuing a correction notice. AI output is never sent unreviewed.",
        );
      }
      break;
    }
    case "applicant.resubmit": {
      const actionAt = one<{ at: string | null }>(
        `SELECT MAX(created_at) AS at FROM permit_status_history
         WHERE permit_id = ? AND to_status IN ('INCOMPLETE','CORRECTIONS_REQUIRED')`,
        [permit.id],
      )?.at;
      const since = actionAt ?? "1970-01-01";
      // Timestamps have millisecond resolution. An action recorded in the same
      // millisecond as the request must count, so compare inclusively; otherwise
      // a fast applicant resubmission is rejected for "no response".
      const response = count(
        `SELECT COUNT(*) AS c FROM correction_responses r JOIN correction_notices n ON n.id = r.notice_id
         WHERE n.permit_id = ? AND r.submitted_at >= ?`,
        [permit.id, since],
      );
      const newUploads = count(
        `SELECT COUNT(*) AS c FROM document_versions v JOIN documents d ON d.id = v.document_id
         WHERE d.permit_id = ? AND v.uploaded_at >= ?`,
        [permit.id, since],
      );
      if (response === 0 && newUploads === 0) {
        throw new ApiError(422, "no_response", "Add a response or upload a revised document before resubmitting.");
      }
      break;
    }
    case "official.approve": {
      const pending = count(
        "SELECT COUNT(*) AS c FROM findings WHERE permit_id = ? AND reviewer_disposition = 'pending' AND superseded_at IS NULL AND outcome IN ('potential_noncompliance','missing_information')",
        [permit.id],
      );
      if (pending > 0) {
        throw new ApiError(
          409,
          "findings_pending",
          `${pending} finding${pending === 1 ? "" : "s"} still need a reviewer disposition. Approval requires every recommendation to be reviewed by a person.`,
        );
      }
      const openItems = count(
        `SELECT COUNT(*) AS c FROM correction_items ci
         JOIN correction_notices cn ON cn.id = ci.notice_id
         WHERE cn.permit_id = ? AND cn.status IN ('sent','responded') AND ci.status != 'resolved'`,
        [permit.id],
      );
      if (openItems > 0) {
        throw new ApiError(409, "corrections_open", `${openItems} correction item(s) remain open.`);
      }
      break;
    }
    case "inspector.complete_project": {
      const passed = count(
        "SELECT COUNT(*) AS c FROM inspections i JOIN inspection_results r ON r.inspection_id = i.id WHERE i.permit_id = ? AND r.result = 'passed'",
        [permit.id],
      );
      if (passed === 0) {
        throw new ApiError(409, "inspection_required", "A passed inspection is required before the permit can be completed.");
      }
      break;
    }
    default:
      break;
  }

  const now = nowIso();
  let declarationId: string | null = null;
  tx(() => {
    run(
      `UPDATE permits SET status = ?, previous_status = ?, submitted_at = CASE WHEN ? = 'SUBMITTED' THEN COALESCE(submitted_at, ?) ELSE submitted_at END,
        target_review_at = CASE WHEN ? = 'SUBMITTED' THEN COALESCE(target_review_at, ?) ELSE target_review_at END,
        decided_at = CASE WHEN ? IN ('APPROVED','DENIED') THEN ? ELSE decided_at END,
        issued_at = CASE WHEN ? = 'ISSUED' THEN ? ELSE issued_at END,
        closed_at = CASE WHEN ? = 'COMPLETED' THEN ? ELSE closed_at END,
        updated_at = ? WHERE id = ?`,
      [
        definition.to,
        current,
        definition.to,
        now,
        definition.to,
        new Date(Date.now() + permit.sla_days * 86_400_000).toISOString(),
        definition.to,
        now,
        definition.to,
        now,
        definition.to,
        now,
        now,
        permit.id,
      ],
    );
    // A decision or a terminal state ends the review work. Leaving the task open
    // would keep a closed application in every reviewer's queue.
    if (["APPROVED", "DENIED", "WITHDRAWN", "COMPLETED", "EXPIRED"].includes(definition.to)) {
      run("UPDATE review_tasks SET status = 'completed', completed_at = ? WHERE permit_id = ? AND status = 'open'", [
        now,
        permit.id,
      ]);
    }
    run(
      `INSERT INTO permit_status_history (id, permit_id, from_status, to_status, trigger, actor_user_id, actor_role, reason, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
      [
        uid("psh"),
        permit.id,
        current,
        definition.to,
        definition.trigger,
        input.session.user.id,
        input.session.role,
        input.reason?.trim() ?? null,
        now,
      ],
    );
    if (definition.trigger === "applicant.submit" && input.declaration) {
      declarationId = uid("decl");
      run(
        `INSERT INTO application_declarations (id, permit_id, user_id, declaration_text, signature_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          declarationId,
          permit.id,
          input.session.user.id,
          input.declaration.text.trim(),
          input.declaration.signatureName.trim(),
          now,
        ],
      );
    }
    if (definition.trigger === "applicant.submit" || definition.trigger === "applicant.resubmit") {
      jobId = enqueueJob({
        kind: "review.run",
        municipalityId: permit.municipality_id,
        payload: { permitId: permit.id, actorId: input.session.user.id, trigger: definition.trigger },
        idempotencyKey: `review:${permit.id}:${Date.now()}`,
      });
    }
  });

  appendAuditEvent({
    municipalityId: permit.municipality_id,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: `permit.${definition.trigger}`,
    entityType: "permit",
    entityId: permit.id,
    metadata: {
      from: current,
      to: definition.to,
      reason: input.reason ?? null,
      legalDecision: definition.legalDecision ?? false,
      declarationId,
    },
    requestId: input.requestId,
  });

  if (permit.applicant_user_id && ["CORRECTIONS_REQUIRED", "APPROVED", "DENIED", "ISSUED", "COMPLETED", "INCOMPLETE"].includes(definition.to)) {
    notify({
      userId: permit.applicant_user_id,
      municipalityId: permit.municipality_id,
      kind: definition.to === "APPROVED" || definition.to === "ISSUED" ? "success" : definition.to === "DENIED" ? "warning" : "action",
      title:
        definition.to === "CORRECTIONS_REQUIRED"
          ? "Corrections requested"
          : definition.to === "ISSUED"
            ? "Permit issued"
            : definition.to === "DENIED"
              ? "Application denied"
              : `Application ${definition.to.toLowerCase().replace(/_/g, " ")}`,
      body: `${permit.permit_number} — ${definition.label}.`,
      link: `/portal/applications/${permit.id}`,
    });
  }
  if (definition.to === "RESUBMITTED" && permit.assigned_reviewer_id) {
    notify({
      userId: permit.assigned_reviewer_id,
      municipalityId: permit.municipality_id,
      kind: "action",
      title: "Corrections resubmitted",
      body: `${permit.permit_number} is ready for re-review.`,
      link: `/staff/permits/${permit.id}`,
    });
  }

  return {
    permitId: permit.id,
    status: definition.to,
    previousStatus: current,
    message: definition.label,
    jobId,
  };
}

export async function assignPermit(input: {
  permitId: string;
  reviewerId: string | null;
  departmentId?: string | null;
  session: SessionContext;
  note?: string;
}): Promise<void> {
  const permit = loadPermitOrThrow(input.permitId);
  ensurePermitAccess(input.session, permit, true);
  if (!["municipality_admin", "department_manager", "permit_technician"].includes(input.session.role)) {
    throw new ApiError(403, "forbidden", "Your role cannot assign work.");
  }
  if (input.reviewerId) {
    const reviewer = one<{ id: string; name: string }>(
      `SELECT u.id, u.name FROM users u JOIN memberships m ON m.user_id = u.id
       WHERE u.id = ? AND m.municipality_id = ? AND m.status = 'active'`,
      [input.reviewerId, permit.municipality_id],
    );
    if (!reviewer) throw new ApiError(404, "reviewer_not_found", "That staff member is not in this municipality.");
    const departmentId = input.departmentId ?? one<{ department_id: string | null }>(
      "SELECT department_id FROM memberships WHERE user_id = ? AND municipality_id = ?",
      [reviewer.id, permit.municipality_id],
    )?.department_id ?? null;
    tx(() => {
      const now = nowIso();
      run("UPDATE permits SET assigned_reviewer_id = ?, assigned_department_id = COALESCE(?, assigned_department_id), updated_at = ? WHERE id = ?", [
        reviewer.id,
        departmentId,
        now,
        permit.id,
      ]);
      run(
        "INSERT INTO permit_assignments (id, permit_id, user_id, department_id, role, assigned_by, assigned_at) VALUES (?, ?, ?, ?, 'reviewer', ?, ?)",
        [uid("asm"), permit.id, reviewer.id, departmentId, input.session.user.id, now],
      );
      // Hand off, do not duplicate: the previous open task is closed so it stops
      // appearing in the former reviewer's queue.
      run("UPDATE review_tasks SET status = 'completed', completed_at = ? WHERE permit_id = ? AND status = 'open'", [
        now,
        permit.id,
      ]);
      run(
        `INSERT INTO review_tasks (id, permit_id, department_id, assignee_id, title, kind, status, due_at, created_at, notes)
         VALUES (?, ?, ?, ?, 'Plan review', 'review', 'open', ?, ?, ?)`,
        [uid("task"), permit.id, departmentId, reviewer.id, permit.target_review_at, now, input.note ?? null],
      );
    });
    notify({
      userId: reviewer.id,
      municipalityId: permit.municipality_id,
      kind: "action",
      title: `Assigned: ${permit.permit_number}`,
      body: input.note ?? "You were assigned as the reviewer.",
      link: `/staff/permits/${permit.id}`,
    });
    appendAuditEvent({
      municipalityId: permit.municipality_id,
      actorUserId: input.session.user.id,
      actorRole: input.session.role,
      action: "permit.assigned",
      entityType: "permit",
      entityId: permit.id,
      metadata: { reviewerId: reviewer.id, note: input.note ?? null },
    });
  } else {
    run("UPDATE permits SET assigned_reviewer_id = NULL, updated_at = ? WHERE id = ?", [nowIso(), permit.id]);
    appendAuditEvent({
      municipalityId: permit.municipality_id,
      actorUserId: input.session.user.id,
      actorRole: input.session.role,
      action: "permit.unassigned",
      entityType: "permit",
      entityId: permit.id,
      metadata: {},
    });
  }
}

export async function createApplication(input: {
  session: SessionContext;
  permitTypeId: string;
  property: {
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    postalCode: string;
    parcelId?: string;
    zoning?: string;
    latitude?: number;
    longitude?: number;
  };
  applicant: { name: string; email: string; phone?: string; relationship: string };
  description: string;
  valuationCents: number;
  answers: { fieldKey: string; value: string | number | boolean | null }[];
}): Promise<{ permitId: string; permitNumber: string }> {
  const municipalityId = input.session.municipalityId;
  if (!municipalityId) throw new ApiError(400, "no_municipality", "This account is not attached to a municipality.");
  const permitType = one<{ id: string; code: string; name: string; sla_days: number }>(
    "SELECT id, code, name, sla_days FROM permit_types WHERE id = ? AND municipality_id = ? AND enabled = 1",
    [input.permitTypeId, municipalityId],
  );
  if (!permitType) throw new ApiError(404, "permit_type_not_found", "That permit type is not available.");

  const municipality = one<{ org_id: string }>("SELECT org_id FROM municipalities WHERE id = ?", [municipalityId]);
  if (!municipality) throw new ApiError(404, "municipality_not_found", "That municipality is not available.");

  // Staff intake creates a draft on behalf of the applicant of record. Resolve
  // an existing account by email, or create a credential-less applicant account
  // that the person can claim through password reset. Never attribute the
  // application to the staff member who typed it in.
  let applicantUserId = input.session.user.id;
  const applicantEmail = input.applicant.email.trim().toLowerCase();
  let onBehalfOf: string | null = null;
  let invitation: { email: string; name: string; token: string } | null = null;
  if (input.session.role !== "applicant") {
    const existingUser = one<{ id: string }>("SELECT id FROM users WHERE email = ?", [applicantEmail]);
    if (existingUser) {
      applicantUserId = existingUser.id;
      const membership = one<{ id: string }>(
        "SELECT id FROM memberships WHERE user_id = ? AND municipality_id = ?",
        [applicantUserId, municipalityId],
      );
      if (!membership) {
        run(
          `INSERT INTO memberships (id, user_id, org_id, municipality_id, role, status, created_at)
           VALUES (?, ?, ?, ?, 'applicant', 'active', ?)`,
          [uid("mem"), applicantUserId, municipality.org_id, municipalityId, nowIso()],
        );
      }
    } else {
      applicantUserId = uid("user");
      const now = nowIso();
      run(
        `INSERT INTO users (id, email, name, password_hash, email_verified_at, is_platform_operator, avatar_color, created_at)
         VALUES (?, ?, ?, ?, NULL, 0, 'neutral', ?)`,
        [applicantUserId, applicantEmail, input.applicant.name, hashPassword(randomBytes(32).toString("hex")), now],
      );
      run(
        `INSERT INTO memberships (id, user_id, org_id, municipality_id, role, status, created_at)
         VALUES (?, ?, ?, ?, 'applicant', 'active', ?)`,
        [uid("mem"), applicantUserId, municipality.org_id, municipalityId, now],
      );
      run("INSERT INTO applicant_profiles (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)", [
        uid("apr"),
        applicantUserId,
        now,
        now,
      ]);
      const token = createOpaqueToken();
      run("INSERT INTO password_resets (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)", [
        uid("prs"),
        applicantUserId,
        token.hash,
        new Date(Date.now() + 7 * 86_400_000).toISOString(),
        now,
      ]);
      invitation = { email: applicantEmail, name: input.applicant.name, token: token.token };
    }
    onBehalfOf = applicantUserId;
  }

  const now = nowIso();
  const permitId = uid("permit");
  const permitNumber = nextPermitNumber(municipalityId, permitType.code === "COM" ? "COM" : "BLD");
  const propertyId = uid("prop");

  tx(() => {
    run(
      `INSERT INTO properties (id, municipality_id, address_line1, address_line2, city, state, postal_code, parcel_id, zoning,
        latitude, longitude, data_source, source_updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', NULL, ?)`,
      [
        propertyId,
        municipalityId,
        input.property.addressLine1,
        input.property.addressLine2 ?? null,
        input.property.city,
        input.property.state.toUpperCase(),
        input.property.postalCode,
        input.property.parcelId || null,
        input.property.zoning || null,
        input.property.latitude ?? null,
        input.property.longitude ?? null,
        now,
      ],
    );
    run(
      `INSERT INTO permits (id, municipality_id, permit_number, permit_type_id, property_id, applicant_user_id, applicant_name,
        applicant_email, applicant_phone, applicant_relationship, description, valuation_cents, status, priority, sla_days,
        created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 'normal', ?, ?, ?, ?)`,
      [
        permitId,
        municipalityId,
        permitNumber,
        permitType.id,
        propertyId,
        applicantUserId,
        input.applicant.name,
        input.applicant.email,
        input.applicant.phone || null,
        input.applicant.relationship,
        input.description,
        Math.max(0, Math.round(input.valuationCents)),
        permitType.sla_days,
        input.session.user.id,
        now,
        now,
      ],
    );
    for (const answer of input.answers) {
      run(
        "INSERT OR REPLACE INTO application_answers (id, permit_id, field_key, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        [uid("ans"), permitId, answer.fieldKey, answer.value === null ? null : String(answer.value), now, now],
      );
    }
    run(
      `INSERT INTO permit_status_history (id, permit_id, from_status, to_status, trigger, actor_user_id, actor_role, reason, metadata_json, created_at)
       VALUES (?, ?, NULL, 'DRAFT', 'created', ?, ?, NULL, NULL, ?)`,
      [uid("psh"), permitId, input.session.user.id, input.session.role, now],
    );
  });

  appendAuditEvent({
    municipalityId,
    actorUserId: input.session.user.id,
    actorRole: input.session.role,
    action: "permit.created",
    entityType: "permit",
    entityId: permitId,
    metadata: { permitNumber, type: permitType.name, onBehalfOf, applicantEmail, invitationQueued: Boolean(invitation) },
  });

  if (invitation) {
    await getEmailAdapter().send({
      to: invitation.email,
      subject: "Your CivicLayer applicant account",
      text: `Hello ${invitation.name},\n\nA permit application (${permitNumber}) has been created for you by ${input.session.user.name} at the municipality.\n\nClaim your applicant account by choosing a password within seven days:\n/app/reset-password?token=${invitation.token}\n\nIf you were not expecting this, contact the permitting department.`,
    });
  }

  return { permitId, permitNumber };
}

export function permitTimeline(permitId: string) {
  return all<{
    id: string;
    from_status: string | null;
    to_status: string;
    trigger: string | null;
    reason: string | null;
    created_at: string;
    actor_name: string | null;
    actor_role: string | null;
  }>(
    `SELECT h.id, h.from_status, h.to_status, h.trigger, h.reason, h.created_at, u.name AS actor_name, h.actor_role
     FROM permit_status_history h LEFT JOIN users u ON u.id = h.actor_user_id
     WHERE h.permit_id = ? ORDER BY h.created_at ASC`,
    [permitId],
  );
}

export function isOpenStatus(status: string): boolean {
  return !TERMINAL_STATUSES.includes(status as PermitStatus);
}

export function isApplicantActionStatus(status: string): boolean {
  return APPLICANT_ACTION_STATUSES.includes(status as PermitStatus);
}

export function allStatuses(): readonly PermitStatus[] {
  return PERMIT_STATUSES;
}

export function permitScopeForSession(session: SessionContext): "all" | "own" {
  return session.role === "applicant" ? "own" : "all";
}

export function serializeTransitionMetadata(metadata: unknown): string {
  return json(metadata);
}
