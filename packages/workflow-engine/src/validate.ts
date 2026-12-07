import {
  NODE_META,
  WORKFLOW_NODE_TYPES,
  type WorkflowEdge,
  type WorkflowGraph,
  type WorkflowNode,
  type WorkflowNodeType,
  type WorkflowValidation,
  type WorkflowValidationIssue,
} from "./types";

const PAUSING_TYPES: WorkflowNodeType[] = ["wait_for_applicant", "human_approval"];

const REQUIRED_CONFIG: Partial<
  Record<WorkflowNodeType, { key: string; label: string; type: "string" | "string[]" | "number" }>
> = {
  assign_staff: { key: "role", label: "Role to assign", type: "string" },
  department_review: { key: "department", label: "Department", type: "string" },
  run_ai_review: { key: "agents", label: "Agents to run", type: "string[]" },
  human_approval: { key: "permission", label: "Required permission", type: "string" },
  conditional_branch: { key: "condition", label: "Condition expression", type: "string" },
  draft_notification: { key: "template", label: "Notification template", type: "string" },
  schedule_inspection: { key: "inspectionType", label: "Inspection type", type: "string" },
  update_record: { key: "field", label: "Field to update", type: "string" },
};

function adjacency(edges: WorkflowEdge[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of edges) {
    const list = map.get(edge.source) ?? [];
    list.push(edge.target);
    map.set(edge.source, list);
  }
  return map;
}

function findCycles(graph: WorkflowGraph): string[][] {
  const adj = adjacency(graph.edges);
  const cycles: string[][] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  const walk = (nodeId: string) => {
    if (visiting.has(nodeId)) {
      const start = stack.indexOf(nodeId);
      cycles.push(stack.slice(start).concat(nodeId));
      return;
    }
    if (visited.has(nodeId)) return;
    visiting.add(nodeId);
    stack.push(nodeId);
    for (const next of adj.get(nodeId) ?? []) walk(next);
    stack.pop();
    visiting.delete(nodeId);
    visited.add(nodeId);
  };

  for (const node of graph.nodes) walk(node.id);
  return cycles;
}

export function validateGraph(graph: WorkflowGraph): WorkflowValidation {
  const issues: WorkflowValidationIssue[] = [];
  const warnings: WorkflowValidationIssue[] = [];
  const nodeIds = new Set<string>();
  const byType = new Map<WorkflowNodeType, WorkflowNode[]>();

  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      issues.push({ code: "duplicate_node", nodeId: node.id, severity: "error", message: `Duplicate node id ${node.id}.` });
    }
    nodeIds.add(node.id);
    if (!(WORKFLOW_NODE_TYPES as readonly string[]).includes(node.type)) {
      issues.push({
        code: "unknown_node_type",
        nodeId: node.id,
        severity: "error",
        message: `Unknown node type "${node.type}".`,
      });
      continue;
    }
    const list = byType.get(node.type) ?? [];
    list.push(node);
    byType.set(node.type, list);

    const required = REQUIRED_CONFIG[node.type];
    if (required) {
      const value = node.config?.[required.key];
      if (required.type === "string[]") {
        if (!Array.isArray(value) || value.length === 0) {
          issues.push({
            code: "missing_config",
            nodeId: node.id,
            severity: "error",
            message: `${NODE_META[node.type].label} requires "${required.label}".`,
          });
        }
      } else if (value === undefined || value === null || value === "") {
        issues.push({
          code: "missing_config",
          nodeId: node.id,
          severity: "error",
          message: `${NODE_META[node.type].label} requires "${required.label}".`,
        });
      }
    }
  }

  const starts = byType.get("start") ?? [];
  const ends = byType.get("end") ?? [];
  if (starts.length !== 1) {
    issues.push({
      code: "start_count",
      severity: "error",
      message: `A workflow must have exactly one start node (found ${starts.length}).`,
    });
  }
  if (ends.length === 0) {
    issues.push({ code: "end_missing", severity: "error", message: "A workflow must have at least one end node." });
  }

  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      issues.push({
        code: "dangling_edge",
        nodeId: edge.source,
        severity: "error",
        message: `Edge ${edge.id} connects a node that does not exist.`,
      });
    }
  }

  const adj = adjacency(graph.edges);
  const inbound = new Map<string, number>();
  for (const edge of graph.edges) {
    inbound.set(edge.target, (inbound.get(edge.target) ?? 0) + 1);
  }

  for (const node of graph.nodes) {
    const outgoing = adj.get(node.id) ?? [];
    if (node.type === "end") {
      if (outgoing.length > 0) {
        issues.push({
          code: "end_has_outgoing",
          nodeId: node.id,
          severity: "error",
          message: "End nodes cannot have outgoing connections.",
        });
      }
      continue;
    }
    if (outgoing.length === 0) {
      issues.push({
        code: "dead_end",
        nodeId: node.id,
        severity: "error",
        message: `"${node.label}" has no outgoing connection, so execution would stop without ending.`,
      });
    }
    if (node.type === "conditional_branch" && outgoing.length !== 2) {
      issues.push({
        code: "branch_edges",
        nodeId: node.id,
        severity: "error",
        message: "A conditional branch needs exactly two outgoing connections (true and false).",
      });
    }
    if (node.type !== "start" && (inbound.get(node.id) ?? 0) === 0) {
      issues.push({
        code: "unreachable",
        nodeId: node.id,
        severity: "error",
        message: `"${node.label}" is not reachable from any other node.`,
      });
    }
    if (node.type === "start" && (inbound.get(node.id) ?? 0) > 0) {
      issues.push({
        code: "start_inbound",
        nodeId: node.id,
        severity: "error",
        message: "The start node cannot have incoming connections.",
      });
    }
  }

  // Reachability from start
  const start = starts[0];
  if (start) {
    const seen = new Set<string>();
    const queue = [start.id];
    while (queue.length) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const next of adj.get(id) ?? []) queue.push(next);
    }
    for (const node of graph.nodes) {
      if (!seen.has(node.id)) {
        issues.push({
          code: "unreachable",
          nodeId: node.id,
          severity: "error",
          message: `"${node.label}" cannot be reached from Start.`,
        });
      }
    }
  }

  const cycles = findCycles(graph);
  for (const cycle of cycles) {
    const cycleNodes = cycle
      .map((id) => graph.nodes.find((n) => n.id === id))
      .filter((n): n is WorkflowNode => Boolean(n));
    const hasPause = cycleNodes.some((n) => PAUSING_TYPES.includes(n.type));
    if (!hasPause) {
      issues.push({
        code: "unbounded_cycle",
        severity: "error",
        message:
          "The workflow contains a loop without a wait or human approval step. Loops must pass through a pause so execution cannot spin.",
      });
    }
  }

  const decisions = byType.get("human_approval") ?? [];
  if (decisions.length === 0) {
    warnings.push({
      code: "no_human_approval",
      severity: "warning",
      message:
        "This workflow has no human approval node. Permits cannot be approved, denied, or issued without one.",
    });
  }
  if (!byType.has("run_ai_review") && !byType.has("apply_rules")) {
    warnings.push({
      code: "no_checks",
      severity: "warning",
      message: "No AI review or rules node is configured; no compliance checks will run.",
    });
  }

  return {
    valid: issues.length === 0,
    issues,
    warnings,
    summary: {
      nodes: graph.nodes.length,
      edges: graph.edges.length,
      approvals: decisions.length,
      cycles: cycles.length,
    },
  };
}
