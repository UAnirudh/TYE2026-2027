import { createHash } from "node:crypto";
import { all, one, verifyAuditChain } from "@civiclayer/database";
import { getStorage } from "@civiclayer/integrations";

/**
 * State-consistency checks for a simulated municipality.
 *
 * The checks read stored records only. They never repair anything: a violation
 * is reported, and the caller decides whether the defect is in the product or in
 * the simulation scenario.
 *
 * These checks are deliberately narrow. They assert invariants the product makes
 * about its own records, not legal correctness.
 */

export type IntegritySeverity = "error" | "warning";

export interface IntegrityViolation {
  code: string;
  severity: IntegritySeverity;
  permitId: string | null;
  message: string;
}

export interface MunicipalityIntegrity {
  municipalityId: string;
  permitsChecked: number;
  violations: IntegrityViolation[];
  audit: { ok: boolean; checked: number; message: string };
}

function violation(
  code: string,
  message: string,
  permitId: string | null,
  severity: IntegritySeverity = "error",
): IntegrityViolation {
  return { code, severity, permitId, message };
}

interface PermitRow {
  id: string;
  municipality_id: string;
  status: string;
  submitted_at: string | null;
  decided_at: string | null;
  issued_at: string | null;
  closed_at: string | null;
  assigned_reviewer_id: string | null;
  assigned_department_id: string | null;
}

const DECIDED_STATUSES = new Set(["APPROVED", "ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS", "COMPLETED", "DENIED", "EXPIRED"]);
const ISSUED_STATUSES = new Set(["ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS", "COMPLETED", "EXPIRED"]);
const CLOSED_STATUSES = new Set(["APPROVED", "ISSUED", "INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS", "COMPLETED"]);
const TERMINAL_STATUSES = new Set(["COMPLETED", "WITHDRAWN", "DENIED", "EXPIRED"]);

