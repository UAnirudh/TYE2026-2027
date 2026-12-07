export const WORKFLOW_NODE_TYPES = [
  "start",
  "application_submitted",
  "check_documents",
  "run_ai_review",
  "apply_rules",
  "assign_staff",
  "department_review",
  "conditional_branch",
  "wait_for_applicant",
  "draft_notification",
  "human_approval",
  "schedule_inspection",
  "update_record",
  "end",
] as const;

export type WorkflowNodeType = (typeof WORKFLOW_NODE_TYPES)[number];

export interface WorkflowNode {
  id: string;
  type: WorkflowNodeType;
  label: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export const NODE_META: Record<
  WorkflowNodeType,
  { label: string; description: string; group: "intake" | "review" | "decision" | "action" }
> = {
  start: { label: "Start", description: "Entry point for the workflow.", group: "intake" },
  application_submitted: {
    label: "Application submitted",
    description: "Waits for an application to be submitted.",
    group: "intake",
  },
  check_documents: {
    label: "Check required documents",
    description: "Evaluates the application's required document checklist.",
    group: "intake",
  },
  run_ai_review: {
    label: "Run AI review",
    description: "Queues the document review pipeline. Produces recommendations only.",
    group: "review",
  },
  apply_rules: {
    label: "Apply deterministic rules",
    description: "Runs configured compliance rules against verified facts.",
    group: "review",
  },
  assign_staff: {
    label: "Assign staff member",
    description: "Routes the permit to a staff role or queue.",
    group: "action",
  },
  department_review: {
    label: "Department review",
    description: "Creates a departmental review task.",
    group: "review",
  },
  conditional_branch: {
    label: "Conditional branch",
    description: "Branches on a fact expression. Requires true/false edges.",
    group: "decision",
  },
  wait_for_applicant: {
    label: "Wait for applicant",
    description: "Pauses until the applicant responds or uploads revisions.",
    group: "decision",
  },
  draft_notification: {
    label: "Draft notification",
    description: "Drafts a message for staff approval. Never sends automatically.",
    group: "action",
  },
  human_approval: {
    label: "Human approval",
    description: "Requires an authorised staff member to confirm. Always pauses for a human.",
    group: "decision",
  },
  schedule_inspection: {
    label: "Schedule inspection",
    description: "Creates an inspection request after issuance.",
    group: "action",
  },
  update_record: {
    label: "Update record",
    description: "Sets an allowed field on the permit record.",
    group: "action",
  },
  end: { label: "End", description: "Terminal node.", group: "action" },
};

export interface WorkflowValidationIssue {
  severity: "error" | "warning";
  nodeId?: string;
  message: string;
  code: string;
}

export interface WorkflowValidation {
  valid: boolean;
  issues: WorkflowValidationIssue[];
  warnings: WorkflowValidationIssue[];
  summary: { nodes: number; edges: number; approvals: number; cycles: number };
}
