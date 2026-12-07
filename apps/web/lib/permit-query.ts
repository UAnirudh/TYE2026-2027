import "server-only";
import { all, count, type SqlParam } from "@civiclayer/database";
import type { SessionContext } from "./auth";

export const OPEN_STATUSES = [
  "SUBMITTED",
  "INTAKE_REVIEW",
  "INCOMPLETE",
  "ACCEPTED",
  "DEPARTMENT_REVIEW",
  "CORRECTIONS_REQUIRED",
  "RESUBMITTED",
  "FINAL_REVIEW",
  "APPROVED",
  "ISSUED",
  "INSPECTION_PENDING",
  "INSPECTIONS_IN_PROGRESS",
  "ON_HOLD",
  "APPEALED",
] as const;

export const SAVED_VIEWS = [
  { key: "all", label: "All permits" },
  { key: "mine", label: "My assigned" },
  { key: "unassigned", label: "Unassigned" },
  { key: "intake", label: "Awaiting intake" },
  { key: "review", label: "Under review" },
  { key: "corrections", label: "Awaiting corrections" },
  { key: "overdue", label: "Overdue" },
  { key: "ready", label: "Ready for issuance" },
  { key: "issued", label: "Issued" },
  { key: "closed", label: "Closed" },
] as const;

export type SavedViewKey = (typeof SAVED_VIEWS)[number]["key"];

export interface PermitRow {
  id: string;
  permit_number: string;
  address: string;
  city: string;
  applicant_name: string;
  applicant_email: string;
  type_name: string;
  type_code: string;
  department: string | null;
  status: string;
  reviewer: string | null;
  reviewer_id: string | null;
  submitted_at: string | null;
  target_review_at: string | null;
  pending_findings: number;
  last_activity: string;
  days_in_stage: number | null;
  priority: string;
  valuation_cents: number;
}

export interface PermitFilters {
  view?: string;
  q?: string;
  status?: string;
  department?: string;
  type?: string;
  assignee?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
}

export interface PermitListResult {
  rows: PermitRow[];
  total: number;
  page: number;
  pageSize: number;
}

const SORTS: Record<string, string> = {
  number: "p.permit_number",
  submitted: "p.submitted_at",
  target: "p.target_review_at",
  updated: "p.updated_at",
  applicant: "p.applicant_name",
  status: "p.status",
  findings: "pending_findings",
  age: "p.submitted_at",
};

function viewClause(view: string | undefined, session: SessionContext, params: SqlParam[]): string {
  switch (view) {
    case "mine":
      params.push(session.user.id);
      return "AND p.assigned_reviewer_id = ?";
    case "unassigned":
      params.push(...OPEN_STATUSES);
      return `AND p.assigned_reviewer_id IS NULL AND p.status IN (${OPEN_STATUSES.map(() => "?").join(",")})`;
    case "intake":
      return "AND p.status IN ('SUBMITTED','INTAKE_REVIEW','INCOMPLETE')";
    case "review":
      return "AND p.status IN ('ACCEPTED','DEPARTMENT_REVIEW','FINAL_REVIEW','RESUBMITTED')";
    case "corrections":
      return "AND p.status = 'CORRECTIONS_REQUIRED'";
    case "overdue":
      params.push(new Date().toISOString(), ...OPEN_STATUSES);
      return `AND p.target_review_at IS NOT NULL AND p.target_review_at < ? AND p.status IN (${OPEN_STATUSES.map(() => "?").join(",")})`;
    case "ready":
      return "AND p.status = 'APPROVED'";
    case "issued":
      return "AND p.status IN ('ISSUED','INSPECTION_PENDING','INSPECTIONS_IN_PROGRESS')";
    case "closed":
      return "AND p.status IN ('COMPLETED','WITHDRAWN','EXPIRED','DENIED')";
    default:
      return "";
  }
}

