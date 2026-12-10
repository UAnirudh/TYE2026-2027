/**
 * Permit lifecycle.
 *
 * The state machine is deliberately conservative: AI never moves a permit into
 * a legally significant state. Transitions that carry legal weight require a
 * role that is allowed to exercise that authority, and most require a reason.
 */

export const PERMIT_STATUSES = [
  "DRAFT",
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
  "COMPLETED",
  "WITHDRAWN",
  "EXPIRED",
  "DENIED",
  "ON_HOLD",
  "APPEALED",
] as const;

export type PermitStatus = (typeof PERMIT_STATUSES)[number];

export const TERMINAL_STATUSES: readonly PermitStatus[] = [
  "COMPLETED",
  "WITHDRAWN",
  "EXPIRED",
  "DENIED",
];

export const STATUS_LABELS: Record<PermitStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  INTAKE_REVIEW: "Intake review",
  INCOMPLETE: "Incomplete",
  ACCEPTED: "Accepted",
  DEPARTMENT_REVIEW: "Department review",
  CORRECTIONS_REQUIRED: "Corrections required",
  RESUBMITTED: "Resubmitted",
  FINAL_REVIEW: "Final review",
  APPROVED: "Approved",
  ISSUED: "Issued",
  INSPECTION_PENDING: "Inspection pending",
  INSPECTIONS_IN_PROGRESS: "Inspections in progress",
  COMPLETED: "Completed",
  WITHDRAWN: "Withdrawn",
  EXPIRED: "Expired",
  DENIED: "Denied",
  ON_HOLD: "On hold",
  APPEALED: "Appealed",
};

/** Statuses that mean a human must act before the permit can move. */
export const APPLICANT_ACTION_STATUSES: readonly PermitStatus[] = [
  "INCOMPLETE",
  "CORRECTIONS_REQUIRED",
];

/** A permit is only inspection-requestable after issuance. */
export const INSPECTION_REQUESTABLE_STATUSES: readonly PermitStatus[] = [
  "ISSUED",
  "INSPECTION_PENDING",
  "INSPECTIONS_IN_PROGRESS",
];

export type StatusTone =
  | "neutral"
  | "info"
  | "warning"
  | "danger"
  | "success"
  | "brand";

export const STATUS_TONE: Record<PermitStatus, StatusTone> = {
  DRAFT: "neutral",
  SUBMITTED: "info",
  INTAKE_REVIEW: "info",
  INCOMPLETE: "warning",
  ACCEPTED: "info",
  DEPARTMENT_REVIEW: "brand",
  CORRECTIONS_REQUIRED: "warning",
  RESUBMITTED: "info",
  FINAL_REVIEW: "brand",
  APPROVED: "success",
  ISSUED: "success",
  INSPECTION_PENDING: "info",
  INSPECTIONS_IN_PROGRESS: "info",
  COMPLETED: "success",
  WITHDRAWN: "neutral",
  EXPIRED: "neutral",
  DENIED: "danger",
  ON_HOLD: "warning",
  APPEALED: "warning",
};

export type TransitionTrigger =
  | "applicant.submit"
  | "applicant.resubmit"
  | "applicant.withdraw"
  | "applicant.appeal"
  | "staff.begin_intake"
  | "staff.mark_incomplete"
  | "staff.accept"
  | "staff.begin_review"
  | "staff.request_corrections"
  | "staff.final_review"
  | "official.approve"
  | "official.deny"
  | "official.issue"
  | "system.schedule_inspections"
  | "inspector.start_inspections"
  | "inspector.complete_project"
  | "staff.place_on_hold"
  | "staff.release_hold"
  | "system.expire";

export interface TransitionDefinition {
  trigger: TransitionTrigger;
  from: readonly PermitStatus[];
  to: PermitStatus;
  label: string;
  /** Role keys allowed to perform this transition. */
  roles: readonly string[];
  requiresReason: boolean;
  /** Legal decision: must always be performed by a human with authority. */
  legalDecision?: boolean;
  description: string;
}

