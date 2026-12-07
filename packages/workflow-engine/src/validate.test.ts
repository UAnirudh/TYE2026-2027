import { describe, expect, it } from "vitest";
import { validateGraph } from "./validate";
import { ADU_FAST_TRACK_WORKFLOW, RESIDENTIAL_REVIEW_WORKFLOW } from "./templates";
import type { WorkflowGraph } from "./types";

describe("workflow validation", () => {
  it("accepts the shipped templates", () => {
    for (const template of [RESIDENTIAL_REVIEW_WORKFLOW, ADU_FAST_TRACK_WORKFLOW]) {
      const result = validateGraph(template);
      expect(result.valid, result.issues.map((issue) => issue.message).join("; ")).toBe(true);
    }
  });

  it("requires a human approval node to be present for a permit workflow", () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, config: {} },
        { id: "end", type: "end", label: "End", position: { x: 200, y: 0 }, config: {} },
      ],
      edges: [{ id: "e1", source: "start", target: "end" }],
    };
    const result = validateGraph(graph);
    expect(result.valid).toBe(true);
    expect(result.warnings.map((warning) => warning.code)).toContain("no_human_approval");
  });

  it("rejects dangling edges, dead ends, and missing start nodes", () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, config: {} },
        { id: "review", type: "department_review", label: "Review", position: { x: 100, y: 0 }, config: { department: "planning" } },
      ],
      edges: [{ id: "e1", source: "start", target: "ghost" }],
    };
    const result = validateGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["end_missing", "dangling_edge", "dead_end"]));
  });

  it("rejects an unbounded loop without a pause", () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, config: {} },
        { id: "review", type: "department_review", label: "Review", position: { x: 100, y: 0 }, config: { department: "planning" } },
        { id: "end", type: "end", label: "End", position: { x: 200, y: 0 }, config: {} },
      ],
      edges: [
        { id: "e1", source: "start", target: "review" },
        { id: "e2", source: "review", target: "review" },
        { id: "e3", source: "review", target: "end" },
      ],
    };
    const result = validateGraph(graph);
    expect(result.issues.some((issue) => issue.code === "unbounded_cycle")).toBe(true);
  });

  it("requires configuration for an approval permission", () => {
    const graph: WorkflowGraph = {
      nodes: [
        { id: "start", type: "start", label: "Start", position: { x: 0, y: 0 }, config: {} },
        { id: "approve", type: "human_approval", label: "Approve", position: { x: 100, y: 0 }, config: {} },
        { id: "end", type: "end", label: "End", position: { x: 200, y: 0 }, config: {} },
      ],
      edges: [
        { id: "e1", source: "start", target: "approve" },
        { id: "e2", source: "approve", target: "end" },
      ],
    };
    const result = validateGraph(graph);
    expect(result.valid).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain("missing_config");
  });
});
