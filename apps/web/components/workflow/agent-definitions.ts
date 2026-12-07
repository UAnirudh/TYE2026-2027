import type { LucideIcon } from "lucide-react";
import {
  BookMarked,
  Bot,
  ClipboardCheck,
  FileSearch,
  FileStack,
  GitBranch,
  MessageSquare,
  PenLine,
  ShieldCheck,
} from "lucide-react";

/**
 * Static, versioned descriptions of the nine CivicLayer agents.
 *
 * These definitions are intentionally code, not database rows: they describe
 * the contract each agent is allowed to honour. Per-tenant enablement, model
 * choice, timeout and cost ceiling live in `agent_configurations`; this demo
 * surfaces those values read-only and never stores provider credentials.
 */
export type AgentStage =
  | "intake"
  | "extraction"
  | "retrieval"
  | "assessment"
  | "communication"
  | "orchestration"
  | "verification";

export interface AgentDefinition {
  key: string;
  name: string;
  stage: AgentStage;
  summary: string;
  inputSchema: string;
  outputSchema: string;
  tools: string[];
  permissions: string[];
  timeoutMs: number;
  maxCostCents: number;
  retry: string;
  model: string;
  version: string;
  guardrails: string[];
  icon: LucideIcon;
}

export const AGENT_DEFINITIONS: AgentDefinition[] = [
  {
    key: "intake",
    name: "Intake Agent",
    stage: "intake",
    summary:
      "Checks that an application has the required fields and documents for its permit type before an reviewer sees it.",
    inputSchema: "{ permitId, permitTypeKey, documents[] }",
    outputSchema: "{ complete: boolean, missing: string[], notes: string[] }",
    tools: ["read:permit", "read:permit_type", "read:document_metadata"],
    permissions: ["permit.read.assigned", "document.read"],
    timeoutMs: 15_000,
    maxCostCents: 1,
    retry: "No retries; deterministic checklist only.",
    model: "deterministic (no model call)",
    version: "intake@1.2",
    guardrails: ["Never rejects an application.", "Missing items are reported, never inferred."],
    icon: ClipboardCheck,
  },
  {
    key: "classification",
    name: "Document Classification Agent",
    stage: "extraction",
    summary: "Assigns a document category from filename, layout and extracted text signals, with a fallback to Unknown.",
    inputSchema: "{ documentVersionId, filename, pageText[] }",
    outputSchema: "{ category, signals[], unknownReason? }",
    tools: ["read:document_pages", "read:document_metadata"],
    permissions: ["document.read"],
    timeoutMs: 30_000,
    maxCostCents: 2,
    retry: "One retry on transient extraction failure.",
    model: "local-deterministic-v1 (no external call by default)",
    version: "classification@1.1",
    guardrails: ["Unknown is a valid outcome.", "No OCR on scanned pages; those pages are flagged."],
    icon: FileStack,
  },
  {
    key: "extraction",
    name: "Information Extraction Agent",
    stage: "extraction",
    summary:
      "Extracts measurements, addresses and sheet identifiers only when a source excerpt and page location exist.",
    inputSchema: "{ documentVersionId, fields[] }",
    outputSchema: "{ fields[]: { key, value, unit, page, excerpt, bbox, method, verification } }",
    tools: ["read:document_pages", "read:document_text_boxes"],
    permissions: ["document.read"],
    timeoutMs: 45_000,
    maxCostCents: 4,
    retry: "One retry; deterministic parsers run first.",
    model: "local-deterministic-v1",
    version: "extraction@1.3",
    guardrails: [
      "Never fills a missing measurement to complete a schema.",
      "Every value carries page and excerpt provenance.",
    ],
    icon: FileSearch,
  },
  {
    key: "retrieval",
    name: "Regulation Retrieval Agent",
    stage: "retrieval",
    summary: "Finds adopted, effective regulation sections for the permit scope using hybrid keyword and vector search.",
    inputSchema: "{ permitId, permitTypeKey, scopeFacts }",
    outputSchema: "{ sections[]: { regulationId, sectionId, codeRef, effectiveFrom, score } }",
    tools: ["read:regulations", "read:regulation_sections", "search:knowledge_fts"],
    permissions: ["regulation.read"],
    timeoutMs: 20_000,
    maxCostCents: 2,
    retry: "One retry on index error.",
    model: "hashed-lexical-embeddings-v1 (labelled non-neural)",
    version: "retrieval@1.2",
    guardrails: ["Draft or superseded sources are excluded.", "Returns nothing rather than inventing a citation."],
    icon: BookMarked,
  },
  {
    key: "compliance_review",
    name: "Compliance Review Agent",
    stage: "assessment",
    summary:
      "Compares verified facts with adopted requirements and proposes findings. It never approves, denies, or issues a permit.",
    inputSchema: "{ permitId, facts[], sections[], rules[] }",
    outputSchema: "{ findings[]: { requirementKey, outcome, severity, explanation, evidenceRef } }",
    tools: ["read:permits", "read:extracted_fields", "read:regulation_sections", "read:compliance_rules"],
    permissions: ["permit.read.all", "finding.read"],
    timeoutMs: 60_000,
    maxCostCents: 8,
    retry: "One retry with the same inputs; idempotent by inputs hash.",
    model: "local-deterministic-v1 (rules + extractive explanation)",
    version: "compliance@1.4",
    guardrails: [
      "Outputs recommendations only.",
      "No citation, no finding: the citation gate drops unsupported claims.",
      "Unverified inputs produce unable_to_determine, not a violation.",
    ],
    icon: ShieldCheck,
  },
  {
    key: "correction_drafting",
    name: "Correction Drafting Agent",
    stage: "communication",
    summary: "Drafts plain-language correction items from reviewer-confirmed findings, grouped by department.",
    inputSchema: "{ permitId, confirmedFindingIds[] }",
    outputSchema: "{ notice: { summary, items[]: { description, requiredAction, documentCategory } } }",
    tools: ["read:findings", "read:regulation_sections", "read:permit"],
    permissions: ["finding.read", "correction.create"],
    timeoutMs: 30_000,
    maxCostCents: 3,
    retry: "No automatic retry; a person must confirm the draft.",
    model: "local-extractive-v1",
    version: "correction@1.1",
    guardrails: [
      "Only reviewer-confirmed findings can be included.",
      "Drafts are never sent automatically.",
      "Applicants see the cited section for every item.",
    ],
    icon: PenLine,
  },
  {
    key: "communication",
    name: "Communication Assistant",
    stage: "communication",
    summary: "Answers staff and applicant questions from authorised records and approved regulation text, with citations.",
    inputSchema: "{ question, municipalityId, permitId?, route? }",
    outputSchema: "{ answer, citations[], confidence, limitations[], securityNotice }",
    tools: ["read:permit", "read:document_pages", "read:findings", "search:knowledge_hybrid"],
    permissions: ["permit.read.all", "regulation.read"],
    timeoutMs: 30_000,
    maxCostCents: 2,
    retry: "Single attempt; returns an abstention instead of retrying without evidence.",
    model: "local-extractive-v1",
    version: "assistant@1.3",
    guardrails: [
      "Says it cannot determine an answer when no source supports one.",
      "Treats document and web text as untrusted; prompt injection is detected and ignored.",
      "Cannot execute record changes.",
    ],
    icon: MessageSquare,
  },
  {
    key: "workflow_coordinator",
    name: "Workflow Coordinator",
    stage: "orchestration",
    summary:
      "Runs the configured workflow graph node by node. Ordering is deterministic; legal decisions pause for an authorised person.",
    inputSchema: "{ workflowVersionId, permitId, actor }",
    outputSchema: "{ status, log[], pausedAt?, error? }",
    tools: ["workflow:execute", "job:enqueue", "read:permit"],
    permissions: ["workflow.read", "permit.transition"],
    timeoutMs: 120_000,
    maxCostCents: 5,
    retry: "Job-level retry with the same execution id; steps are idempotent.",
    model: "deterministic orchestration (no swarm)",
    version: "coordinator@1.2",
    guardrails: [
      "Human-approval nodes cannot be skipped.",
      "Loops must pass through a pause.",
      "No arbitrary shell or database credentials are available to agents.",
    ],
    icon: GitBranch,
  },
  {
    key: "evidence_verification",
    name: "Evidence Verification Agent",
    stage: "verification",
    summary:
      "Independently re-checks each proposed finding: citation exists and is effective, evidence excerpt is present on the cited page, and no unsupported claim remains.",
    inputSchema: "{ findings[] }",
    outputSchema: "{ accepted[], rejected[]: { findingId, reason } }",
    tools: ["read:regulation_sections", "read:document_pages", "read:document_text_boxes"],
    permissions: ["finding.read", "regulation.read"],
    timeoutMs: 30_000,
    maxCostCents: 2,
    retry: "One retry; rejection is final for the run.",
    model: "deterministic citation gate",
    version: "verification@1.2",
    guardrails: [
      "Drops any finding whose regulation cannot be verified.",
      "Drops any finding whose evidence does not exist on the cited page.",
      "Coordinates are only kept when the excerpt was located in the text layer.",
    ],
    icon: Bot,
  },
];

export const AGENT_STAGE_LABELS: Record<AgentStage, string> = {
  intake: "Intake",
  extraction: "Extraction",
  retrieval: "Retrieval",
  assessment: "Assessment",
  communication: "Communication",
  orchestration: "Orchestration",
  verification: "Verification",
};