export const TRANSITIONS: readonly TransitionDefinition[] = [
  {
    trigger: "applicant.submit",
    from: ["DRAFT"],
    to: "SUBMITTED",
    label: "Submit application",
    roles: ["applicant", "municipality_admin", "permit_technician"],
    requiresReason: false,
    description: "Applicant submits a complete application package for intake.",
  },
  {
    trigger: "staff.begin_intake",
    from: ["SUBMITTED"],
    to: "INTAKE_REVIEW",
    label: "Begin intake review",
    roles: ["permit_technician", "municipality_admin"],
    requiresReason: false,
    description: "Intake technician starts completeness and fee review.",
  },
  {
    trigger: "staff.mark_incomplete",
    from: ["INTAKE_REVIEW"],
    to: "INCOMPLETE",
    label: "Mark incomplete",
    roles: ["permit_technician", "municipality_admin"],
    requiresReason: true,
    description: "Intake identifies missing or invalid materials.",
  },
  {
    trigger: "staff.accept",
    from: ["INTAKE_REVIEW"],
    to: "ACCEPTED",
    label: "Accept application",
    roles: ["permit_technician", "municipality_admin"],
    requiresReason: false,
    description: "Application is deemed complete and ready for departmental review.",
  },
  {
    trigger: "staff.begin_review",
    from: ["ACCEPTED", "RESUBMITTED"],
    to: "DEPARTMENT_REVIEW",
    label: "Begin department review",
    roles: ["permit_technician", "plan_reviewer", "department_manager", "municipality_admin"],
    requiresReason: false,
    description: "Assigned departments begin plan and zoning review.",
  },
  {
    trigger: "staff.request_corrections",
    from: ["DEPARTMENT_REVIEW"],
    to: "CORRECTIONS_REQUIRED",
    label: "Issue correction notice",
    roles: ["plan_reviewer", "department_manager", "municipality_admin", "permit_technician"],
    requiresReason: false,
    description: "Reviewer sends confirmed findings to the applicant as a correction notice.",
  },
  {
    trigger: "applicant.resubmit",
    from: ["CORRECTIONS_REQUIRED", "INCOMPLETE"],
    to: "RESUBMITTED",
    label: "Submit corrections",
    roles: ["applicant", "permit_technician", "municipality_admin"],
    requiresReason: true,
    description: "Applicant responds to a correction notice and uploads revisions.",
  },
  {
    trigger: "staff.final_review",
    from: ["DEPARTMENT_REVIEW"],
    to: "FINAL_REVIEW",
    label: "Advance to final review",
    roles: ["plan_reviewer", "department_manager", "municipality_admin"],
    requiresReason: false,
    description: "All departmental reviews are complete; final checks remain.",
  },
  {
    trigger: "official.approve",
    from: ["FINAL_REVIEW"],
    to: "APPROVED",
    label: "Approve permit",
    roles: ["municipality_admin", "department_manager"],
    requiresReason: true,
    legalDecision: true,
    description: "A building official with delegated authority approves the permit.",
  },
  {
    trigger: "official.issue",
    from: ["APPROVED"],
    to: "ISSUED",
    label: "Issue permit",
    roles: ["municipality_admin", "department_manager"],
    requiresReason: false,
    legalDecision: true,
    description: "Permit is issued. Fees must be settled and approval recorded.",
  },
  {
    trigger: "system.schedule_inspections",
    from: ["ISSUED"],
    to: "INSPECTION_PENDING",
    label: "Open inspections",
    roles: ["inspector", "permit_technician", "municipality_admin"],
    requiresReason: false,
    description: "Issuance opens the inspection phase of the permit.",
  },
  {
    trigger: "inspector.start_inspections",
    from: ["INSPECTION_PENDING"],
    to: "INSPECTIONS_IN_PROGRESS",
    label: "Start inspections",
    roles: ["inspector", "municipality_admin"],
    requiresReason: false,
    description: "An authorized inspector begins field inspections.",
  },
  {
    trigger: "inspector.complete_project",
    from: ["INSPECTIONS_IN_PROGRESS"],
    to: "COMPLETED",
    label: "Complete permit",
    roles: ["inspector", "municipality_admin"],
    requiresReason: true,
    legalDecision: true,
    description: "Final inspection passed and the project record is closed.",
  },
  {
    trigger: "official.deny",
    from: ["DEPARTMENT_REVIEW", "FINAL_REVIEW", "ON_HOLD"],
    to: "DENIED",
    label: "Deny permit",
    roles: ["municipality_admin", "department_manager"],
    requiresReason: true,
    legalDecision: true,
    description: "A denial requires authority, a written reason, and is appealable.",
  },
  {
    trigger: "staff.place_on_hold",
    from: [
      "SUBMITTED",
      "INTAKE_REVIEW",
      "ACCEPTED",
      "DEPARTMENT_REVIEW",
      "FINAL_REVIEW",
      "CORRECTIONS_REQUIRED",
      "ISSUED",
    ],
    to: "ON_HOLD",
    label: "Place on hold",
    roles: ["permit_technician", "plan_reviewer", "department_manager", "municipality_admin"],
    requiresReason: true,
    description: "Pause processing for a documented administrative reason.",
  },
  {
    trigger: "staff.release_hold",
    from: ["ON_HOLD"],
    to: "DEPARTMENT_REVIEW",
    label: "Release hold",
    roles: ["department_manager", "municipality_admin"],
    requiresReason: true,
    description: "Resume review after the hold reason is cleared.",
  },
  {
    trigger: "applicant.withdraw",
    // Withdrawal stays available while the application is under review. Only a
    // decision (APPROVED/DENIED) or a terminal state closes the option.
    from: [
      "DRAFT",
      "SUBMITTED",
      "INTAKE_REVIEW",
      "INCOMPLETE",
      "ACCEPTED",
      "DEPARTMENT_REVIEW",
      "CORRECTIONS_REQUIRED",
      "RESUBMITTED",
      "FINAL_REVIEW",
      "ON_HOLD",
    ],
    to: "WITHDRAWN",
    label: "Withdraw application",
    roles: ["applicant", "municipality_admin"],
    requiresReason: true,
    description: "Applicant withdraws the application. The record is retained.",
  },
  {
    trigger: "applicant.appeal",
    from: ["DENIED", "CORRECTIONS_REQUIRED"],
    to: "APPEALED",
    label: "File appeal",
    roles: ["applicant", "permit_technician", "municipality_admin"],
    requiresReason: true,
    description: "Applicant invokes the administrative appeal process.",
  },
  {
    trigger: "system.expire",
    from: ["APPROVED", "ISSUED"],
    to: "EXPIRED",
    label: "Expire permit",
    roles: ["municipality_admin", "system"],
    requiresReason: true,
    description: "Permit has passed its expiration date without completion.",
  },
];

