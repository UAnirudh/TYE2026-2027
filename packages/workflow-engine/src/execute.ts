import type { WorkflowEdge, WorkflowGraph, WorkflowNode } from "./types";
import { validateGraph } from "./validate";

export interface ExecutionActor {
  id: string;
  role: string;
  permissions: string[];
}

export interface ExecutionContext {
  facts: Record<string, string | number | boolean | null>;
  permit?: { id: string; number?: string; status?: string; valuationCents?: number };
  actor?: ExecutionActor;
  /** Test mode: continue past waits and record them as simulated. */
  simulate?: boolean;
  /** Permissions the simulated actor holds. */
  handlers?: Partial<{
    checkDocuments: (node: WorkflowNode) => Promise<{ complete: boolean; message: string }>;
    runAiReview: (node: WorkflowNode) => Promise<{ findings: number; message: string }>;
    applyRules: (node: WorkflowNode) => Promise<{ evaluated: number; failed: number; message: string }>;
    assignStaff: (node: WorkflowNode) => Promise<{ assignee: string; message: string }>;
    createTask: (node: WorkflowNode) => Promise<{ taskId: string; message: string }>;
    draftNotification: (node: WorkflowNode) => Promise<{ draftId: string; message: string }>;
    scheduleInspection: (node: WorkflowNode) => Promise<{ inspectionId: string; message: string }>;
    updateRecord: (node: WorkflowNode, field: string, value: unknown) => Promise<{ message: string }>;
  }>;
}

export interface ExecutionLogEntry {
  nodeId: string;
  label: string;
  type: string;
  status: "completed" | "paused" | "skipped" | "failed" | "simulated";
  message: string;
  at: string;
}

export interface ExecutionResult {
  status: "completed" | "paused" | "failed" | "invalid";
  log: ExecutionLogEntry[];
  pausedAt?: { nodeId: string; label: string; reason: string };
  error?: string;
  validation?: ReturnType<typeof validateGraph>;
}

