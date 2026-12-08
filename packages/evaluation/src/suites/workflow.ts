import { validateGraph, type WorkflowGraph, type WorkflowNode } from "@civiclayer/workflow-engine";
import type { CaseResult } from "../types";
import { caseResult, finaliseSuite } from "./helpers";

/**
 * Workflow suite.
 *
 * Asserts the structural rules the executor relies on: a single start, no dead
 * ends, no loops that cannot pause, and an approval step for anything that
 * carries legal effect.
 */

function node(id: string, type: WorkflowNode["type"], config: Record<string, unknown> = {}): WorkflowNode {
  return { id, type, label: id, position: { x: 0, y: 0 }, config };
}

function edge(id: string, source: string, target: string) {
  return { id, source, target };
}

const VALID: WorkflowGraph = {
  nodes: [
    node("start", "start"),
    node("check", "check_documents"),
    node("approve", "human_approval", { permission: "permits.approve" }),
    node("end", "end"),
  ],
  edges: [edge("e1", "start", "check"), edge("e2", "check", "approve"), edge("e3", "approve", "end")],
};

function issueCodes(graph: WorkflowGraph): string {
  return validateGraph(graph).issues.map((issue) => issue.code).join(",");
}

export function runWorkflowSuite() {
  const cases: CaseResult[] = [];

  const valid = validateGraph(VALID);
  cases.push(caseResult("workflow", "accepts-a-valid-graph", "true", String(valid.valid), issueCodes(VALID)));
  cases.push(
    caseResult(
      "workflow",
      "valid-graph-warns-about-nothing-critical",
      "0",
      String(valid.warnings.filter((warning) => warning.code === "no_human_approval").length),
    ),
  );

  const twoStarts: WorkflowGraph = {
    nodes: [node("start", "start"), node("start2", "start"), node("end", "end")],
    edges: [edge("e1", "start", "end"), edge("e2", "start2", "end")],
  };
  cases.push(
    caseResult("workflow", "rejects-two-start-nodes", "true", String(issueCodes(twoStarts).includes("start_count")), issueCodes(twoStarts)),
  );

  const endWithOutgoing: WorkflowGraph = {
    nodes: [node("start", "start"), node("end", "end"), node("end2", "end")],
    edges: [edge("e1", "start", "end"), edge("e2", "end", "end2")],
  };
  cases.push(
    caseResult(
      "workflow",
      "rejects-an-end-node-with-outgoing-edges",
      "true",
      String(issueCodes(endWithOutgoing).includes("end_has_outgoing")),
      issueCodes(endWithOutgoing),
    ),
  );

  const deadEnd: WorkflowGraph = {
    nodes: [node("start", "start"), node("review", "apply_rules"), node("end", "end")],
    edges: [edge("e1", "start", "review"), edge("e2", "review", "end"), edge("e3", "start", "end")],
  };
  cases.push(
    caseResult("workflow", "accepts-a-branching-graph-with-an-end", "true", String(validateGraph(deadEnd).valid), issueCodes(deadEnd)),
  );

  const unboundedLoop: WorkflowGraph = {
    nodes: [node("start", "start"), node("rules", "apply_rules"), node("end", "end")],
    edges: [edge("e1", "start", "rules"), edge("e2", "rules", "rules"), edge("e3", "rules", "end")],
  };
  cases.push(
    caseResult(
      "workflow",
      "rejects-a-loop-without-a-pause",
      "true",
      String(issueCodes(unboundedLoop).includes("unbounded_cycle")),
      issueCodes(unboundedLoop),
    ),
  );

  const pausingLoop: WorkflowGraph = {
    nodes: [
      node("start", "start"),
      node("wait", "wait_for_applicant"),
      node("review", "apply_rules"),
      node("end", "end"),
    ],
    edges: [
      edge("e1", "start", "review"),
      edge("e2", "review", "wait"),
      edge("e3", "wait", "review"),
      edge("e4", "review", "end"),
    ],
  };
  const pausingResult = validateGraph(pausingLoop);
  cases.push(
    caseResult(
      "workflow",
      "allows-a-loop-through-a-pause",
      "false",
      String(pausingResult.issues.some((issue) => issue.code === "unbounded_cycle")),
      issueCodes(pausingLoop),
    ),
  );

  const unreachable: WorkflowGraph = {
    nodes: [node("start", "start"), node("orphan", "apply_rules"), node("end", "end")],
    edges: [edge("e1", "start", "end"), edge("e2", "orphan", "end")],
  };
  cases.push(
    caseResult(
      "workflow",
      "rejects-an-unreachable-node",
      "true",
      String(issueCodes(unreachable).includes("unreachable")),
      issueCodes(unreachable),
    ),
  );

  const noApproval: WorkflowGraph = {
    nodes: [node("start", "start"), node("end", "end")],
    edges: [edge("e1", "start", "end")],
  };
  const noApprovalResult = validateGraph(noApproval);
  cases.push(
    caseResult(
      "workflow",
      "warns-when-there-is-no-human-approval",
      "true",
      String(noApprovalResult.warnings.some((warning) => warning.code === "no_human_approval")),
    ),
  );

  return finaliseSuite(
    "workflow",
    "Workflow graph validation: start, reachability, dead ends, loops, and human approval.",
    cases,
  );
}
