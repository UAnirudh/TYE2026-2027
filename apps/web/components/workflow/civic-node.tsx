"use client";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  AlertTriangle,
  BookMarked,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GitBranch,
  Hourglass,
  MessageSquare,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Workflow,
} from "lucide-react";
import { cn } from "@civiclayer/ui";
import type { WorkflowNodeType } from "@civiclayer/workflow-engine";
import type { CivicFlowNode } from "./graph-utils";

const ICONS: Record<WorkflowNodeType, typeof Play> = {
  start: Play,
  application_submitted: FileCheck2,
  check_documents: ClipboardCheck,
  run_ai_review: Sparkles,
  apply_rules: SlidersHorizontal,
  assign_staff: UserCheck,
  department_review: Workflow,
  conditional_branch: GitBranch,
  wait_for_applicant: Hourglass,
  draft_notification: MessageSquare,
  human_approval: ShieldCheck,
  schedule_inspection: CalendarCheck,
  update_record: BookMarked,
  end: CheckCircle2,
};

const TONES: Record<WorkflowNodeType, string> = {
  start: "border-ink/20 bg-surface",
  application_submitted: "border-info/30 bg-info-soft/60",
  check_documents: "border-info/30 bg-info-soft/50",
  run_ai_review: "border-brand/30 bg-brand-soft/60",
  apply_rules: "border-brand/30 bg-brand-soft/50",
  assign_staff: "border-line bg-surface",
  department_review: "border-brand/25 bg-surface",
  conditional_branch: "border-warning/30 bg-warning-soft/60",
  wait_for_applicant: "border-warning/30 bg-warning-soft/50",
  draft_notification: "border-line bg-surface",
  human_approval: "border-warning/40 bg-warning-soft/70",
  schedule_inspection: "border-line bg-surface",
  update_record: "border-line bg-surface",
  end: "border-success/30 bg-success-soft/60",
};

export function CivicNode({ data, selected }: NodeProps<CivicFlowNode>) {
  const Icon = ICONS[data.nodeType] ?? Play;
  const issues = data.issues ?? [];
  return (
    <div
      className={cn(
        "w-[210px] rounded-lg border bg-surface px-3 py-2.5 shadow-card transition-shadow",
        TONES[data.nodeType],
        selected && "ring-2 ring-brand/40",
        issues.length > 0 && "border-danger/50",
      )}
    >
      {data.nodeType !== "start" ? <Handle type="target" position={Position.Left} className="!h-2 !w-2 !bg-brand" /> : null}
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface/80 text-ink-muted ring-1 ring-line">
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-semibold leading-tight text-ink">{data.label}</p>
          <p className="mt-0.5 truncate text-2xs capitalize text-ink-subtle">{data.nodeType.replace(/_/g, " ")}</p>
        </div>
        {issues.length > 0 ? <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-danger" aria-label="Validation issue" /> : null}
      </div>
      {data.nodeType !== "end" ? <Handle type="source" position={Position.Right} className="!h-2 !w-2 !bg-brand" /> : null}
    </div>
  );
}
