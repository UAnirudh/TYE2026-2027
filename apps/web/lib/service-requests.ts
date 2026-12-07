import "server-only";
import { randomInt } from "node:crypto";
import { all, count, nowIso, one, run, tx, uid } from "@civiclayer/database";
import type { SqlParam } from "@civiclayer/database";
import { appendAuditEvent, notify } from "@civiclayer/database";
import type { SessionContext } from "./auth";
import {
  PRIORITY_TARGET_HOURS,
  REQUEST_CATEGORIES,
  SERVICE_REQUEST_TRANSITIONS,
  categoryLabel,
  classifyServiceRequest,
  statusLabel,
  distanceMetres,
  type ServicePriority,
  type ServiceRequestStatus,
} from "./service-request-catalog";

export interface ServiceRequestRow {
  id: string;
  municipality_id: string;
  reference: string;
  category: string;
  description: string;
  address_line1: string;
  city: string;
  state: string;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  status: ServiceRequestStatus;
  priority: ServicePriority;
  department_id: string | null;
  assigned_to: string | null;
  reporter_name: string | null;
  reporter_email: string | null;
  reporter_phone: string | null;
  is_anonymous: number;
  ai_category: string | null;
  ai_confidence_label: string | null;
  ai_summary: string | null;
  duplicate_of: string | null;
  resolution_note: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
}

export interface StaffRequestRow extends ServiceRequestRow {
  department_name: string | null;
  assignee_name: string | null;
  duplicate_reference: string | null;
}

const CATEGORY_KEYS = new Set(REQUEST_CATEGORIES.map((category) => category.key));

