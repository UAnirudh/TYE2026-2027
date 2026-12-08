import type { CompileResult } from "./compile";
import type {
  CompilerAmbiguity,
  DraftRuleCandidate,
  ExtractedApplicability,
  ExtractedThreshold,
  ProvisionExtraction,
  RequirementKind,
} from "./types";

/**
 * Approval workbench.
 *
 * The workbench is the only path from a compiled candidate to a usable rule.
 * It shows the source text, the extracted requirement, the proposed logic, the
 * generated tests, and every recorded ambiguity side by side, and it refuses to
 * report readiness while any item lacks an accountable reviewer decision.
 *
 * "Publishable" here is a software gate, not a legal conclusion. A municipality
 * still has to adopt the rule through its own process.
 */

export type ReviewerDecision = "pending" | "accepted" | "rejected" | "needs_amendment";

export interface WorkbenchDecision {
  decision: ReviewerDecision;
  reviewerId: string | null;
  note: string | null;
}

export interface WorkbenchItem {
  requirementId: string;
  sectionNo: string;
  statement: string;
  kind: RequirementKind;
  threshold: ExtractedThreshold | null;
  applicability: ExtractedApplicability[];
  exceptions: string[];
  ambiguities: CompilerAmbiguity[];
  draft: DraftRuleCandidate | null;
  issues: CompileResult["issues"];
  decision: WorkbenchDecision;
}

export interface ApprovalWorkbench {
  codeRef: string;
  sectionNo: string;
  heading: string;
  sourceText: string;
  items: WorkbenchItem[];
  blockingAmbiguities: CompilerAmbiguity[];
  /** Workbench-side blockers only; the citation attestation is checked separately. */
  blockers: string[];
  workbenchReady: boolean;
}

export interface CitationAttestation {
  codeRef: string;
  sectionNo: string;
  status: string;
  approvedBy: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

export interface PublishGate {
  ok: boolean;
  blockers: string[];
}

export interface BuildWorkbenchInput {
  extraction: ProvisionExtraction;
  candidates: { requirementId: string; result: CompileResult }[];
  decisions?: Record<string, Partial<WorkbenchDecision>>;
}

const PENDING: WorkbenchDecision = { decision: "pending", reviewerId: null, note: null };

export function buildApprovalWorkbench(input: BuildWorkbenchInput): ApprovalWorkbench {
  const candidateByRequirement = new Map(
    input.candidates.map((candidate) => [candidate.requirementId, candidate.result]),
  );
  const knownRequirements = new Set(input.extraction.requirements.map((requirement) => requirement.id));

  const blockers: string[] = [];
  for (const candidate of input.candidates) {
    if (!knownRequirements.has(candidate.requirementId)) {
      blockers.push(`A draft was supplied for unknown requirement "${candidate.requirementId}".`);
    }
  }

  const items: WorkbenchItem[] = input.extraction.requirements.map((requirement) => {
    const result = candidateByRequirement.get(requirement.id) ?? null;
    const supplied = input.decisions?.[requirement.id];
    const decision: WorkbenchDecision = {
      decision: supplied?.decision ?? PENDING.decision,
      reviewerId: supplied?.reviewerId ?? null,
      note: supplied?.note ?? null,
    };
    if (requirement.threshold && !result?.draft) {
      blockers.push(`${requirement.sectionNo} ${requirement.id}: a stated threshold has no compiled draft.`);
    }
    if (decision.decision === "accepted" && !decision.reviewerId) {
      blockers.push(`${requirement.id}: an acceptance must record the reviewer who made it.`);
    }
    if (decision.decision === "pending") {
      blockers.push(`${requirement.id}: awaiting a reviewer decision.`);
    }
    if (decision.decision === "rejected" || decision.decision === "needs_amendment") {
      blockers.push(`${requirement.id}: the reviewer marked this ${decision.decision.replace(/_/g, " ")}.`);
    }
    if (result?.draft && !result.draft.validation.ok) {
      blockers.push(`${requirement.id}: the draft has unresolved compile errors.`);
    }
    return {
      requirementId: requirement.id,
      sectionNo: requirement.sectionNo,
      statement: requirement.statement,
      kind: requirement.kind,
      threshold: requirement.threshold,
      applicability: requirement.applicability,
      exceptions: requirement.exceptions,
      ambiguities: requirement.ambiguities,
      draft: result?.draft ?? null,
      issues: result?.issues ?? [],
      decision,
    };
  });

  const blockingAmbiguities = items.flatMap((item) =>
    item.ambiguities.filter((ambiguity) => ambiguity.severity === "blocking"),
  );
  for (const ambiguity of blockingAmbiguities) {
    blockers.push(`Blocking ambiguity: ${ambiguity.message}`);
  }
  if (items.length === 0) blockers.push("The provision produced no reviewable requirements.");
  if (!items.some((item) => item.draft)) blockers.push("No compiled rule candidate is attached to this provision.");

  return {
    codeRef: input.extraction.codeRef,
    sectionNo: input.extraction.sectionNo,
    heading: input.extraction.heading,
    sourceText: input.extraction.text,
    items,
    blockingAmbiguities,
    blockers: [...new Set(blockers)],
    workbenchReady: blockers.length === 0,
  };
}

/**
 * Final gate before a draft may be stored as an active rule.
 *
 * Every condition is a refusal: an unapproved source, an unattested approval, a
 * mismatched citation, an unresolved decision, or a failing draft blocks it.
 */
export function evaluatePublishGate(
  workbench: ApprovalWorkbench,
  citation: CitationAttestation,
): PublishGate {
  const blockers = [...workbench.blockers];

  if (citation.status !== "approved") {
    blockers.push(`The source regulation is "${citation.status}", not approved.`);
  }
  if (!citation.approvedBy) {
    blockers.push("The source regulation has no recorded approving reviewer.");
  }
  if (citation.codeRef !== workbench.codeRef || citation.sectionNo !== workbench.sectionNo) {
    blockers.push(
      `The citation ${citation.codeRef} ${citation.sectionNo} does not match the compiled provision ${workbench.codeRef} ${workbench.sectionNo}.`,
    );
  }
  if (citation.effectiveFrom && citation.effectiveFrom > new Date().toISOString().slice(0, 10)) {
    blockers.push(`The source regulation does not take effect until ${citation.effectiveFrom}.`);
  }

  const accepted = workbench.items.filter((item) => item.decision.decision === "accepted");
  if (accepted.length === 0) blockers.push("No requirement has an accepted reviewer decision.");

  return { ok: blockers.length === 0, blockers: [...new Set(blockers)] };
}
