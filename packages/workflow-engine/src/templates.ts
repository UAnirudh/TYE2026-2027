import type { WorkflowGraph, WorkflowNodeType } from "./types";

function node(
  id: string,
  type: WorkflowNodeType,
  label: string,
  x: number,
  y: number,
  config: Record<string, unknown> = {},
) {
  return { id, type, label, position: { x, y }, config };
}

/** Residential permit review — the default institutional workflow. */
export const RESIDENTIAL_REVIEW_WORKFLOW: WorkflowGraph = {
  nodes: [
    node("start", "start", "Start", 40, 200),
    node("submitted", "application_submitted", "Application submitted", 180, 200),
    node("docs", "check_documents", "Check required documents", 340, 200, {
      required: ["site_plan", "floor_plan", "energy_documentation"],
      onMissing: "request_corrections",
    }),
    node("ai", "run_ai_review", "Run AI review", 520, 200, {
      agents: ["intake", "classification", "extraction", "retrieval", "compliance", "evidence"],
    }),
    node("rules", "apply_rules", "Apply deterministic rules", 700, 200, {
      ruleSet: "cedarbrook-residential-v1",
    }),
    node("assign", "assign_staff", "Assign staff member", 880, 200, { role: "plan_reviewer" }),
    node("review", "department_review", "Department review", 1040, 200, { department: "Building" }),
    node("branch", "conditional_branch", "Any confirmed findings?", 1200, 200, {
      condition: "findings.confirmed > 0",
    }),
    node("corrections", "draft_notification", "Draft correction notice", 1360, 90, {
      template: "correction_notice",
    }),
    node("wait", "wait_for_applicant", "Wait for applicant", 1520, 90, {
      message: "Applicant responds with revisions.",
    }),
    node("approval", "human_approval", "Human approval", 1360, 320, {
      permission: "permit.issue",
      title: "Approve and issue permit",
    }),
    node("inspection", "schedule_inspection", "Schedule inspection", 1520, 320, {
      inspectionType: "footing",
    }),
    node("end", "end", "End", 1700, 320),
  ],
  edges: [
    { id: "e1", source: "start", target: "submitted" },
    { id: "e2", source: "submitted", target: "docs" },
    { id: "e3", source: "docs", target: "ai" },
    { id: "e4", source: "ai", target: "rules" },
    { id: "e5", source: "rules", target: "assign" },
    { id: "e6", source: "assign", target: "review" },
    { id: "e7", source: "review", target: "branch" },
    { id: "e8", source: "branch", target: "corrections", label: "true" },
    { id: "e9", source: "corrections", target: "wait" },
    { id: "e10", source: "wait", target: "review" },
    { id: "e11", source: "branch", target: "approval", label: "false" },
    { id: "e12", source: "approval", target: "inspection" },
    { id: "e13", source: "inspection", target: "end" },
  ],
};

/** Accessory dwelling unit fast track. */
export const ADU_FAST_TRACK_WORKFLOW: WorkflowGraph = {
  nodes: [
    node("start", "start", "Start", 40, 160),
    node("submitted", "application_submitted", "Application submitted", 200, 160),
    node("docs", "check_documents", "Check required documents", 380, 160, {
      required: ["site_plan", "floor_plan", "energy_documentation"],
    }),
    node("rules", "apply_rules", "Apply ADU rules", 560, 160, { ruleSet: "cedarbrook-adu-v1" }),
    node("review", "department_review", "Zoning review", 740, 160, { department: "Planning" }),
    node("approval", "human_approval", "Human approval", 920, 160, {
      permission: "permit.issue",
      title: "Approve ADU permit",
    }),
    node("end", "end", "End", 1100, 160),
  ],
  edges: [
    { id: "a1", source: "start", target: "submitted" },
    { id: "a2", source: "submitted", target: "docs" },
    { id: "a3", source: "docs", target: "rules" },
    { id: "a4", source: "rules", target: "review" },
    { id: "a5", source: "review", target: "approval" },
    { id: "a6", source: "approval", target: "end" },
  ],
};

export const WORKFLOW_TEMPLATES: { key: string; name: string; description: string; graph: WorkflowGraph }[] = [
  {
    key: "residential_review",
    name: "Residential permit review",
    description:
      "Intake, AI review, deterministic rules, departmental review, correction loop, human approval, and inspection scheduling.",
    graph: RESIDENTIAL_REVIEW_WORKFLOW,
  },
  {
    key: "adu_fast_track",
    name: "ADU fast track",
    description: "A shorter path for accessory dwelling units with zoning review and a single approval gate.",
    graph: ADU_FAST_TRACK_WORKFLOW,
  },
];