export function findPotentialDuplicate(input: {
  municipalityId: string;
  category: string;
  addressLine1: string;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}): { id: string; reference: string; status: string; created_at: string; distance: number | null } | null {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const candidates = all<ServiceRequestRow>(
    `SELECT * FROM service_requests
     WHERE municipality_id = ? AND category = ? AND created_at >= ? AND deleted_at IS NULL
       AND status NOT IN ('closed','rejected')
     ORDER BY created_at DESC LIMIT 50`,
    [input.municipalityId, input.category, since],
  );
  const normalizedAddress = input.addressLine1.trim().toLowerCase();
  for (const candidate of candidates) {
    const sameAddress = candidate.address_line1.trim().toLowerCase() === normalizedAddress;
    let distance: number | null = null;
    if (
      input.latitude !== null &&
      input.latitude !== undefined &&
      input.longitude !== null &&
      input.longitude !== undefined &&
      candidate.latitude !== null &&
      candidate.longitude !== null
    ) {
      distance = distanceMetres(
        { lat: input.latitude, lng: input.longitude },
        { lat: candidate.latitude, lng: candidate.longitude },
      );
    }
    if (sameAddress || (distance !== null && distance <= 300)) {
      return { id: candidate.id, reference: candidate.reference, status: candidate.status, created_at: candidate.created_at, distance };
    }
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/* Creation                                                                     */
/* -------------------------------------------------------------------------- */

function makeReference(municipalityId: string): string {
  const year = new Date().getFullYear();
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 6; attempt += 1) {
    let suffix = "";
    for (let i = 0; i < 5; i += 1) suffix += alphabet[randomInt(alphabet.length)];
    const reference = `SR-${year}-${suffix}`;
    const exists = one<{ id: string }>("SELECT id FROM service_requests WHERE municipality_id = ? AND reference = ?", [
      municipalityId,
      reference,
    ]);
    if (!exists) return reference;
  }
  return `SR-${year}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export interface CreateServiceRequestInput {
  municipalityId: string;
  category: string;
  description: string;
  addressLine1: string;
  city: string;
  state: string;
  postalCode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  reporterName?: string | null;
  reporterEmail?: string | null;
  reporterPhone?: string | null;
  anonymous?: boolean;
}

export interface CreateServiceRequestResult {
  id: string;
  reference: string;
  status: string;
  category: string;
  priority: string;
  createdAt: string;
  aiSuggestion: { category: string; confidence: string; summary: string; matched: string[] };
  duplicate: { reference: string; status: string } | null;
  routing: { departmentName: string | null };
}

export function createServiceRequest(input: CreateServiceRequestInput): CreateServiceRequestResult {
  if (!CATEGORY_KEYS.has(input.category)) {
    throw new Error("Unknown service request category.");
  }
  const now = nowIso();
  const id = uid("sr");
  const reference = makeReference(input.municipalityId);
  const anonymous = Boolean(input.anonymous);
  const description = input.description.trim();
  const classification = classifyServiceRequest(description, input.category, Boolean(input.latitude && input.longitude));

  const department = one<{ id: string; name: string }>(
    "SELECT d.id, d.name FROM departments d WHERE d.municipality_id = ? AND d.code = ?",
    [input.municipalityId, classification.departmentCode],
  );

  const duplicate = findPotentialDuplicate({
    municipalityId: input.municipalityId,
    category: classification.category,
    addressLine1: input.addressLine1,
    postalCode: input.postalCode,
    latitude: input.latitude,
    longitude: input.longitude,
  });

  tx(() => {
    run(
      `INSERT INTO service_requests (id, municipality_id, reference, category, description, address_line1, city, state, postal_code,
        latitude, longitude, status, priority, department_id, assigned_to, reporter_name, reporter_email, reporter_phone,
        is_anonymous, ai_category, ai_confidence_label, ai_summary, duplicate_of, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', 'normal', ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.municipalityId,
        reference,
        classification.category,
        description,
        input.addressLine1.trim(),
        input.city.trim(),
        input.state.trim().toUpperCase(),
        input.postalCode?.trim() || null,
        input.latitude ?? null,
        input.longitude ?? null,
        department?.id ?? null,
        anonymous ? null : input.reporterName?.trim() || null,
        anonymous ? null : input.reporterEmail?.trim().toLowerCase() || null,
        anonymous ? null : input.reporterPhone?.trim() || null,
        anonymous ? 1 : 0,
        classification.category,
        classification.confidence,
        classification.summary,
        duplicate?.id ?? null,
        now,
        now,
      ],
    );
    run(
      `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
       VALUES (?, ?, NULL, 'Resident', 'submitted', 'public', ?, ?)`,
      [
        uid("sre"),
        id,
        `Request received as ${categoryLabel(classification.category)}. A staff member will review it. This is not an emergency service.`,
        now,
      ],
    );
    if (duplicate) {
      run(
        `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
         VALUES (?, ?, NULL, 'CivicLayer', 'duplicate_suggestion', 'internal', ?, ?)`,
        [uid("sre"), id, `Possible duplicate of ${duplicate.reference} (${duplicate.status}). Suggested by rule-based matching; not confirmed.`, now],
      );
    }
  });

  appendAuditEvent({
    municipalityId: input.municipalityId,
    actorUserId: null,
    actorRole: "resident",
    action: "service_request.created",
    entityType: "service_request",
    entityId: id,
    metadata: { reference, category: classification.category, anonymous, duplicateOf: duplicate?.reference ?? null },
  });

  return {
    id,
    reference,
    status: "submitted",
    category: classification.category,
    priority: "normal",
    createdAt: now,
    aiSuggestion: {
      category: classification.category,
      confidence: classification.confidence,
      summary: classification.summary,
      matched: classification.matched,
    },
    duplicate: duplicate ? { reference: duplicate.reference, status: duplicate.status } : null,
    routing: { departmentName: department?.name ?? null },
  };
}

/* -------------------------------------------------------------------------- */
/* Public tracking                                                              */
/* -------------------------------------------------------------------------- */

export interface PublicTrackingResult {
  reference: string;
  category: string;
  categoryLabel: string;
  status: string;
  statusLabel: string;
  addressLine1: string;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  resolutionNote: string | null;
  events: { body: string; createdAt: string; kind: string }[];
}

