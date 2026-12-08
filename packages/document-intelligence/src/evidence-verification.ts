import { normalise } from "./pdf/evidence";

/**
 * Evidence verification.
 *
 * A finding is only as good as the trail behind it. This module takes a claim
 * plus the records it points at and returns an inspectable set of checks and a
 * quality classification. It is deliberately pure: callers load the document
 * page and regulation row, and the pipeline decides what to do with the result.
 *
 * Rules that must not be weakened:
 *  - A missing or fabricated citation never yields "verified".
 *  - A regulation that was not in force when the application was submitted is a
 *    failure, not a warning.
 *  - Numbers in the claim must appear in the cited material, otherwise the
 *    claim is downgraded rather than shown as a verified conclusion.
 */

export type EvidenceQuality =
  | "verified"
  | "partially_verified"
  | "unverified"
  | "contradictory"
  | "missing";

export type EvidenceCheckStatus = "pass" | "fail" | "warn" | "unknown";

export interface EvidenceCheck {
  id:
    | "document_present"
    | "version_current"
    | "page_present"
    | "excerpt_present"
    | "coordinates_valid"
    | "citation_present"
    | "citation_in_force"
    | "numeric_support";
  label: string;
  status: EvidenceCheckStatus;
  detail: string;
}

export interface FindingSubject {
  documentId: string | null;
  versionId: string | null;
  pageNo: number | null;
  excerpt: string | null;
  bbox: { x: number; y: number; width: number; height: number } | null;
}

export interface DocumentPageSnapshot {
  documentId: string;
  versionId: string;
  pageNo: number;
  /** Extracted text for the cited page, or null when extraction produced none. */
  text: string | null;
}

export interface RegulationSnapshot {
  sectionId: string | null;
  codeRef: string | null;
  sectionNo: string | null;
  /** approved | draft | superseded | repealed | … */
  status: string | null;
  effectiveFrom: string | null;
  /** End of validity (inclusive), when the jurisdiction records one. */
  effectiveTo: string | null;
  sectionText: string | null;
}

export interface VerificationInput {
  claimText: string;
  subject: FindingSubject;
  document: DocumentPageSnapshot | null;
  regulation: RegulationSnapshot | null;
  /** ISO timestamp of the application submission, used for code-edition checks. */
  applicationDate: string;
  /** True when the finding asserts a fact rather than asking for information. */
  isActionable: boolean;
  /** Rule text and other material that may legitimately supply numbers. */
  extraAllowedText?: string[];
  /** Caller-detected conflicts, e.g. a declared value disagreeing with a drawing. */
  contradictions?: string[];
}

export interface EvidenceVerification {
  quality: EvidenceQuality;
  checks: EvidenceCheck[];
  /** Failed checks that must block a confirmed result. */
  blocking: EvidenceCheck[];
  limitations: string[];
  /** True only when the evidence trail can support a confirmed finding. */
  supportsConfirmedResult: boolean;
  /** Mapping onto the product's verification labels. */
  verificationStatus: "verified" | "partially_verified" | "unverified" | "rejected";
}

const CHECK_LABELS: Record<EvidenceCheck["id"], string> = {
  document_present: "Cited document exists",
  version_current: "Cited version is the reviewed version",
  page_present: "Cited page exists",
  excerpt_present: "Quoted excerpt appears on the page",
  coordinates_valid: "Highlight coordinates are usable",
  citation_present: "Regulation citation is complete",
  citation_in_force: "Regulation was in force on the submission date",
  numeric_support: "Numbers in the finding appear in the cited material",
};

function blankSubject(): FindingSubject {
  return { documentId: null, versionId: null, pageNo: null, excerpt: null, bbox: null };
}

function hasAnyEvidence(subject: FindingSubject): boolean {
  return Boolean(subject.documentId || subject.versionId || subject.pageNo || subject.excerpt);
}

function numbersIn(text: string): string[] {
  return [...new Set(text.match(/\b\d+(?:[.,]\d+)?\b/g) ?? [])];
}

function numberIsSupported(value: string, haystack: string): boolean {
  const plain = value.replace(/,/g, "");
  return haystack.includes(plain) || haystack.includes(plain.replace(".", " "));
}