export function transitionsFrom(status: PermitStatus): TransitionDefinition[] {
  return TRANSITIONS.filter((t) => t.from.includes(status));
}

export function findTransition(
  status: PermitStatus,
  trigger: TransitionTrigger,
): TransitionDefinition | undefined {
  return TRANSITIONS.find((t) => t.trigger === trigger && t.from.includes(status));
}

export function availableTransitionsForRole(
  status: PermitStatus,
  role: string,
): TransitionDefinition[] {
  return transitionsFrom(status).filter(
    (t) => t.roles.includes(role) || t.roles.includes("municipality_admin") === false
      ? t.roles.includes(role)
      : false,
  );
}

/** Permit stages used for pipeline visualisations, in processing order. */
export const LIFECYCLE_STAGES: { label: string; statuses: PermitStatus[] }[] = [
  { label: "Application", statuses: ["DRAFT", "SUBMITTED", "INCOMPLETE"] },
  { label: "Intake", statuses: ["INTAKE_REVIEW", "ACCEPTED"] },
  { label: "Review", statuses: ["DEPARTMENT_REVIEW", "CORRECTIONS_REQUIRED", "RESUBMITTED", "FINAL_REVIEW"] },
  { label: "Decision", statuses: ["APPROVED", "ISSUED", "DENIED", "WITHDRAWN", "EXPIRED", "ON_HOLD", "APPEALED"] },
  { label: "Inspections", statuses: ["INSPECTION_PENDING", "INSPECTIONS_IN_PROGRESS", "COMPLETED"] },
];
