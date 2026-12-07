"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CircleSlash,
  Loader2,
  PlayCircle,
  Save,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Select,
  Textarea,
  cn,
} from "@civiclayer/ui";
import { NODE_META, type ExecutionResult, type WorkflowGraph, type WorkflowNodeType, type WorkflowValidation } from "@civiclayer/workflow-engine";
import { CivicNode } from "./civic-node";
import {
  createFlowNode,
  fromFlow,
  groupNodeTypes,
  toFlow,
  type CivicFlowNode,
} from "./graph-utils";

const nodeTypes = { civic: CivicNode };

interface WorkflowCanvasProps {
  definitionId: string;
  name: string;
  description: string | null;
  status: string;
  initialGraph: WorkflowGraph;
  currentVersionNo: number;
  publishedVersionNo: number | null;
  canManage: boolean;
  canPublish: boolean;
}

type Busy = "save" | "validate" | "publish" | "test" | null;
type Panel = "node" | "validation" | "test";

async function requestJson<T>(url: string, method: string, body?: unknown): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!response.ok) {
    throw new Error(data.error?.message ?? `Request failed (${response.status}).`);
  }
  return data;
}

function ConfigField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <Field label={label} htmlFor={`cfg-${label.replace(/\s+/g, "-").toLowerCase()}`} hint={hint}>
      {children}
    </Field>
  );
}