/** Check one permit and its directly owned records. */
export async function checkPermitIntegrity(permitId: string): Promise<IntegrityViolation[]> {
  const permit = one<PermitRow>(
    `SELECT id, municipality_id, status, submitted_at, decided_at, issued_at, closed_at,
            assigned_reviewer_id, assigned_department_id
     FROM permits WHERE id = ? AND deleted_at IS NULL`,
    [permitId],
  );
  if (!permit) return [violation("permit.missing", `Permit ${permitId} does not exist.`, permitId)];

  const found: IntegrityViolation[] = [];
  const add = (code: string, message: string, severity: IntegritySeverity = "error") =>
    found.push(violation(code, message, permitId, severity));

  /* ------------------------------ status history ------------------------- */
  const history = all<{ from_status: string | null; to_status: string; created_at: string }>(
    "SELECT from_status, to_status, created_at FROM permit_status_history WHERE permit_id = ? ORDER BY created_at ASC, rowid ASC",
    [permitId],
  );
  if (history.length === 0) {
    add("history.missing", "The permit has no status history.");
  } else {
    if (history[0]?.to_status !== "DRAFT") {
      add("history.start", `Status history starts at ${history[0]?.to_status ?? "nothing"} instead of DRAFT.`);
    }
    for (let index = 1; index < history.length; index += 1) {
      const previous = history[index - 1];
      const current = history[index];
      if (!previous || !current) continue;
      if (current.from_status !== previous.to_status) {
        add(
          "history.chain",
          `Status history breaks at ${current.created_at}: from ${current.from_status ?? "null"} but the previous status was ${previous.to_status}.`,
        );
      }
    }
    const last = history[history.length - 1];
    if (last && last.to_status !== permit.status) {
      add("history.current", `The latest history entry is ${last.to_status} but the permit is ${permit.status}.`);
    }
  }

  /* -------------------------------- timestamps --------------------------- */
  if (permit.status === "DRAFT" && permit.submitted_at) {
    add("timestamps.draft_submitted", "A draft permit has a submission timestamp.");
  }
  if (permit.status !== "DRAFT" && !permit.submitted_at) {
    add("timestamps.submitted_missing", `A permit in ${permit.status} has no submission timestamp.`);
  }
  if (DECIDED_STATUSES.has(permit.status) && !permit.decided_at) {
    add("timestamps.decided_missing", `A permit in ${permit.status} has no decision timestamp.`);
  }
  if (ISSUED_STATUSES.has(permit.status) && !permit.issued_at) {
    add("timestamps.issued_missing", `A permit in ${permit.status} has no issue timestamp.`);
  }
  if (permit.status === "COMPLETED" && !permit.closed_at) {
    add("timestamps.closed_missing", "A completed permit has no closed timestamp.");
  }

  /* ---------------------------- findings and citations ------------------- */
  const badCitations = all<{ id: string; title: string }>(
    `SELECT id, title FROM findings
     WHERE permit_id = ? AND superseded_at IS NULL
       AND outcome IN ('potential_noncompliance','missing_information')
       AND (regulation_section_id IS NULL OR cited_text IS NULL OR length(trim(cited_text)) = 0)`,
    [permitId],
  );
  for (const finding of badCitations) {
    add("findings.uncited", `Actionable finding "${finding.title}" has no approved citation.`);
  }

  const orphanEvidence = all<{ id: string; title: string }>(
    `SELECT f.id, f.title FROM findings f
     LEFT JOIN document_versions v ON v.id = f.evidence_version_id
     LEFT JOIN documents d ON d.id = v.document_id
     WHERE f.permit_id = ? AND f.evidence_version_id IS NOT NULL
       AND (v.id IS NULL OR d.permit_id IS NULL OR d.permit_id != f.permit_id)`,
    [permitId],
  );
  for (const finding of orphanEvidence) {
    add("findings.evidence_orphan", `Finding "${finding.title}" cites evidence that is not a version of this application.`);
  }

  const pendingOnClosed = all<{ c: number }>(
    `SELECT COUNT(*) AS c FROM findings
     WHERE permit_id = ? AND superseded_at IS NULL AND reviewer_disposition = 'pending'
       AND outcome IN ('potential_noncompliance','missing_information')`,
    [permitId],
  )[0]?.c ?? 0;
  if (CLOSED_STATUSES.has(permit.status) && pendingOnClosed > 0) {
    add("findings.pending_on_closed", `${pendingOnClosed} actionable finding(s) are still pending on a ${permit.status} permit.`);
  }

  const badDisposition = all<{ id: string; title: string }>(
    `SELECT f.id, f.title FROM findings f
     WHERE f.permit_id = ? AND f.reviewer_disposition != 'pending' AND f.superseded_at IS NULL
       AND (f.decided_at IS NULL OR f.reviewer_id IS NULL
            OR NOT EXISTS (SELECT 1 FROM reviewer_decisions rd WHERE rd.finding_id = f.id))`,
    [permitId],
  );
  for (const finding of badDisposition) {
    add("findings.disposition_incomplete", `Finding "${finding.title}" has a disposition without a decision record.`);
  }

  const badRun = all<{ id: string }>(
    `SELECT f.id FROM findings f
     LEFT JOIN review_runs r ON r.id = f.review_run_id
     WHERE f.permit_id = ? AND (r.id IS NULL OR r.permit_id != f.permit_id OR r.status != 'completed')`,
    [permitId],
  );
  for (const finding of badRun) {
    add("findings.review_run", `Finding ${finding.id} is not linked to a completed review run for this permit.`);
  }

  /* ------------------------- sealed assessment records ------------------- */
  const missingAssessments = all<{ id: string; title: string }>(
    `SELECT f.id, f.title FROM findings f
     LEFT JOIN assessment_records a ON a.finding_id = f.id
     WHERE f.permit_id = ? AND f.superseded_at IS NULL AND f.rule_key IS NOT NULL AND a.id IS NULL`,
    [permitId],
  );
  for (const finding of missingAssessments) {
    add("assessments.missing", `Rule-based finding "${finding.title}" has no sealed assessment record.`);
  }

  const invalidAssessments = all<{ id: string; rule_key: string }>(
    "SELECT id, rule_key FROM assessment_records WHERE permit_id = ? AND validation_status != 'valid'",
    [permitId],
  );
  for (const assessment of invalidAssessments) {
    add(
      "assessments.invalid",
      `Assessment record ${assessment.id} for ${assessment.rule_key} failed its own verification.`,
    );
  }

  const foreignAssessments = all<{ id: string }>(
    `SELECT a.id FROM assessment_records a
     JOIN findings f ON f.id = a.finding_id
     WHERE a.permit_id = ? AND (f.permit_id != a.permit_id OR f.municipality_id != a.municipality_id)`,
    [permitId],
  );
  for (const assessment of foreignAssessments) {
    add("assessments.foreign", `Assessment record ${assessment.id} is not linked to a finding on this application.`);
  }

  /* ------------------------------ corrections ---------------------------- */
  const notices = all<{ id: string; notice_number: string; status: string; response_count: number; item_count: number; open_items: number }>(
    `SELECT cn.id, cn.notice_number, cn.status,
            (SELECT COUNT(*) FROM correction_responses r WHERE r.notice_id = cn.id) AS response_count,
            (SELECT COUNT(*) FROM correction_items i WHERE i.notice_id = cn.id) AS item_count,
            (SELECT COUNT(*) FROM correction_items i WHERE i.notice_id = cn.id AND i.status != 'resolved') AS open_items
     FROM correction_notices cn WHERE cn.permit_id = ?`,
    [permitId],
  );
  for (const notice of notices) {
    if (notice.item_count === 0) {
      add("corrections.empty", `Correction notice ${notice.notice_number} has no items.`);
    }
    if (notice.status === "responded" && notice.response_count === 0) {
      add("corrections.response_missing", `Correction notice ${notice.notice_number} is responded but has no response record.`);
    }
    if (notice.status === "resolved" && notice.open_items > 0) {
      add("corrections.resolved_open", `Correction notice ${notice.notice_number} is resolved with ${notice.open_items} open item(s).`);
    }
    if (notice.open_items === 0 && notice.item_count > 0 && notice.status !== "resolved") {
      add("corrections.should_resolve", `Correction notice ${notice.notice_number} has no open items but is ${notice.status}.`);
    }
    if (CLOSED_STATUSES.has(permit.status) && notice.open_items > 0) {
      add("corrections.open_on_closed", `Correction notice ${notice.notice_number} has ${notice.open_items} open item(s) on a ${permit.status} permit.`);
    }
  }

  const foreignItems = all<{ id: string }>(
    `SELECT ci.id FROM correction_items ci
     JOIN correction_notices cn ON cn.id = ci.notice_id
     LEFT JOIN findings f ON f.id = ci.finding_id
     WHERE cn.permit_id = ? AND (f.id IS NULL OR f.permit_id != cn.permit_id)`,
    [permitId],
  );
  for (const item of foreignItems) {
    add("corrections.foreign_finding", `Correction item ${item.id} does not reference a finding on this application.`);
  }

  /* ------------------------------- documents ----------------------------- */
  const documents = all<{
    id: string;
    current_version_id: string | null;
    version_count: number;
    min_version: number | null;
    max_version: number | null;
    current_document_id: string | null;
    storage_key: string | null;
    checksum_sha256: string | null;
    processing_status: string | null;
    page_count: number | null;
  }>(
    `SELECT d.id, d.current_version_id,
            (SELECT COUNT(*) FROM document_versions v WHERE v.document_id = d.id) AS version_count,
            (SELECT MIN(version_no) FROM document_versions v WHERE v.document_id = d.id) AS min_version,
            (SELECT MAX(version_no) FROM document_versions v WHERE v.document_id = d.id) AS max_version,
            v.document_id AS current_document_id,
            v.storage_key, v.checksum_sha256, v.processing_status, v.page_count
     FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL`,
    [permitId],
  );
  for (const document of documents) {
    if (!document.current_version_id) {
      add("documents.no_current", `Document ${document.id} has no current version.`);
      continue;
    }
    if (document.current_document_id !== document.id) {
      add("documents.current_foreign", `Document ${document.id} points at a version of another document.`);
    }
    if (document.min_version !== 1 || document.max_version !== document.version_count) {
      add(
        "documents.version_sequence",
        `Document ${document.id} has ${document.version_count} version(s) numbered ${document.min_version ?? "none"}..${document.max_version ?? "none"}.`,
      );
    }
    if (
      document.processing_status === "ready" &&
      (document.page_count === null || document.page_count < 1) &&
      document.storage_key?.endsWith(".pdf")
    ) {
      add("documents.pages_missing", `A ready PDF version of document ${document.id} records no pages.`);
    }
  }

  // Local object storage must contain exactly the bytes recorded for the
  // current version. Remote adapters are not inspected here.
  const storage = getStorage();
  if (storage.driver === "local") {
    for (const document of documents) {
      if (!document.storage_key || !document.checksum_sha256) continue;
      try {
        const stored = await storage.get(document.storage_key);
        const checksum = createHash("sha256").update(stored.data).digest("hex");
        if (checksum !== document.checksum_sha256) {
          add("documents.checksum", `Stored bytes for document ${document.id} do not match the recorded checksum.`);
        }
      } catch {
        add("documents.storage_missing", `Stored bytes for document ${document.id} are missing.`);
      }
    }
  }

  /* ------------------------------ work and assignments ------------------- */
  const membership = permit.assigned_reviewer_id
    ? one<{ id: string }>(
        `SELECT m.id FROM memberships m
         WHERE m.user_id = ? AND m.municipality_id = ? AND m.status = 'active'`,
        [permit.assigned_reviewer_id, permit.municipality_id],
      )
    : null;
  if (permit.assigned_reviewer_id && !membership) {
    add("assignment.not_member", "The assigned reviewer is not an active member of this municipality.");
  }

  const staleTasks = all<{ id: string; assignee_id: string | null; permit_status: string; task_status: string }>(
    `SELECT t.id, t.assignee_id, p.status AS permit_status, t.status AS task_status
     FROM review_tasks t JOIN permits p ON p.id = t.permit_id
     WHERE t.permit_id = ? AND t.status = 'open'`,
    [permitId],
  );
  for (const task of staleTasks) {
    if (TERMINAL_STATUSES.has(task.permit_status) || task.permit_status === "APPROVED" || task.permit_status === "ISSUED") {
      add("tasks.open_on_closed", `Review task ${task.id} is open while the permit is ${task.permit_status}.`);
    }
    if (permit.assigned_reviewer_id && task.assignee_id && task.assignee_id !== permit.assigned_reviewer_id) {
      add("tasks.previous_assignee", `Review task ${task.id} is still open for a previous reviewer.`);
    }
  }

  /* ------------------------------ workflow runs -------------------------- */
  const badExecutions = all<{ id: string }>(
    `SELECT w.id FROM workflow_executions w
     LEFT JOIN permits p ON p.id = w.permit_id
     WHERE w.permit_id = ? AND (p.id IS NULL OR p.municipality_id != w.municipality_id)`,
    [permitId],
  );
  for (const execution of badExecutions) {
    add("workflow.foreign_permit", `Workflow execution ${execution.id} is not linked to this municipality's permit.`);
  }

  return found;
}

/** Check every permit in scope plus the tenant audit chain. */
export async function checkMunicipalityIntegrity(
  municipalityId: string,
  permitIds?: string[],
): Promise<MunicipalityIntegrity> {
  const ids =
    permitIds ??
    all<{ id: string }>("SELECT id FROM permits WHERE municipality_id = ? AND deleted_at IS NULL", [municipalityId]).map(
      (row) => row.id,
    );
  const violations: IntegrityViolation[] = [];
  for (const permitId of ids) {
    violations.push(...(await checkPermitIntegrity(permitId)));
  }
  const audit = verifyAuditChain(municipalityId);
  if (!audit.ok) {
    violations.push(violation("audit.chain", audit.message, null));
  }
  return { municipalityId, permitsChecked: ids.length, violations, audit };
}