export function listPermits(session: SessionContext, filters: PermitFilters): PermitListResult {
  const params: SqlParam[] = [session.municipalityId ?? ""];
  const clauses: string[] = ["p.municipality_id = ?", "p.deleted_at IS NULL"];

  if (session.role === "applicant") {
    clauses.push("p.applicant_user_id = ?");
    params.push(session.user.id);
  }

  const view = viewClause(filters.view, session, params);
  if (view) clauses.push(view.replace(/^AND /, ""));

  if (filters.q?.trim()) {
    const like = `%${filters.q.trim().replace(/[%_]/g, (match) => `\\${match}`)}%`;
    clauses.push(
      "(p.permit_number LIKE ? ESCAPE '\\' OR pr.address_line1 LIKE ? ESCAPE '\\' OR p.applicant_name LIKE ? ESCAPE '\\' OR p.description LIKE ? ESCAPE '\\')",
    );
    params.push(like, like, like, like);
  }
  if (filters.status) {
    clauses.push("p.status = ?");
    params.push(filters.status);
  }
  if (filters.department) {
    clauses.push("p.assigned_department_id = ?");
    params.push(filters.department);
  }
  if (filters.type) {
    clauses.push("p.permit_type_id = ?");
    params.push(filters.type);
  }
  if (filters.assignee === "none") {
    clauses.push("p.assigned_reviewer_id IS NULL");
  } else if (filters.assignee) {
    clauses.push("p.assigned_reviewer_id = ?");
    params.push(filters.assignee);
  }

  const where = clauses.join(" AND ");
  const total = count(
    `SELECT COUNT(*) AS c FROM permits p
     JOIN properties pr ON pr.id = p.property_id
     LEFT JOIN permit_types t ON t.id = p.permit_type_id
     LEFT JOIN departments d ON d.id = p.assigned_department_id
     LEFT JOIN users u ON u.id = p.assigned_reviewer_id
     WHERE ${where}`,
    params,
  );

  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 25));
  const page = Math.max(1, filters.page ?? 1);
  const sortKey = SORTS[filters.sort ?? "updated"] ?? SORTS.updated;
  const direction = filters.sort === "number" || filters.sort === "applicant" ? "ASC" : "DESC";

  const rows = all<PermitRow>(
    `SELECT p.id, p.permit_number, pr.address_line1 AS address, pr.city, p.applicant_name, p.applicant_email,
            t.name AS type_name, t.code AS type_code, d.name AS department, p.status, u.name AS reviewer,
            p.assigned_reviewer_id AS reviewer_id, p.submitted_at, p.target_review_at,
            (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.reviewer_disposition = 'pending' AND f.superseded_at IS NULL) AS pending_findings,
            p.updated_at AS last_activity, p.priority, p.valuation_cents,
            CAST((julianday('now') - julianday(COALESCE(
              (SELECT MAX(h.created_at) FROM permit_status_history h WHERE h.permit_id = p.id), p.created_at
            ))) AS INTEGER) AS days_in_stage
     FROM permits p
     JOIN properties pr ON pr.id = p.property_id
     LEFT JOIN permit_types t ON t.id = p.permit_type_id
     LEFT JOIN departments d ON d.id = p.assigned_department_id
     LEFT JOIN users u ON u.id = p.assigned_reviewer_id
     WHERE ${where}
     ORDER BY ${sortKey} ${direction} NULLS LAST, p.updated_at DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return { rows, total, page, pageSize };
}

export function permitFilterOptions(municipalityId: string) {
  return {
    statuses: all<{ status: string; c: number }>(
      "SELECT status, COUNT(*) AS c FROM permits WHERE municipality_id = ? AND deleted_at IS NULL GROUP BY status ORDER BY c DESC",
      [municipalityId],
    ),
    departments: all<{ id: string; name: string }>(
      "SELECT id, name FROM departments WHERE municipality_id = ? ORDER BY name",
      [municipalityId],
    ),
    types: all<{ id: string; name: string }>(
      "SELECT id, name FROM permit_types WHERE municipality_id = ? AND enabled = 1 ORDER BY name",
      [municipalityId],
    ),
    reviewers: all<{ id: string; name: string }>(
      `SELECT DISTINCT u.id, u.name FROM users u JOIN memberships m ON m.user_id = u.id
       WHERE m.municipality_id = ? AND m.status = 'active' AND m.role IN ('plan_reviewer','department_manager','permit_technician','municipality_admin')
       ORDER BY u.name`,
      [municipalityId],
    ),
  };
}

/** CSV export for the filtered permit list. Exports every matching row. */
export function permitCsv(session: SessionContext, filters: PermitFilters): string {
  // listPermits caps a page at 100 rows, so walk the pages until the export is
  // complete rather than silently truncating the tenant's data.
  const pageSize = 100;
  const first = listPermits(session, { ...filters, page: 1, pageSize });
  const rows = [...first.rows];
  for (let page = 2; rows.length < first.total; page += 1) {
    const next = listPermits(session, { ...filters, page, pageSize });
    if (next.rows.length === 0) break;
    rows.push(...next.rows);
  }
  const header = [
    "Permit number",
    "Address",
    "City",
    "Applicant",
    "Type",
    "Department",
    "Status",
    "Reviewer",
    "Submitted",
    "Target review",
    "Open findings",
    "Valuation (USD)",
  ];
  const escape = (value: string | number | null | undefined) => {
    const text = value === null ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = rows.map((row) =>
    [
      row.permit_number,
      row.address,
      row.city,
      row.applicant_name,
      row.type_name,
      row.department,
      row.status,
      row.reviewer,
      row.submitted_at?.slice(0, 10),
      row.target_review_at?.slice(0, 10),
      row.pending_findings,
      (row.valuation_cents / 100).toFixed(2),
    ]
      .map(escape)
      .join(","),
  );
  return [header.map(escape).join(","), ...body].join("\n");
}
