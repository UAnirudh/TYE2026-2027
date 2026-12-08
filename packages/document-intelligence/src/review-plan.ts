/**
 * Review planning.
 *
 * A reviewer opening a submission should be able to see, before any check runs,
 * what the system will actually be able to determine, what it will have to ask
 * the applicant for, and what it cannot assess at all. This module produces that
 * plan from the submitted documents, the facts already available, and the rule
 * library. It is pure and deterministic.
 *
 * A plan never reports a check as "passed". Planning happens before evaluation,
 * so the only honest statuses are about readiness. Anything the product cannot
 * do is listed as unsupported with a reason, rather than being left to look
 * like a check that quietly succeeded.
 */

export type PlanCheckStatus =
  | "ready"
  | "blocked_missing_fact"
  | "blocked_missing_citation"
  | "blocked_document_unreadable";

export type ReviewPlanStatus = "ready" | "partial" | "blocked";

export interface PlanDocumentInput {
  id: string;
  name: string;
  category: string;
  /** queued | processing | ready | failed — as stored on the version. */
  processingStatus: string;
  pageCount: number | null;
  /** False when the pages have no text layer (a scan the product cannot read). */
  hasTextLayer: boolean | null;
}

export interface PlanCitationInput {
  codeRef: string | null;
  sectionNo: string | null;
  /** approved | draft | superseded | repealed | … */
  status: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

export interface PlanRuleInput {
  key: string;
  name: string;
  category: string;
  severity: string;
  /** Fact keys the rule needs before it can run. */
  requires: string[];
  /** Resolved citation for the rule, or null when none is linked. */
  citation: PlanCitationInput | null;
  /** Rule declares applicability conditions that are already resolved. */
  hasScopeConditions: boolean;
}

export interface PlanInput {
  documents: PlanDocumentInput[];
  rules: PlanRuleInput[];
  /** Fact keys the submission already supplies. */
  suppliedFacts: string[];
  /** Document categories the permit type requires. */
  requiredDocumentCategories: string[];
  /** ISO timestamp the application was submitted, for code-edition checks. */
  applicationDate: string;
}

export interface PlanDocument extends PlanDocumentInput {
  readable: boolean;
  reason: string | null;
}

export interface PlanCheck {
  ruleKey: string;
  name: string;
  category: string;
  severity: string;
  status: PlanCheckStatus;
  missingFacts: string[];
  reason: string;
  departmentCode: string;
}

export interface ReviewPlan {
  status: ReviewPlanStatus;
  documents: PlanDocument[];
  checks: PlanCheck[];
  readyChecks: number;
  blockedChecks: number;
  departments: { code: string; name: string; checkCount: number }[];
  informationRequests: string[];
  missingDocuments: string[];
  unsupported: { area: string; reason: string }[];
  summary: string;
  limitations: string[];
}

const DEPARTMENT_BY_CATEGORY: Record<string, { code: string; name: string }> = {
  zoning: { code: "planning", name: "Planning" },
  building: { code: "building", name: "Building" },
  fire: { code: "fire", name: "Fire" },
  energy: { code: "building", name: "Building" },
  administrative: { code: "intake", name: "Intake" },
  documentation: { code: "intake", name: "Intake" },
};

/**
 * Capabilities the product does not have. They are stated in every plan so a
 * reader cannot mistake a short check list for a complete review.
 */
const UNSUPPORTED: { area: string; reason: string }[] = [
  {
    area: "Structural and life-safety analysis",
    reason: "No engineering calculation, load path, or egress simulation is performed.",
  },
  {
    area: "Scanned drawings without a text layer",
    reason: "OCR is not enabled, so pages with no extractable text are abstained rather than read.",
  },
  {
    area: "Accessibility and fire-flow modelling",
    reason: "Neither is implemented; both require qualified human review on the drawing set.",
  },
  {
    area: "Geotechnical and environmental conditions",
    reason: "No soil, hydrology, or contamination data source is connected.",
  },
];

export function departmentForCategory(category: string): { code: string; name: string } {
  return DEPARTMENT_BY_CATEGORY[category] ?? { code: "intake", name: "Intake" };
}

function documentReadiness(document: PlanDocumentInput): { readable: boolean; reason: string | null } {
  if (document.processingStatus === "failed") {
    return { readable: false, reason: "Extraction failed for this document; it must be re-uploaded or reviewed manually." };
  }
  if (document.processingStatus !== "ready") {
    return { readable: false, reason: `Processing has not finished (status: ${document.processingStatus}).` };
  }
  if (document.hasTextLayer === false) {
    return {
      readable: false,
      reason: "The pages have no text layer. The product cannot read this document and abstains instead of guessing.",
    };
  }
  if (document.hasTextLayer === null) {
    return { readable: false, reason: "Whether this document has a text layer is unknown, so it cannot be relied on." };
  }
  if ((document.pageCount ?? 0) === 0) {
    return { readable: false, reason: "The document has no pages." };
  }
  return { readable: true, reason: null };
}

function citationProblem(citation: PlanCitationInput | null, applicationDate: string): string | null {
  if (!citation) return "No approved regulation section is linked to this rule, so no citation can be shown.";
  if (!citation.codeRef || !citation.sectionNo) {
    return "The linked regulation is missing a code reference or section number.";
  }
  if (citation.status !== "approved") {
    return `Regulation ${citation.codeRef} is in "${citation.status ?? "unknown"}" status, not approved.`;
  }
  const day = applicationDate.slice(0, 10);
  if (citation.effectiveFrom && citation.effectiveFrom.slice(0, 10) > day) {
    return `Regulation ${citation.codeRef} takes effect after this application was submitted.`;
  }
  if (citation.effectiveTo && citation.effectiveTo.slice(0, 10) < day) {
    return `Regulation ${citation.codeRef} was superseded before this application was submitted.`;
  }
  return null;
}

/**
 * Build the review plan.
 *
 * Readiness is decided per check, in the order a reviewer would ask about it:
 * is there a citation at all, is the document readable, and are the facts it
 * needs present. A check blocked on all three reports the first blocker.
 */
export function planReview(input: PlanInput): ReviewPlan {
  const facts = new Set(input.suppliedFacts);
  const suppliedCategories = new Set(
    input.documents
      .filter((document) => documentReadiness(document).readable)
      .map((document) => document.category),
  );

  const documents: PlanDocument[] = input.documents.map((document) => {
    const readiness = documentReadiness(document);
    return { ...document, readable: readiness.readable, reason: readiness.reason };
  });
  const readableDocumentCount = documents.filter((document) => document.readable).length;

  const missingDocuments = [...new Set(input.requiredDocumentCategories)]
    .filter((category) => !suppliedCategories.has(category))
    .sort();

  const checks: PlanCheck[] = input.rules.map((rule) => {
    const department = departmentForCategory(rule.category);
    const missingFacts = [...new Set(rule.requires)].filter((key) => !facts.has(key)).sort();
    const citation = citationProblem(rule.citation, input.applicationDate);

    let status: PlanCheckStatus;
    let reason: string;
    if (citation) {
      status = "blocked_missing_citation";
      reason = citation;
    } else if (missingFacts.length > 0) {
      status = "blocked_missing_fact";
      reason = `The submission does not supply ${missingFacts.join(", ")}. The check will ask for it rather than conclude.`;
    } else if (readableDocumentCount === 0) {
      // A missing but unrelated document must not block a check whose facts are
      // already present; it is reported at plan level instead. What genuinely
      // stops every check is having nothing readable to examine.
      status = "blocked_document_unreadable";
      reason =
        input.documents.length === 0
          ? "No documents have been uploaded, so there is nothing to check against."
          : "None of the uploaded documents are readable (unprocessed, failed, or scanned without a text layer).";
    } else {
      status = "ready";
      reason = "Citation, documents, and required facts are present.";
    }

    return {
      ruleKey: rule.key,
      name: rule.name,
      category: rule.category,
      severity: rule.severity,
      status,
      missingFacts,
      reason,
      departmentCode: department.code,
    };
  });

  const readyChecks = checks.filter((check) => check.status === "ready").length;
  const blockedChecks = checks.length - readyChecks;

  const departmentMap = new Map<string, { code: string; name: string; checkCount: number }>();
  for (const check of checks) {
    const department = departmentForCategory(check.category);
    const existing = departmentMap.get(department.code);
    if (existing) existing.checkCount += 1;
    else departmentMap.set(department.code, { ...department, checkCount: 1 });
  }

  const informationRequests = [...new Set(checks.flatMap((check) => check.missingFacts))].sort();

  let status: ReviewPlanStatus;
  if (checks.length === 0) status = "blocked";
  else if (readyChecks === 0) status = "blocked";
  else if (blockedChecks === 0 && missingDocuments.length === 0) status = "ready";
  else status = "partial";

  const summary =
    checks.length === 0
      ? "No enabled rules are configured for this municipality, so no review can run."
      : `${readyChecks} of ${checks.length} configured check${checks.length === 1 ? "" : "s"} can run. ` +
        (blockedChecks > 0 ? `${blockedChecks} will abstain or ask for information instead of concluding. ` : "") +
        (missingDocuments.length > 0
          ? `${missingDocuments.length} required document categor${missingDocuments.length === 1 ? "y is" : "ies are"} missing or unreadable.`
          : "Every required document category has a readable upload.");

  const limitations = [
    "A plan is not a result: no rule has been evaluated at this stage.",
    "Checks blocked at plan time become information requests or abstentions, never passes.",
    "Plan readiness reflects stored uploads and facts only; it does not verify their accuracy.",
  ];

  return {
    status,
    documents,
    checks,
    readyChecks,
    blockedChecks,
    departments: [...departmentMap.values()].sort((a, b) => a.code.localeCompare(b.code)),
    informationRequests,
    missingDocuments,
    unsupported: UNSUPPORTED.map((entry) => ({ ...entry })),
    summary,
    limitations,
  };
}