export function trackServiceRequest(
  municipalityId: string,
  reference: string,
  contact: string,
): PublicTrackingResult | null {
  const request = one<ServiceRequestRow>(
    "SELECT * FROM service_requests WHERE municipality_id = ? AND reference = ? AND deleted_at IS NULL",
    [municipalityId, reference.trim().toUpperCase()],
  );
  if (!request) return null;

  const normalized = contact.trim().toLowerCase();
  if (!request.is_anonymous) {
    const emailMatches = request.reporter_email && request.reporter_email.toLowerCase() === normalized;
    const postalMatches = request.postal_code && request.postal_code.trim() === normalized;
    const phoneMatches = request.reporter_phone && request.reporter_phone.replace(/\D/g, "") === normalized.replace(/\D/g, "");
    if (!emailMatches && !postalMatches && !phoneMatches) return null;
  }

  const events = all<{ body: string; created_at: string; kind: string }>(
    `SELECT body, created_at, kind FROM service_request_events
     WHERE request_id = ? AND visibility = 'public' ORDER BY created_at ASC`,
    [request.id],
  );

  return {
    reference: request.reference,
    category: request.category,
    categoryLabel: categoryLabel(request.category),
    status: request.status,
            statusLabel: statusLabel(request.status),
    addressLine1: request.address_line1,
    createdAt: request.created_at,
    updatedAt: request.updated_at,
    closedAt: request.closed_at,
    resolutionNote: request.resolution_note,
    events: events.map((event) => ({ body: event.body, createdAt: event.created_at, kind: event.kind })),
  };
}

/* -------------------------------------------------------------------------- */
/* Staff list and updates                                                       */
/* -------------------------------------------------------------------------- */