/** Very small, safe expression language: `key op literal [&& ...]`. */
export function evaluateExpression(
  expression: string,
  facts: Record<string, unknown>,
): { value: boolean; explanation: string } {
  const parts = expression.split("&&").map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return { value: false, explanation: "Empty condition" };
  const results: string[] = [];

  for (const part of parts) {
    const match = part.match(/^([a-zA-Z0-9_.]+)\s*(>=|<=|!=|==|>|<|contains|equals)\s*(.+)$/);
    if (!match) {
      results.push(`unparsed: ${part}`);
      return { value: false, explanation: `Could not parse condition "${part}".` };
    }
    const [, key, op, rawValue] = match;
    const actual = facts[key];
    const literal = rawValue.trim().replace(/^['"]|['"]$/g, "");
    const asNumber = (v: unknown) => {
      if (typeof v === "number") return v;
      if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
      return null;
    };
    let met = false;
    switch (op) {
      case ">":
      case ">=":
      case "<":
      case "<=": {
        const a = asNumber(actual);
        const b = asNumber(literal);
        if (a === null || b === null) met = false;
        else if (op === ">") met = a > b;
        else if (op === ">=") met = a >= b;
        else if (op === "<") met = a < b;
        else met = a <= b;
        break;
      }
      case "==":
      case "equals":
        met = String(actual ?? "").toLowerCase() === literal.toLowerCase();
        break;
      case "!=":
        met = String(actual ?? "").toLowerCase() !== literal.toLowerCase();
        break;
      case "contains":
        met = String(actual ?? "").toLowerCase().includes(literal.toLowerCase());
        break;
    }
    results.push(`${key} ${op} ${literal} → ${met ? "true" : "false"} (actual: ${String(actual ?? "not set")})`);
  }

  return { value: results.every((r) => r.includes("→ true")), explanation: results.join("; ") };
}

function nextEdges(graph: WorkflowGraph, nodeId: string): WorkflowEdge[] {
  return graph.edges.filter((edge) => edge.source === nodeId);
}

/**
 * Execute a workflow deterministically from Start.
 *
 * The executor performs no writes itself; all side effects go through explicit
 * handlers so a test run can be dry. Nodes that represent legal decisions
 * always pause for a human unless an authorised actor is present.
 */
export async function executeWorkflow(
  graph: WorkflowGraph,
  context: ExecutionContext,
  options: { maxSteps?: number; now?: () => Date } = {},
): Promise<ExecutionResult> {
  const validation = validateGraph(graph);
  const log: ExecutionLogEntry[] = [];
  const now = options.now ?? (() => new Date());
  const ts = () => now().toISOString();

  if (!validation.valid) {
    return {
      status: "invalid",
      log: [],
      validation,
      error: validation.issues.map((i) => i.message).join(" "),
    };
  }

  const maxSteps = options.maxSteps ?? 100;
  const start = graph.nodes.find((n) => n.type === "start");
  if (!start) return { status: "invalid", log: [], error: "No start node found." };

  let current: WorkflowNode | undefined = start;
  let steps = 0;

  while (current && steps < maxSteps) {
    steps += 1;
    const node = current;
    const record = (status: ExecutionLogEntry["status"], message: string) =>
      log.push({ nodeId: node.id, label: node.label, type: node.type, status, message, at: ts() });

    switch (node.type) {
      case "start":
        record("completed", "Workflow started.");
        break;

      case "application_submitted":
        record(
          "completed",
          context.permit ? `Application ${context.permit.number ?? context.permit.id} is submitted.` : "No permit attached; treated as submitted.",
        );
        break;

      case "check_documents": {
        const result = (await context.handlers?.checkDocuments?.(node)) ?? {
          complete: true,
          message: "Document checklist evaluated by the default handler.",
        };
        record(result.complete ? "completed" : "paused", result.message);
        if (!result.complete && !context.simulate) {
          return {
            status: "paused",
            log,
            pausedAt: { nodeId: node.id, label: node.label, reason: "Required documents missing" },
            validation,
          };
        }
        break;
      }

      case "run_ai_review": {
        const result = (await context.handlers?.runAiReview?.(node)) ?? {
          findings: 0,
          message: "AI review queued (no handler attached in this execution).",
        };
        record("completed", `${result.message} Recommendations require human disposition.`);
        break;
      }

      case "apply_rules": {
        const result = (await context.handlers?.applyRules?.(node)) ?? {
          evaluated: 0,
          failed: 0,
          message: "Deterministic rules executed.",
        };
        record("completed", `${result.message} (${result.evaluated} evaluated, ${result.failed} failed).`);
        break;
      }

      case "assign_staff": {
        const role = String(node.config.role ?? "plan_reviewer");
        const result = (await context.handlers?.assignStaff?.(node)) ?? {
          assignee: role,
          message: `Assigned to the ${role.replace(/_/g, " ")} queue.`,
        };
        record("completed", result.message);
        break;
      }

      case "department_review": {
        const department = String(node.config.department ?? "Building");
        const result = (await context.handlers?.createTask?.(node)) ?? {
          taskId: "simulated",
          message: `${department} review task created.`,
        };
        record("completed", result.message);
        break;
      }

      case "conditional_branch": {
        const expression = String(node.config.condition ?? "");
        const { value, explanation } = evaluateExpression(expression, context.facts);
        record("completed", `Condition ${value ? "met" : "not met"}: ${explanation}`);
        const outgoing = nextEdges(graph, node.id);
        const labelled = (label: string) =>
          outgoing.find((edge) => (edge.label ?? "").toLowerCase() === label);
        const target = value
          ? (labelled("true") ?? outgoing[0])
          : (labelled("false") ?? outgoing[1] ?? outgoing[0]);
        if (target) {
          current = graph.nodes.find((n) => n.id === target.target);
          continue;
        }
        record("failed", "Branch had no matching outgoing edge.");
        return { status: "failed", log, error: "Branch had no matching outgoing edge.", validation };
      }

      case "wait_for_applicant": {
        const message = String(node.config.message ?? "Waiting for the applicant to respond.");
        if (context.simulate) {
          record("simulated", `${message} (test execution continued past the wait.)`);
        } else {
          record("paused", message);
          return { status: "paused", log, pausedAt: { nodeId: node.id, label: node.label, reason: message }, validation };
        }
        break;
      }

      case "draft_notification": {
        const result = (await context.handlers?.draftNotification?.(node)) ?? {
          draftId: "simulated",
          message: "Notification drafted for staff review.",
        };
        record("completed", `${result.message} Nothing was sent automatically.`);
        break;
      }

      case "human_approval": {
        const permission = String(node.config.permission ?? "permit.transition");
        const authorised = Boolean(
          context.actor && (context.actor.permissions.includes(permission) || context.actor.role === "municipality_admin"),
        );
        if (!authorised) {
          record("paused", `Awaiting a staff member with the "${permission}" permission.`);
          return {
            status: "paused",
            log,
            pausedAt: {
              nodeId: node.id,
              label: node.label,
              reason: `Requires permission: ${permission}`,
            },
            validation,
          };
        }
        record("completed", `Approved by ${context.actor?.id} under the "${permission}" permission.`);
        break;
      }

      case "schedule_inspection": {
        const type = String(node.config.inspectionType ?? "final");
        const result = (await context.handlers?.scheduleInspection?.(node)) ?? {
          inspectionId: "simulated",
          message: `${type} inspection requested.`,
        };
        record("completed", result.message);
        break;
      }

      case "update_record": {
        const field = String(node.config.field ?? "status");
        const value = node.config.value ?? null;
        const result = (await context.handlers?.updateRecord?.(node, field, value)) ?? {
          message: `Record update prepared for "${field}".`,
        };
        record("completed", result.message);
        break;
      }

      case "end":
        record("completed", "Workflow completed.");
        return { status: "completed", log, validation };

      default:
        record("failed", `Unsupported node type "${node.type}".`);
        return { status: "failed", log, error: `Unsupported node type`, validation };
    }

    const outgoing = nextEdges(graph, node.id);
    current = outgoing[0] ? graph.nodes.find((n) => n.id === outgoing[0].target) : undefined;
  }

  if (steps >= maxSteps) {
    return { status: "failed", log, error: `Execution exceeded ${maxSteps} steps.`, validation };
  }
  return { status: "completed", log, validation };
}