function NodeConfigPanel({
  node,
  onChange,
}: {
  node: CivicFlowNode | null;
  onChange: (patch: { label?: string; config?: Record<string, unknown> }) => void;
}) {
  if (!node) {
    return (
      <div className="px-4 py-8 text-center">
        <CircleSlash className="mx-auto h-5 w-5 text-ink-subtle" aria-hidden />
        <p className="mt-2 text-xs font-medium text-ink">No node selected</p>
        <p className="mt-1 text-2xs leading-relaxed text-ink-subtle">
          Select a node on the canvas to edit its label and configuration. Drag a node from the palette to add it.
        </p>
      </div>
    );
  }
  const type = node.data.nodeType;
  const config = node.data.config ?? {};
  const set = (key: string, value: unknown) => onChange({ config: { ...config, [key]: value } });
  const listValue = (value: unknown) => (Array.isArray(value) ? value.join(", ") : "");

  return (
    <div className="space-y-3.5 px-3.5 py-3">
      <div>
        <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">
          {NODE_META[type].group} · {type.replace(/_/g, " ")}
        </p>
        <p className="mt-1 text-2xs leading-relaxed text-ink-muted">{NODE_META[type].description}</p>
      </div>
      <ConfigField label="Label">
        <Input value={node.data.label} onChange={(event) => onChange({ label: event.target.value })} maxLength={80} />
      </ConfigField>

      {type === "assign_staff" ? (
        <ConfigField label="Assign to role" hint="required">
          <Select value={String(config.role ?? "")} onChange={(event) => set("role", event.target.value)}>
            <option value="plan_reviewer">Plan reviewer</option>
            <option value="permit_technician">Permit technician</option>
            <option value="department_manager">Department manager</option>
            <option value="inspector">Inspector</option>
          </Select>
        </ConfigField>
      ) : null}

      {type === "department_review" ? (
        <ConfigField label="Department" hint="required">
          <Select value={String(config.department ?? "")} onChange={(event) => set("department", event.target.value)}>
            {["Building", "Planning", "Fire", "Public Works"].map((department) => (
              <option key={department} value={department}>
                {department}
              </option>
            ))}
          </Select>
        </ConfigField>
      ) : null}

      {type === "run_ai_review" ? (
        <ConfigField label="Agents to run" hint="comma separated">
          <Input
            value={listValue(config.agents)}
            onChange={(event) =>
              set(
                "agents",
                event.target.value
                  .split(",")
                  .map((value) => value.trim())
                  .filter(Boolean),
              )
            }
            placeholder="intake, compliance_review, evidence_verification"
          />
        </ConfigField>
      ) : null}

      {type === "apply_rules" ? (
        <ConfigField label="Rule set">
          <Input value={String(config.ruleSet ?? "")} onChange={(event) => set("ruleSet", event.target.value)} />
        </ConfigField>
      ) : null}

      {type === "human_approval" ? (
        <>
          <ConfigField label="Required permission" hint="enforced by the engine">
            <Select value={String(config.permission ?? "")} onChange={(event) => set("permission", event.target.value)}>
              <option value="permit.issue">permit.issue</option>
              <option value="permit.transition">permit.transition</option>
              <option value="permit.deny">permit.deny</option>
            </Select>
          </ConfigField>
          <ConfigField label="Decision title">
            <Input value={String(config.title ?? "")} onChange={(event) => set("title", event.target.value)} />
          </ConfigField>
          <p className="rounded-md border border-warning/20 bg-warning-soft px-2.5 py-2 text-2xs leading-relaxed text-warning">
            This node always pauses for an authorised person. Publishing a workflow without at least one human approval
            node is refused by the server.
          </p>
        </>
      ) : null}

      {type === "conditional_branch" ? (
        <>
          <ConfigField label="Condition" hint="safe expression">
            <Input value={String(config.condition ?? "")} onChange={(event) => set("condition", event.target.value)} />
          </ConfigField>
          <p className="text-2xs leading-relaxed text-ink-subtle">
            Supported: <code className="font-mono">key &gt; 0</code>, <code className="font-mono">status equals X</code>,
            joined with <code className="font-mono">&amp;&amp;</code>. Two outgoing edges are required; label them true and
            false.
          </p>
        </>
      ) : null}

      {type === "draft_notification" ? (
        <ConfigField label="Template">
          <Select value={String(config.template ?? "")} onChange={(event) => set("template", event.target.value)}>
            <option value="correction_notice">Correction notice</option>
            <option value="missing_documents">Missing documents</option>
            <option value="approval_notice">Approval notice</option>
          </Select>
        </ConfigField>
      ) : null}

      {type === "schedule_inspection" ? (
        <ConfigField label="Inspection type">
          <Select value={String(config.inspectionType ?? "")} onChange={(event) => set("inspectionType", event.target.value)}>
            <option value="footing">Footing</option>
            <option value="framing">Framing</option>
            <option value="final">Final</option>
          </Select>
        </ConfigField>
      ) : null}

      {type === "wait_for_applicant" ? (
        <ConfigField label="Wait message">
          <Textarea
            rows={3}
            value={String(config.message ?? "")}
            onChange={(event) => set("message", event.target.value)}
          />
        </ConfigField>
      ) : null}

      {type === "check_documents" ? (
        <ConfigField label="Required document categories" hint="comma separated">
          <Input
            value={listValue(config.required)}
            onChange={(event) =>
              set(
                "required",
                event.target.value
                  .split(",")
                  .map((value) => value.trim())
                  .filter(Boolean),
              )
            }
          />
        </ConfigField>
      ) : null}

      {type === "update_record" ? (
        <>
          <ConfigField label="Field">
            <Input value={String(config.field ?? "")} onChange={(event) => set("field", event.target.value)} />
          </ConfigField>
          <ConfigField label="Value">
            <Input value={String(config.value ?? "")} onChange={(event) => set("value", event.target.value)} />
          </ConfigField>
        </>
      ) : null}

      {["start", "application_submitted", "end"].includes(type) ? (
        <p className="rounded-md bg-surface-2 px-2.5 py-2 text-2xs leading-relaxed text-ink-muted">
          This node has no configuration. {type === "end" ? "It must not have outgoing connections." : "Connect it to the next step."}
        </p>
      ) : null}
    </div>
  );
}