export interface StaffRequestFilters {
  status?: string;
  category?: string;
  department?: string;
  priority?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export function listStaffServiceRequests(
  municipalityId: string,
  filters: StaffRequestFilters,
): { rows: StaffRequestRow[]; total: number; page: number; pageSize: number } {
  const clauses = ["r.municipality_id = ?", "r.deleted_at IS NULL"];
  const params: SqlParam[] = [municipalityId];
  if (filters.status && filters.status !== "open") {
    clauses.push("r.status = ?");
    params.push(filters.status);
  }
  if (filters.status === "open") {
    clauses.push("r.status NOT IN ('closed','rejected','resolved')");
  }
  if (filters.category) {
    clauses.push("r.category = ?");
    params.push(filters.category);
  }
  if (filters.department) {
    clauses.push("r.department_id = ?");
    params.push(filters.department);
  }
  if (filters.priority) {
    clauses.push("r.priority = ?");
    params.push(filters.priority);
  }
  if (filters.q?.trim()) {
    const like = `%${filters.q.trim().replace(/[%_]/g, (match) => `\\${match}`)}%`;
    clauses.push("(r.reference LIKE ? ESCAPE '\\' OR r.address_line1 LIKE ? ESCAPE '\\' OR r.description LIKE ? ESCAPE '\\')");
    params.push(like, like, like);
  }
  const where = clauses.join(" AND ");
  const total = count(`SELECT COUNT(*) AS c FROM service_requests r WHERE ${where}`, params);
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));
  const rows = all<StaffRequestRow>(
    `SELECT r.*, d.name AS department_name, u.name AS assignee_name, dup.reference AS duplicate_reference
     FROM service_requests r
     LEFT JOIN departments d ON d.id = r.department_id
     LEFT JOIN users u ON u.id = r.assigned_to
     LEFT JOIN service_requests dup ON dup.id = r.duplicate_of
     WHERE ${where}
     ORDER BY CASE r.status WHEN 'submitted' THEN 0 WHEN 'triaged' THEN 1 WHEN 'assigned' THEN 2 WHEN 'in_progress' THEN 3 ELSE 4 END,
              CASE r.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
              r.created_at ASC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return { rows, total, page, pageSize };
}

export function serviceRequestDetail(municipalityId: string, id: string): StaffRequestRow | null {
  return one<StaffRequestRow>(
    `SELECT r.*, d.name AS department_name, u.name AS assignee_name, dup.reference AS duplicate_reference
     FROM service_requests r
     LEFT JOIN departments d ON d.id = r.department_id
     LEFT JOIN users u ON u.id = r.assigned_to
     LEFT JOIN service_requests dup ON dup.id = r.duplicate_of
     WHERE r.id = ? AND r.municipality_id = ? AND r.deleted_at IS NULL`,
    [id, municipalityId],
  );
}

export interface UpdateServiceRequestInput {
  status?: string;
  priority?: string;
  departmentId?: string | null;
  assignedTo?: string | null;
  resolutionNote?: string | null;
  note?: string | null;
  noteVisibility?: "internal" | "public";
}

export function updateServiceRequest(
  session: SessionContext,
  id: string,
  input: UpdateServiceRequestInput,
): { request: StaffRequestRow; changed: string[] } {
  const municipalityId = session.municipalityId ?? "";
  const request = serviceRequestDetail(municipalityId, id);
  if (!request) throw new Error("not_found");

  const changed: string[] = [];
  const now = nowIso();

  if (input.status && input.status !== request.status) {
    const allowed = SERVICE_REQUEST_TRANSITIONS[request.status as ServiceRequestStatus] ?? [];
    if (!allowed.includes(input.status as ServiceRequestStatus)) {
      throw new Error(`invalid_transition:${request.status}->${input.status}`);
    }
    if ((input.status === "resolved" || input.status === "rejected") && !(input.resolutionNote ?? "").trim()) {
      throw new Error("resolution_required");
    }
    changed.push(`status:${request.status}->${input.status}`);
  }

  if (input.priority && !["low", "normal", "high", "urgent"].includes(input.priority)) {
    throw new Error("invalid_priority");
  }
  if (input.departmentId) {
    const department = one<{ id: string }>("SELECT id FROM departments WHERE id = ? AND municipality_id = ?", [
      input.departmentId,
      municipalityId,
    ]);
    if (!department) throw new Error("invalid_department");
  }
  if (input.assignedTo) {
    const assignee = one<{ id: string }>(
      "SELECT u.id FROM users u JOIN memberships m ON m.user_id = u.id WHERE u.id = ? AND m.municipality_id = ? AND m.status = 'active'",
      [input.assignedTo, municipalityId],
    );
    if (!assignee) throw new Error("invalid_assignee");
  }

  const nextStatus = (input.status ?? request.status) as ServiceRequestStatus;
  const statusChanged = nextStatus !== request.status;
  const closes = nextStatus === "resolved" || nextStatus === "closed" || nextStatus === "rejected";
  const closingNow = statusChanged && closes;

  tx(() => {
    run(
      `UPDATE service_requests SET
        status = ?, priority = ?, department_id = ?, assigned_to = ?, resolution_note = COALESCE(?, resolution_note),
        closed_at = CASE WHEN ? THEN ? ELSE closed_at END, updated_at = ?
       WHERE id = ? AND municipality_id = ?`,
      [
        nextStatus,
        input.priority ?? request.priority,
        input.departmentId === undefined ? request.department_id : input.departmentId,
        input.assignedTo === undefined ? request.assigned_to : input.assignedTo,
        input.resolutionNote?.trim() || null,
        closingNow ? 1 : 0,
        now,
        now,
        request.id,
        municipalityId,
      ],
    );

    if (statusChanged) {
      run(
        `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
         VALUES (?, ?, ?, ?, 'status_change', 'public', ?, ?)`,
        [
          uid("sre"),
          request.id,
          session.user.id,
          session.user.name,
          `${request.status === "submitted" ? "Request received" : request.status.replace(/_/g, " ")} → ${nextStatus.replace(/_/g, " ")}.`,
          now,
        ],
      );
    }
    if (input.note?.trim()) {
      run(
        `INSERT INTO service_request_events (id, request_id, actor_user_id, actor_label, kind, visibility, body, created_at)
         VALUES (?, ?, ?, ?, 'note', ?, ?, ?)`,
        [
          uid("sre"),
          request.id,
          session.user.id,
          session.user.name,
          input.noteVisibility === "public" ? "public" : "internal",
          input.note.trim(),
          now,
        ],
      );
      changed.push("note");
    }
  });

  appendAuditEvent({
    municipalityId,
    actorUserId: session.user.id,
    actorRole: session.role,
    action: "service_request.updated",
    entityType: "service_request",
    entityId: request.id,
    metadata: { changed, status: nextStatus },
  });

  if (request.reporter_email && !request.is_anonymous) {
    const reporter = one<{ id: string }>("SELECT id FROM users WHERE email = ?", [request.reporter_email]);
    if (reporter) {
      notify({
        userId: reporter.id,
        municipalityId,
        kind: nextStatus === "resolved" || nextStatus === "closed" ? "success" : "info",
        title: `Request ${request.reference} updated`,
        body: `Status: ${nextStatus.replace(/_/g, " ")}.`,
        link: `/311?reference=${request.reference}`,
      });
    }
  }

  return { request: serviceRequestDetail(municipalityId, id) as StaffRequestRow, changed };
}

export function serviceRequestEvents(requestId: string) {
  return all<{
    id: string;
    kind: string;
    visibility: string;
    body: string;
    created_at: string;
    actor_label: string | null;
    actor_name: string | null;
  }>(
    `SELECT e.id, e.kind, e.visibility, e.body, e.created_at, e.actor_label, u.name AS actor_name
     FROM service_request_events e LEFT JOIN users u ON u.id = e.actor_user_id
     WHERE e.request_id = ? ORDER BY e.created_at ASC`,
    [requestId],
  );
}

export function serviceRequestStats(municipalityId: string) {
  const byStatus = all<{ status: string; c: number }>(
    "SELECT status, COUNT(*) AS c FROM service_requests WHERE municipality_id = ? AND deleted_at IS NULL GROUP BY status",
    [municipalityId],
  );
  const statusMap = Object.fromEntries(byStatus.map((row) => [row.status, row.c]));
  const open = byStatus
    .filter((row) => !["closed", "rejected", "resolved"].includes(row.status))
    .reduce((sum, row) => sum + row.c, 0);
  const resolved = all<{ created_at: string; closed_at: string | null }>(
    `SELECT created_at, closed_at FROM service_requests
     WHERE municipality_id = ? AND deleted_at IS NULL AND status IN ('resolved','closed') AND closed_at IS NOT NULL`,
    [municipalityId],
  );
  const hours = resolved
    .map((row) => (new Date(row.closed_at!).getTime() - new Date(row.created_at).getTime()) / 3_600_000)
    .filter((value) => value >= 0)
    .sort((a, b) => a - b);
  const medianHours = hours.length
    ? hours.length % 2 === 0
      ? (hours[hours.length / 2 - 1] + hours[hours.length / 2]) / 2
      : hours[Math.floor(hours.length / 2)]
    : null;

  const openRows = all<{ priority: string; created_at: string }>(
    `SELECT priority, created_at FROM service_requests
     WHERE municipality_id = ? AND deleted_at IS NULL AND status NOT IN ('closed','rejected','resolved')`,
    [municipalityId],
  );
  const overdue = openRows.filter((row) => {
    const target = PRIORITY_TARGET_HOURS[(row.priority as ServicePriority) ?? "normal"] ?? PRIORITY_TARGET_HOURS.normal;
    return Date.now() - new Date(row.created_at).getTime() > target * 3_600_000;
  }).length;

  return {
    open,
    overdue,
    resolved: (statusMap.resolved ?? 0) + (statusMap.closed ?? 0),
    medianResolutionHours: medianHours,
    byStatus: statusMap,
    total: byStatus.reduce((sum, row) => sum + row.c, 0),
  };
}

export function resolveMunicipalityIdBySlug(slug: string): string | null {
  return one<{ id: string }>("SELECT id FROM municipalities WHERE slug = ? AND deleted_at IS NULL", [slug])?.id ?? null;
}

export function requestForStaffEditor(municipalityId: string) {
  return {
    departments: all<{ id: string; name: string }>(
      "SELECT id, name FROM departments WHERE municipality_id = ? ORDER BY name",
      [municipalityId],
    ),
    staff: all<{ id: string; name: string; role: string }>(
      `SELECT u.id, u.name, m.role FROM users u JOIN memberships m ON m.user_id = u.id
       WHERE m.municipality_id = ? AND m.status = 'active'
         AND m.role IN ('municipality_admin','department_manager','permit_technician','plan_reviewer','inspector')
       ORDER BY u.name`,
      [municipalityId],
    ),
  };
}
