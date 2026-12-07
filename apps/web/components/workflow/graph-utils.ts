import type { Edge, Node } from "@xyflow/react";
import {
  NODE_META,
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowNodeType,
} from "@civiclayer/workflow-engine";

export type CivicNodeData = {
  label: string;
  nodeType: WorkflowNodeType;
  config: Record<string, unknown>;
  issues?: string[];
};

export type CivicFlowNode = Node<CivicNodeData, "civic">;

export const DEFAULT_CONFIG: Partial<Record<WorkflowNodeType, Record<string, unknown>>> = {
  start: {},
  application_submitted: {},
  check_documents: {
    required: ["site_plan", "floor_plan", "energy_documentation"],
    onMissing: "request_corrections",
  },
  run_ai_review: {
    agents: ["intake", "classification", "extraction", "retrieval", "compliance", "evidence_verification"],
  },
  apply_rules: { ruleSet: "cedarbrook-residential-v1" },
  assign_staff: { role: "plan_reviewer" },
  department_review: { department: "Building" },
  conditional_branch: { condition: "findings.confirmed > 0" },
  wait_for_applicant: { message: "Waiting for the applicant to revise the drawings." },
  draft_notification: { template: "correction_notice" },
  human_approval: { permission: "permit.issue", title: "Approve and issue permit" },
  schedule_inspection: { inspectionType: "footing" },
  update_record: { field: "status", value: "INSPECTION_PENDING" },
  end: {},
};

let counter = 0;
export function newNodeId(type: WorkflowNodeType): string {
  counter += 1;
  return `${type}_${Date.now().toString(36)}_${counter}`;
}

export function createFlowNode(type: WorkflowNodeType, position: { x: number; y: number }): CivicFlowNode {
  return {
    id: newNodeId(type),
    type: "civic",
    position,
    data: {
      label: NODE_META[type].label,
      nodeType: type,
      config: { ...(DEFAULT_CONFIG[type] ?? {}) },
    },
  };
}

export function toFlow(graph: WorkflowGraph): { nodes: CivicFlowNode[]; edges: Edge[] } {
  return {
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      type: "civic",
      position: node.position,
      data: {
        label: node.label,
        nodeType: node.type,
        config: node.config ?? {},
      },
    })),
    edges: graph.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      type: "smoothstep",
      animated: false,
    })),
  };
}

export function fromFlow(nodes: CivicFlowNode[], edges: Edge[]): WorkflowGraph {
  const workflowNodes: WorkflowNode[] = nodes.map((node) => ({
    id: node.id,
    type: node.data.nodeType,
    label: node.data.label,
    position: { x: Math.round(node.position.x), y: Math.round(node.position.y) },
    config: node.data.config ?? {},
  }));
  return {
    nodes: workflowNodes,
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      ...(edge.label ? { label: String(edge.label) } : {}),
    })),
  };
}

export function configSummary(type: WorkflowNodeType, config: Record<string, unknown>): string {
  switch (type) {
    case "assign_staff":
      return String(config.role ?? "No role selected");
    case "department_review":
      return String(config.department ?? "No department");
    case "run_ai_review":
      return Array.isArray(config.agents) ? `${config.agents.length} agents` : "No agents selected";
    case "apply_rules":
      return String(config.ruleSet ?? "No rule set");
    case "conditional_branch":
      return String(config.condition ?? "No condition");
    case "human_approval":
      return String(config.permission ?? "No permission");
    case "draft_notification":
      return String(config.template ?? "No template");
    case "schedule_inspection":
      return String(config.inspectionType ?? "No type");
    case "wait_for_applicant":
      return String(config.message ?? "No message");
    case "update_record":
      return String(config.field ?? "No field");
    case "check_documents":
      return Array.isArray(config.required) ? `${config.required.length} required documents` : "No checklist";
    default:
      return NODE_META[type].description;
  }
}

export function groupNodeTypes(): { group: "intake" | "review" | "decision" | "action"; label: string; types: WorkflowNodeType[] }[] {
  const groups: { group: "intake" | "review" | "decision" | "action"; label: string; types: WorkflowNodeType[] }[] = [
    { group: "intake", label: "Intake", types: [] },
    { group: "review", label: "Review and checks", types: [] },
    { group: "decision", label: "Decisions and waits", types: [] },
    { group: "action", label: "Actions", types: [] },
  ];
  for (const [type, meta] of Object.entries(NODE_META) as [WorkflowNodeType, (typeof NODE_META)[WorkflowNodeType]][]) {
    groups.find((group) => group.group === meta.group)?.types.push(type);
  }
  return groups;
}