function WorkflowCanvasInner({
  definitionId,
  name,
  description,
  status,
  initialGraph,
  currentVersionNo,
  publishedVersionNo,
  canManage,
  canPublish,
}: WorkflowCanvasProps) {
  const router = useRouter();
  const initial = React.useMemo(() => toFlow(initialGraph), [initialGraph]);
  const [nodes, setNodes, onNodesChangeBase] = useNodesState<CivicFlowNode>(initial.nodes);
  const [edges, setEdges, onEdgesChangeBase] = useEdgesState<Edge>(initial.edges);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [dirty, setDirty] = React.useState(false);
  const [busy, setBusy] = React.useState<Busy>(null);
  const [validation, setValidation] = React.useState<WorkflowValidation | null>(null);
  const [testResult, setTestResult] = React.useState<(ExecutionResult & { persisted: boolean; runId?: string }) | null>(null);
  const [message, setMessage] = React.useState<{ tone: "success" | "error" | "info"; text: string } | null>(null);
  const [panel, setPanel] = React.useState<Panel>("node");
  const [versionNo, setVersionNo] = React.useState(currentVersionNo);
  const [confirmPublish, setConfirmPublish] = React.useState(false);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow();

  const selected = nodes.find((node) => node.id === selectedId) ?? null;

  const onNodesChange = React.useCallback(
    (changes: NodeChange<CivicFlowNode>[]) => {
      onNodesChangeBase(changes);
      if (changes.some((change) => change.type !== "select" && change.type !== "dimensions")) setDirty(true);
    },
    [onNodesChangeBase],
  );
  const onEdgesChange = React.useCallback(
    (changes: EdgeChange<Edge>[]) => {
      onEdgesChangeBase(changes);
      if (changes.some((change) => change.type !== "select")) setDirty(true);
    },
    [onEdgesChangeBase],
  );

  const onConnect = React.useCallback(
    (connection: Connection) => {
      const source = nodes.find((node) => node.id === connection.source);
      const outgoing = edges.filter((edge) => edge.source === connection.source).length;
      const label =
        source?.data.nodeType === "conditional_branch" ? (outgoing === 0 ? "true" : "false") : undefined;
      setEdges((current) =>
        addEdge(
          {
            ...connection,
            id: `edge_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
            ...(label ? { label } : {}),
          },
          current,
        ),
      );
      setDirty(true);
    },
    [edges, nodes, setEdges],
  );

  function updateSelected(patch: { label?: string; config?: Record<string, unknown> }) {
    if (!selectedId) return;
    setNodes((current) =>
      current.map((node) =>
        node.id === selectedId
          ? {
              ...node,
              data: {
                ...node.data,
                ...(patch.label !== undefined ? { label: patch.label } : {}),
                ...(patch.config !== undefined ? { config: patch.config } : {}),
              },
            }
          : node,
      ),
    );
    setDirty(true);
  }

  function addNode(type: WorkflowNodeType, position?: { x: number; y: number }) {
    const node = createFlowNode(type, position ?? { x: 120 + nodes.length * 24, y: 120 + (nodes.length % 4) * 96 });
    setNodes((current) => [...current, node]);
    setSelectedId(node.id);
    setPanel("node");
    setDirty(true);
  }

  function onDragStart(event: React.DragEvent, type: WorkflowNodeType) {
    event.dataTransfer.setData("application/civic-node", type);
    event.dataTransfer.effectAllowed = "move";
  }

  function onDrop(event: React.DragEvent) {
    event.preventDefault();
    const type = event.dataTransfer.getData("application/civic-node") as WorkflowNodeType;
    if (!type || !(type in NODE_META)) return;
    const position = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    addNode(type, { x: position.x - 105, y: position.y - 30 });
  }

  const currentGraph = React.useCallback((): WorkflowGraph => fromFlow(nodes, edges), [nodes, edges]);

  async function save() {
    setBusy("save");
    setMessage(null);
    try {
      const result = await requestJson<{ versionNo: number; status: string }>(
        `/api/v1/workflows/${definitionId}`,
        "PATCH",
        { graph: currentGraph() },
      );
      setVersionNo(result.versionNo);
      setDirty(false);
      setMessage({ tone: "success", text: `Draft saved as version ${result.versionNo}.` });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function validate() {
    setBusy("validate");
    setMessage(null);
    try {
      const result = await requestJson<{ validation: WorkflowValidation }>(
        `/api/v1/workflows/${definitionId}/validate`,
        "POST",
        { graph: currentGraph() },
      );
      setValidation(result.validation);
      const issueByNode = new Map<string, string[]>();
      for (const issue of result.validation.issues) {
        if (!issue.nodeId) continue;
        issueByNode.set(issue.nodeId, [...(issueByNode.get(issue.nodeId) ?? []), issue.message]);
      }
      setNodes((current) =>
        current.map((node) => ({ ...node, data: { ...node.data, issues: issueByNode.get(node.id) ?? [] } })),
      );
      setPanel("validation");
      setMessage({
        tone: result.validation.valid ? "success" : "error",
        text: result.validation.valid
          ? `Definition is valid: ${result.validation.summary.nodes} nodes, ${result.validation.summary.edges} connections, ${result.validation.summary.approvals} human approval gate(s).`
          : `${result.validation.issues.length} blocking issue(s) found.`,
      });
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    setConfirmPublish(false);
    setBusy("publish");
    setMessage(null);
    try {
      const result = await requestJson<{ versionNo: number; validation: WorkflowValidation }>(
        `/api/v1/workflows/${definitionId}/publish`,
        "POST",
        { graph: currentGraph() },
      );
      setVersionNo(result.versionNo);
      setValidation(result.validation);
      setDirty(false);
      setMessage({ tone: "success", text: `Version ${result.versionNo} is published. New applications will use it.` });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function testRun() {
    setBusy("test");
    setMessage(null);
    setPanel("test");
    try {
      const result = await requestJson<ExecutionResult & { persisted: boolean; runId?: string }>(
        `/api/v1/workflows/${definitionId}/test`,
        "POST",
        { graph: currentGraph() },
      );
      setTestResult(result);
      setMessage({
        tone: result.status === "invalid" || result.status === "failed" ? "error" : "info",
        text:
          result.status === "paused"
            ? "Test execution paused at a human gate, which is the expected behaviour."
            : `Test execution finished with status "${result.status}".`,
      });
      router.refresh();
    } catch (error) {
      setMessage({ tone: "error", text: (error as Error).message });
    } finally {
      setBusy(null);
    }
  }

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (canManage && !busy) void save();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // The handler closes over the current graph, so it is re-bound when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, busy, nodes, edges]);

  const issueCount = validation ? validation.issues.length : 0;
  const warningCount = validation ? validation.warnings.length : 0;
  const approvalCount = nodes.filter((node) => node.data.nodeType === "human_approval").length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <a
            href="/staff/workflows"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-btn border border-line bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink"
            aria-label="Back to workflows"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </a>
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-semibold leading-tight tracking-[-0.02em]">{name}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-ink-subtle">
              <Badge tone={status === "published" ? "success" : "neutral"} size="sm">
                {status}
              </Badge>
              <span>Version {versionNo}{publishedVersionNo && publishedVersionNo !== versionNo ? ` · published v${publishedVersionNo}` : ""}</span>
              <span>· {nodes.length} nodes · {edges.length} connections · {approvalCount} human gate(s)</span>
              {dirty ? <span className="font-medium text-warning">· unsaved changes</span> : null}
            </p>
            {description ? <p className="mt-1 max-w-2xl text-xs text-ink-muted">{description}</p> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="sm" onClick={() => void validate()} loading={busy === "validate"} disabled={Boolean(busy)}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Validate
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void testRun()}
            loading={busy === "test"}
            disabled={!canManage || Boolean(busy)}
            title={canManage ? "Execute a deterministic dry run" : "Your role cannot run workflow tests"}
          >
            <PlayCircle className="h-3.5 w-3.5" aria-hidden /> Test run
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void save()}
            loading={busy === "save"}
            disabled={!canManage || Boolean(busy) || !dirty}
            title={canManage ? "Save a new draft version" : "Your role cannot edit workflows"}
          >
            <Save className="h-3.5 w-3.5" aria-hidden /> Save draft
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setConfirmPublish(true)}
            loading={busy === "publish"}
            disabled={!canPublish || Boolean(busy)}
            title={canPublish ? "Validate and publish" : "Only municipality administrators can publish"}
          >
            <UploadCloud className="h-3.5 w-3.5" aria-hidden /> Publish
          </Button>
        </div>
      </div>

      {message ? (
        <div
          role="status"
          className={cn(
            "flex items-start gap-2 rounded-md border px-3 py-2 text-xs",
            message.tone === "success" && "border-success/20 bg-success-soft text-success",
            message.tone === "error" && "border-danger/20 bg-danger-soft text-danger",
            message.tone === "info" && "border-info/20 bg-info-soft text-info",
          )}
        >
          {message.tone === "success" ? (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : message.tone === "error" ? (
            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          )}
          <span>{message.text}</span>
        </div>
      ) : null}

      <div className="grid gap-3 xl:grid-cols-[240px_minmax(0,1fr)_320px]">
        <Card className="order-2 xl:order-1">
          <CardHeader className="px-3.5 py-2.5">
            <div>
              <CardTitle className="text-[13px]">Components</CardTitle>
              <p className="text-2xs text-ink-subtle">Drag onto the canvas</p>
            </div>
          </CardHeader>
          <div className="scrollbar-thin max-h-[560px] space-y-3 overflow-y-auto px-2.5 py-2.5">
            {groupNodeTypes().map((group) => (
              <div key={group.group}>
                <p className="px-1 pb-1 text-2xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">
                  {group.label}
                </p>
                <ul className="space-y-1">
                  {group.types.map((type) => (
                    <li key={type}>
                      <button
                        type="button"
                        draggable={canManage}
                        onDragStart={(event) => onDragStart(event, type)}
                        onClick={() => addNode(type)}
                        disabled={!canManage}
                        className="w-full rounded-md border border-line bg-surface px-2 py-1.5 text-left transition-colors hover:border-brand/30 hover:bg-brand-soft/40 disabled:cursor-not-allowed disabled:opacity-60"
                        aria-label={`Add ${NODE_META[type].label} node`}
                      >
                        <span className="block text-[12px] font-medium text-ink">{NODE_META[type].label}</span>
                        <span className="mt-0.5 line-clamp-2 block text-2xs leading-snug text-ink-subtle">
                          {NODE_META[type].description}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>

        <Card className="order-1 overflow-hidden xl:order-2">
          <div
            ref={wrapRef}
            className="h-[520px] w-full bg-app sm:h-[560px]"
            onDrop={onDrop}
            onDragOver={(event) => {
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
            }}
            aria-label="Workflow canvas"
          >
            <ReactFlow<CivicFlowNode, Edge>
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => {
                setSelectedId(node.id);
                setPanel("node");
              }}
              onPaneClick={() => setSelectedId(null)}
              onNodesDelete={(deleted) => {
                if (deleted.some((node) => node.id === selectedId)) setSelectedId(null);
                setDirty(true);
              }}
              onEdgesDelete={() => setDirty(true)}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              minZoom={0.25}
              maxZoom={1.75}
              nodesDraggable={canManage}
              nodesConnectable={canManage}
              elementsSelectable
              deleteKeyCode={canManage ? ["Backspace", "Delete"] : null}
              defaultEdgeOptions={{
                type: "smoothstep",
                markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
              }}
              proOptions={{ hideAttribution: false }}
            >
              <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#CBD5E1" />
              <Controls showInteractive={false} />
              <MiniMap
                pannable
                zoomable
                className="!bottom-2 !right-2 !h-20 !w-32 rounded-md border border-line bg-surface"
                maskColor="rgba(241,245,249,0.7)"
              />
            </ReactFlow>
          </div>
          <div className="flex items-center justify-between border-t border-line px-3 py-1.5 text-2xs text-ink-subtle">
            <span>{canManage ? "Drag to connect nodes. Delete removes a selected node or connection." : "Read-only view: your role cannot edit workflows."}</span>
            <span aria-live="polite">{dirty ? "Unsaved changes" : "All changes saved"}</span>
          </div>
        </Card>

        <Card className="order-3">
          <div className="flex items-center gap-1 border-b border-line p-1.5" role="tablist" aria-label="Workflow side panel">
            {(
              [
                { key: "node", label: "Node" },
                { key: "validation", label: `Validation${issueCount ? ` (${issueCount})` : ""}` },
                { key: "test", label: "Test log" },
              ] as { key: Panel; label: string }[]
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={panel === tab.key}
                onClick={() => setPanel(tab.key)}
                className={cn(
                  "flex-1 rounded-md px-2 py-1.5 text-2xs font-medium transition-colors",
                  panel === tab.key ? "bg-surface-2 text-ink" : "text-ink-subtle hover:text-ink",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="scrollbar-thin max-h-[560px] overflow-y-auto">
            {panel === "node" ? (
              canManage ? (
                <NodeConfigPanel node={selected} onChange={updateSelected} />
              ) : (
                <div className="px-4 py-6">
                  <p className="text-xs font-medium text-ink">Read-only</p>
                  <p className="mt-1 text-2xs leading-relaxed text-ink-muted">
                    Your role can inspect this workflow but not change its configuration.
                  </p>
                  {selected ? (
                    <dl className="mt-3 space-y-2 text-2xs">
                      <div>
                        <dt className="font-medium text-ink">Label</dt>
                        <dd className="text-ink-muted">{selected.data.label}</dd>
                      </div>
                      <div>
                        <dt className="font-medium text-ink">Configuration</dt>
                        <dd className="whitespace-pre-wrap break-words font-mono text-[11px] text-ink-muted">
                          {JSON.stringify(selected.data.config, null, 2)}
                        </dd>
                      </div>
                    </dl>
                  ) : null}
                </div>
              )
            ) : null}

            {panel === "validation" ? (
              <div className="space-y-3 px-3.5 py-3">
                {!validation ? (
                  <p className="text-2xs leading-relaxed text-ink-muted">
                    Run validation to check start/end nodes, reachability, required configuration, branch edges, and
                    unbounded loops. Validation is evaluated by the server against the same engine that executes the
                    workflow.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={validation.valid ? "success" : "danger"} size="sm" dot>
                        {validation.valid ? "Valid" : `${validation.issues.length} error(s)`}
                      </Badge>
                      <Badge tone={warningCount ? "warning" : "neutral"} size="sm">
                        {warningCount} warning(s)
                      </Badge>
                      <span className="text-2xs text-ink-subtle">
                        {validation.summary.approvals} approval gate(s) · {validation.summary.cycles} loop(s)
                      </span>
                    </div>
                    {validation.issues.length === 0 && validation.warnings.length === 0 ? (
                      <p className="rounded-md border border-success/20 bg-success-soft px-2.5 py-2 text-2xs text-success">
                        No issues found.
                      </p>
                    ) : null}
                    {[...validation.issues, ...validation.warnings].map((issue, index) => (
                      <button
                        key={`${issue.code}-${index}`}
                        type="button"
                        onClick={() => {
                          if (issue.nodeId && nodes.some((node) => node.id === issue.nodeId)) {
                            setSelectedId(issue.nodeId);
                            setPanel("node");
                          }
                        }}
                        className={cn(
                          "block w-full rounded-md border px-2.5 py-2 text-left text-2xs leading-relaxed",
                          issue.severity === "error"
                            ? "border-danger/20 bg-danger-soft text-danger"
                            : "border-warning/20 bg-warning-soft text-warning",
                          issue.nodeId && "hover:brightness-[0.99]",
                        )}
                      >
                        <span className="font-semibold">{issue.severity === "error" ? "Error" : "Warning"}</span> ·{" "}
                        {issue.message}
                        {issue.nodeId ? <span className="mt-0.5 block opacity-70">Open node</span> : null}
                      </button>
                    ))}
                  </>
                )}
                <p className="border-t border-line pt-2 text-2xs leading-relaxed text-ink-subtle">
                  Publishing also requires at least one human approval node. The server re-validates on publish; the
                  canvas state alone is never trusted.
                </p>
              </div>
            ) : null}

            {panel === "test" ? (
              <div className="space-y-2 px-3.5 py-3">
                {!testResult ? (
                  <p className="text-2xs leading-relaxed text-ink-muted">
                    A test run executes the graph deterministically against synthetic facts. Waits are simulated,
                    human-approval nodes still pause, and no permit records are changed.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={
                          testResult.status === "completed"
                            ? "success"
                            : testResult.status === "paused"
                              ? "warning"
                              : "danger"
                        }
                        size="sm"
                        dot
                      >
                        {testResult.status}
                      </Badge>
                      <Badge tone="neutral" size="sm">
                        {testResult.persisted ? "execution recorded" : "not recorded"}
                      </Badge>
                    </div>
                    {testResult.pausedAt ? (
                      <p className="rounded-md border border-warning/20 bg-warning-soft px-2.5 py-2 text-2xs text-warning">
                        Paused at “{testResult.pausedAt.label}”: {testResult.pausedAt.reason}
                      </p>
                    ) : null}
                    {testResult.error ? (
                      <p className="rounded-md border border-danger/20 bg-danger-soft px-2.5 py-2 text-2xs text-danger">
                        {testResult.error}
                      </p>
                    ) : null}
                    <ol className="space-y-1.5">
                      {testResult.log.map((entry, index) => (
                        <li key={`${entry.nodeId}-${index}`} className="rounded-md border border-line px-2.5 py-1.5">
                          <span className="flex items-center justify-between gap-2 text-2xs">
                            <span className="font-medium text-ink">{entry.label}</span>
                            <span
                              className={cn(
                                "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                                entry.status === "completed" && "bg-success-soft text-success",
                                entry.status === "paused" && "bg-warning-soft text-warning",
                                entry.status === "simulated" && "bg-info-soft text-info",
                                entry.status === "failed" && "bg-danger-soft text-danger",
                                entry.status === "skipped" && "bg-surface-2 text-ink-subtle",
                              )}
                            >
                              {entry.status}
                            </span>
                          </span>
                          <span className="mt-0.5 block text-2xs leading-relaxed text-ink-muted">{entry.message}</span>
                        </li>
                      ))}
                    </ol>
                    {testResult.validation ? (
                      <p className="text-2xs text-ink-subtle">
                        {testResult.validation.summary.nodes} nodes · {testResult.validation.summary.edges} connections ·
                        test execution is not an approval.
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            ) : null}
          </div>
        </Card>
      </div>

      <Dialog open={confirmPublish} onOpenChange={setConfirmPublish}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Publish workflow?</DialogTitle>
            <DialogDescription>
              The server will validate the graph, require at least one human approval gate, save a new published
              version, and record an audit event. Version {versionNo + 1} will apply to newly submitted applications.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-line bg-surface-2 px-3 py-2 text-2xs text-ink-muted">
            {nodes.length} nodes · {edges.length} connections · {approvalCount} human approval gate(s)
            {dirty ? " · unsaved changes will be published as shown" : ""}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmPublish(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => void publish()} loading={busy === "publish"}>
              Publish version {versionNo + 1}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider>
      <WorkflowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}

export function WorkflowCanvasFallback() {
  return (
    <div className="flex h-[400px] items-center justify-center rounded-card border border-line bg-surface">
      <Loader2 className="h-4 w-4 animate-spin text-ink-subtle" aria-hidden />
    </div>
  );
}