function isUsableBox(box: FindingSubject["bbox"]): boolean {
  if (!box) return false;
  const values = [box.x, box.y, box.width, box.height];
  if (values.some((value) => !Number.isFinite(value))) return false;
  if (box.width <= 0 || box.height <= 0) return false;
  return box.x >= 0 && box.y >= 0 && box.x <= 1 && box.y <= 1 && box.x + box.width <= 1.001 && box.y + box.height <= 1.001;
}

function check(id: EvidenceCheck["id"], status: EvidenceCheckStatus, detail: string): EvidenceCheck {
  return { id, label: CHECK_LABELS[id], status, detail };
}

/**
 * Classify a finding's evidence trail.
 *
 * The order of the checks is the order a reviewer would ask the questions:
 * does the document exist, is it the right version, is the page real, is the
 * quote there, and only then does the regulation support the claim.
 */
export function verifyEvidence(input: VerificationInput): EvidenceVerification {
  const subject = input.subject ?? blankSubject();
  const checks: EvidenceCheck[] = [];
  const limitations: string[] = [];
  const contradictions = input.contradictions ?? [];

  if (!hasAnyEvidence(subject)) {
    checks.push(check("document_present", "unknown", "The finding cites no document, version, page, or excerpt."));
    if (input.isActionable) {
      limitations.push(
        "No document region supports this finding; it requests information rather than asserting a fact.",
      );
    }
    return {
      quality: "missing",
      checks,
      blocking: [],
      limitations,
      supportsConfirmedResult: false,
      verificationStatus: "unverified",
    };
  }

  // 1. Document exists.
  if (!input.document) {
    checks.push(
      check(
        "document_present",
        "fail",
        subject.documentId
          ? `Document ${subject.documentId} could not be loaded from storage.`
          : "No document record is attached to the finding.",
      ),
    );
  } else if (subject.documentId && subject.documentId !== input.document.documentId) {
    checks.push(
      check(
        "document_present",
        "fail",
        `The finding cites ${subject.documentId}, but the loaded document is ${input.document.documentId}.`,
      ),
    );
  } else {
    checks.push(check("document_present", "pass", "The cited document record exists."));
  }

  // 2. Version is the one that was reviewed.
  if (input.document && subject.versionId && subject.versionId !== input.document.versionId) {
    checks.push(
      check(
        "version_current",
        "fail",
        `The finding cites version ${subject.versionId}, but version ${input.document.versionId} was reviewed.`,
      ),
    );
  } else if (input.document && subject.versionId) {
    checks.push(check("version_current", "pass", "The cited version matches the reviewed version."));
  } else if (input.document) {
    checks.push(check("version_current", "unknown", "The finding does not identify a document version."));
  }

  // 3. Page exists.
  if (!input.document) {
    checks.push(check("page_present", "unknown", "No page could be checked because the document is unavailable."));
  } else if (subject.pageNo === null) {
    checks.push(check("page_present", "unknown", "The finding does not identify a page."));
  } else if (subject.pageNo !== input.document.pageNo) {
    checks.push(
      check(
        "page_present",
        "fail",
        `Page ${subject.pageNo} was cited, but page ${input.document.pageNo} was loaded.`,
      ),
    );
  } else {
    checks.push(check("page_present", "pass", `Page ${subject.pageNo} exists in the reviewed version.`));
  }

  // 4. Excerpt appears on the page.
  if (!input.document || !input.document.text) {
    checks.push(
      check(
        "excerpt_present",
        input.document ? "fail" : "unknown",
        input.document
          ? "The cited page has no extracted text, so the excerpt cannot be confirmed."
          : "No page text is available to confirm the excerpt.",
      ),
    );
  } else if (!subject.excerpt) {
    checks.push(check("excerpt_present", "unknown", "The finding quotes no excerpt."));
  } else {
    const pageText = normalise(input.document.text);
    const excerpt = normalise(subject.excerpt);
    if (pageText.includes(excerpt.slice(0, 60))) {
      checks.push(check("excerpt_present", "pass", "The quoted excerpt appears on the cited page."));
    } else {
      checks.push(
        check(
          "excerpt_present",
          "warn",
          "The quoted excerpt could not be matched on the page; it may be paraphrased or misquoted.",
        ),
      );
    }
  }

  // 5. Coordinates are usable, if any.
  if (subject.bbox) {
    checks.push(
      check(
        "coordinates_valid",
        isUsableBox(subject.bbox) ? "pass" : "warn",
        isUsableBox(subject.bbox)
          ? "Normalized highlight coordinates fall inside the page."
          : "Highlight coordinates are outside the page or degenerate and will not be shown.",
      ),
    );
  }

  // 6. Citation is complete.
  const regulation = input.regulation;
  const citationComplete = Boolean(
    regulation?.sectionId && regulation.codeRef && regulation.sectionNo && regulation.sectionText,
  );
  checks.push(
    check(
      "citation_present",
      citationComplete ? "pass" : "fail",
      citationComplete
        ? `Cited ${regulation?.codeRef} ${regulation?.sectionNo}.`
        : "The finding has no complete approved citation (code, section, and section text).",
    ),
  );

  // 7. Citation was in force when the application was submitted.
  if (!regulation) {
    checks.push(check("citation_in_force", "unknown", "No regulation record is attached."));
  } else {
    const day = input.applicationDate.slice(0, 10);
    if (regulation.status !== "approved") {
      checks.push(
        check(
          "citation_in_force",
          "fail",
          `Regulation ${regulation.codeRef ?? "(unknown)"} is "${regulation.status ?? "unknown"}", not approved.`,
        ),
      );
    } else if (regulation.effectiveFrom && regulation.effectiveFrom.slice(0, 10) > day) {
      checks.push(
        check(
          "citation_in_force",
          "fail",
          `Regulation ${regulation.codeRef ?? ""} takes effect on ${regulation.effectiveFrom}, after the ${day} submission.`,
        ),
      );
    } else if (regulation.effectiveTo && regulation.effectiveTo.slice(0, 10) < day) {
      checks.push(
        check(
          "citation_in_force",
          "fail",
          `Regulation ${regulation.codeRef ?? ""} was superseded on ${regulation.effectiveTo}, before the ${day} submission.`,
        ),
      );
    } else {
      checks.push(check("citation_in_force", "pass", "The regulation was in force on the submission date."));
    }
  }

  // 8. Numbers in the claim must be supported by the cited material.
  const allowedText = [
    input.document?.text ?? "",
    regulation?.sectionText ?? "",
    subject.excerpt ?? "",
    input.claimText,
    ...(input.extraAllowedText ?? []),
  ].join(" ");
  const allowed = normalise(allowedText);
  const unsupported = numbersIn(input.claimText).filter((value) => !numberIsSupported(value, allowed));
  checks.push(
    check(
      "numeric_support",
      unsupported.length === 0 ? "pass" : "warn",
      unsupported.length === 0
        ? "Every number in the finding appears in the cited material."
        : `The finding mentions values that are not in the cited material: ${unsupported.slice(0, 3).join(", ")}.`,
    ),
  );

  const blocking = checks.filter((entry) => entry.status === "fail");
  for (const entry of checks) {
    if (entry.status === "fail" || entry.status === "warn") limitations.push(entry.detail);
  }
  if (contradictions.length > 0) {
    limitations.push(`Contradictory evidence: ${contradictions.join("; ")}.`);
  }

  for (const entry of blocking) {
    if (!limitations.includes(entry.detail)) limitations.push(entry.detail);
  }

  let quality: EvidenceQuality;
  if (contradictions.length > 0) {
    quality = "contradictory";
  } else if (blocking.length > 0) {
    quality = "unverified";
  } else if (checks.some((entry) => entry.status === "warn")) {
    // Any warning (unmatched quote, unusable highlight, unsupported number)
    // means the trail is usable but not complete.
    quality = "partially_verified";
  } else if (checks.some((entry) => entry.status === "unknown")) {
    // An unknown check means the trail has a hole. It can still be reviewed,
    // but it cannot be presented as a verified conclusion.
    quality = "partially_verified";
  } else {
    quality = "verified";
  }

  const supportsConfirmedResult = blocking.length === 0 && (quality === "verified" || quality === "partially_verified");

  return {
    quality,
    checks,
    blocking,
    limitations: [...new Set(limitations)],
    supportsConfirmedResult,
    verificationStatus:
      quality === "verified"
        ? "verified"
        : quality === "partially_verified"
          ? "partially_verified"
          : quality === "contradictory"
            ? "rejected"
            : "unverified",
  };
}
