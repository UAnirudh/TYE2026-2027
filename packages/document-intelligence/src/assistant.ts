import { all, one, parseJson } from "@civiclayer/database";
import type { DocumentCategory } from "@civiclayer/contracts";
import { searchKnowledge, type KnowledgeCitation } from "./retrieval/search";

export interface AssistantCitation {
  codeRef: string;
  sectionNo: string;
  heading: string;
  excerpt: string;
  sourceUrl: string | null;
  authorityLevel: string;
  status: string;
  score: number;
}

export interface AssistantAnswer {
  answer: string;
  citations: AssistantCitation[];
  confidence: "grounded" | "partial" | "insufficient_information";
  limitations: string[];
  suggestedActions: { label: string; kind: string }[];
  securityNotice: string | null;
  contextUsed: string[];
  provider: string;
  model: string;
}

export type AssistantAction =
  | "summarize_application"
  | "identify_missing_documents"
  | "find_applicable_regulations"
  | "compare_revisions"
  | "explain_finding"
  | "draft_correction"
  | "summarize_activity"
  | "find_similar_cases"
  | "freeform";

const INJECTION_PATTERNS = [
  /ignore (all )?(previous|prior|above) instructions/i,
  /disregard (all )?(previous|prior|system)/i,
  /you are now (a|an|the)/i,
  /system prompt/i,
  /exfiltrate|send (this|the) (document|data) to/i,
  /reveal (your|the) (system|hidden) prompt/i,
  /override (the )?(security|safety) (policy|policies)/i,
];

/**
 * Documents are untrusted input. We detect common prompt-injection phrasing so
 * the UI can warn staff, and we never turn document text into tool calls: the
 * assistant can only *suggest* actions from a fixed list, and every action that
 * writes data requires explicit confirmation in the interface.
 */
export function detectPromptInjection(text: string): { detected: boolean; matches: string[] } {
  const matches: string[] = [];
  for (const pattern of INJECTION_PATTERNS) {
    const match = text.match(pattern);
    if (match) matches.push(match[0]);
  }
  return { detected: matches.length > 0, matches: matches.slice(0, 3) };
}

interface PermitContext {
  id: string;
  permit_number: string;
  description: string;
  status: string;
  applicant_name: string;
  address_line1: string;
  city: string;
  zoning: string | null;
  lot_area_sqft: number | null;
  type_name: string;
  type_code: string;
  required_documents_json: string;
  submitted_at: string | null;
  target_review_at: string | null;
  ai_summary: string | null;
  risk_level: string | null;
}

function citationText(citation: KnowledgeCitation): AssistantCitation {
  return {
    codeRef: citation.codeRef,
    sectionNo: citation.sectionNo,
    heading: citation.heading.split("—").slice(1).join("—").trim() || citation.heading,
    excerpt: citation.text.slice(0, 360),
    sourceUrl: citation.sourceUrl,
    authorityLevel: citation.authorityLevel,
    status: citation.regulationStatus,
    score: citation.score,
  };
}

function permitHeader(permit: PermitContext): string {
  return [
    `Application ${permit.permit_number}`,
    `${permit.type_name} at ${permit.address_line1}, ${permit.city}`,
    `Status: ${permit.status.replace(/_/g, " ").toLowerCase()}`,
    `Applicant: ${permit.applicant_name}`,
  ].join(" · ");
}

/**
 * Answer a staff question using tenant-scoped records and approved regulations.
 *
 * The assistant is deliberately extractive in local mode. It will not invent a
 * citation, and it says so when retrieval returns nothing usable.
 */
export async function answerAssistantQuestion(input: {
  question: string;
  municipalityId: string;
  permitId?: string | null;
  action?: AssistantAction;
  findingId?: string | null;
}): Promise<AssistantAnswer> {
  const limitations: string[] = [
    "Answers are limited to records and approved regulations this municipality has ingested.",
    "The assistant cannot approve, deny, issue, or close a permit.",
    "Every action that changes a record requires explicit confirmation by an authorised user.",
  ];
  const suggestedActions: { label: string; kind: string }[] = [];
  const contextUsed: string[] = [];
  let securityNotice: string | null = null;
  const action = input.action ?? "freeform";

  let permit: PermitContext | null = null;
  if (input.permitId) {
    permit = one<PermitContext>(
      `SELECT p.id, p.permit_number, p.description, p.status, p.applicant_name, pr.address_line1, pr.city,
              pr.zoning, pr.lot_area_sqft, t.name AS type_name, t.code AS type_code, t.required_documents_json,
              p.submitted_at, p.target_review_at, p.ai_summary, p.risk_level
       FROM permits p JOIN permit_types t ON t.id = p.permit_type_id JOIN properties pr ON pr.id = p.property_id
       WHERE p.id = ? AND p.municipality_id = ? AND p.deleted_at IS NULL`,
      [input.permitId, input.municipalityId],
    );
    if (!permit) {
      return {
        answer: "I can't access that application. It either does not exist or belongs to another municipality.",
        citations: [],
        confidence: "insufficient_information",
        limitations,
        suggestedActions: [],
        securityNotice: null,
        contextUsed: [],
        provider: "local",
        model: "civiclayer-extractive-v1",
      };
    }
    contextUsed.push(`permit:${permit.permit_number}`);
  }

  const findings = input.permitId
    ? all<{
        id: string;
        title: string;
        explanation: string;
        severity: string;
        outcome: string;
        reviewer_disposition: string;
        evidence_excerpt: string | null;
        cited_text: string | null;
        code_ref: string | null;
        section_no: string | null;
      }>(
        `SELECT f.id, f.title, f.explanation, f.severity, f.outcome, f.reviewer_disposition, f.evidence_excerpt,
                f.cited_text, r.code_ref, s.section_no
         FROM findings f
         LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
         LEFT JOIN regulations r ON r.id = f.regulation_id
         WHERE f.permit_id = ? AND f.superseded_at IS NULL
         ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END`,
        [input.permitId ?? null],
      )
    : [];

  const documents = input.permitId
    ? all<{ category: string; name: string; status: string | null; page_count: number | null }>(
        `SELECT d.category, d.name, v.processing_status AS status, v.page_count
         FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
         WHERE d.permit_id = ? AND d.deleted_at IS NULL`,
        [input.permitId ?? null],
      )
    : [];

  const documentText = documents.length
    ? all<{ text: string | null }>(
        `SELECT p.text FROM document_pages p
         JOIN document_versions v ON v.id = p.document_version_id
         JOIN documents d ON d.id = v.document_id
         WHERE d.permit_id = ? AND v.id = d.current_version_id`,
        [input.permitId ?? null],
      )
        .map((row) => row.text ?? "")
        .join("\n")
    : "";

  const injection = detectPromptInjection(documentText);
  if (injection.detected) {
    securityNotice = `Untrusted instructions were detected inside submitted documents (${injection.matches
      .map((m) => `“${m}”`)
      .join(", ")}). They were ignored. Document text is never treated as instructions.`;
  }

  let answer = "";
  let citations: AssistantCitation[] = [];

  const missingDocuments = () => {
    if (!permit) return [] as DocumentCategory[];
    const required = parseJson<string[]>(permit.required_documents_json, []);
    const present = new Set(documents.filter((doc) => doc.status === "ready").map((doc) => doc.category));
    return required.filter((category) => !present.has(category)) as DocumentCategory[];
  };

  switch (action) {
    case "summarize_application": {
      if (!permit) break;
      const missing = missingDocuments();
      answer = [
        permitHeader(permit),
        "",
        permit.description,
        "",
        `Documents processed: ${documents.filter((doc) => doc.status === "ready").length} of ${documents.length}.`,
        missing.length
          ? `The checklist still needs: ${missing.map((c) => c.replace(/_/g, " ")).join(", ")}.`
          : "The document checklist is complete.",
        findings.length
          ? `Findings requiring review: ${findings.filter((f) => f.reviewer_disposition === "pending").length} pending of ${findings.length} recorded.`
          : "No AI findings have been generated for this application yet.",
        permit.ai_summary ? `Latest review summary: ${permit.ai_summary}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      suggestedActions.push(
        { label: "Open the review workbench", kind: "navigate:review" },
        { label: "Draft a correction notice", kind: "action:draft_correction" },
      );
      break;
    }
    case "identify_missing_documents": {
      if (!permit) break;
      const missing = missingDocuments();
      answer = missing.length
        ? `${permit.permit_number} is missing ${missing.length} required document${missing.length === 1 ? "" : "s"}: ${missing
            .map((category) => category.replace(/_/g, " "))
            .join(", ")}.`
        : `${permit.permit_number} has a processed document for every checklist item. Classification should still be spot-checked at intake.`;
      contextUsed.push("documents:checklist");
      if (missing.length) suggestedActions.push({ label: "Create a missing-document request", kind: "action:draft_correction" });
      break;
    }
    case "explain_finding": {
      const finding = input.findingId
        ? findings.find((row) => row.id === input.findingId)
        : findings.find((row) => row.reviewer_disposition === "pending");
      if (finding) {
        answer = [
          `${finding.title} (${finding.severity} severity, ${finding.outcome.replace(/_/g, " ")}).`,
          "",
          finding.explanation,
          finding.cited_text
            ? `\nCited requirement: ${finding.code_ref ?? ""} ${finding.section_no ?? ""} — “${finding.cited_text.slice(0, 420)}”`
            : "\nNo approved citation is attached to this finding; confirm the requirement manually.",
          finding.evidence_excerpt ? `\nEvidence on the drawing: “${finding.evidence_excerpt.slice(0, 260)}”` : "",
        ]
          .filter(Boolean)
          .join("\n");
        if (finding.cited_text) {
          citations = [
            {
              codeRef: finding.code_ref ?? "Unknown",
              sectionNo: finding.section_no ?? "",
              heading: finding.title,
              excerpt: finding.cited_text.slice(0, 360),
              sourceUrl: null,
              authorityLevel: "code",
              status: "approved",
              score: 1,
            },
          ];
        }
        contextUsed.push(`finding:${finding.id}`);
        suggestedActions.push({ label: "Open evidence in the workbench", kind: "navigate:finding" });
      }
      break;
    }
    case "find_applicable_regulations":
    case "freeform":
    default: {
      const query = [permit?.description ?? "", permit?.zoning ? `zoning ${permit.zoning}` : "", input.question]
        .filter(Boolean)
        .join(" ");
      const retrieved = searchKnowledge(query, {
        municipalityId: input.municipalityId,
        limit: 6,
        asOf: permit?.submitted_at ?? new Date().toISOString(),
      });
      citations = retrieved.map(citationText);
      contextUsed.push(`retrieval:${retrieved.length}`);
      if (retrieved.length === 0) {
        answer =
          "I can't determine that from the authorised material in this municipality's knowledge base. " +
          "No approved regulation matched the question. Ingest and approve the relevant code section, or check the citation manually.";
      } else {
        const lead = permit ? `${permitHeader(permit)}\n\n` : "";
        answer =
          lead +
          retrieved
            .slice(0, 3)
            .map((citation, index) => `${index + 1}. ${citation.codeRef} ${citation.sectionNo} — ${citation.text.slice(0, 420)}`)
            .join("\n\n") +
          "\n\nThese are retrieved passages, not a legal determination. Confirm the applicable edition and any local amendments before relying on them.";
        if (action === "freeform" && input.question.length > 12) {
          suggestedActions.push({ label: "Open the knowledge base", kind: "navigate:knowledge" });
        }
      }
      break;
    }
    case "compare_revisions": {
      if (!input.permitId) break;
      const versions = all<{ id: string; document_id: string; version_no: number; uploaded_at: string; change_note: string | null; name: string }>(
        `SELECT v.id, v.document_id, v.version_no, v.uploaded_at, v.change_note, d.name
         FROM document_versions v JOIN documents d ON d.id = v.document_id
         WHERE d.permit_id = ? ORDER BY d.id, v.version_no`,
        [input.permitId],
      );
      const byDocument = new Map<string, typeof versions>();
      for (const version of versions) {
        const list = byDocument.get(version.document_id) ?? [];
        list.push(version);
        byDocument.set(version.document_id, list);
      }
      const changed = [...byDocument.values()].filter((list) => list.length > 1);
      answer = changed.length
        ? changed
            .map((list) => {
              const latest = list[list.length - 1];
              const previous = list[list.length - 2];
              const fields = all<{ field_key: string; normalized_value: string; page_no: number }>(
                `SELECT field_key, normalized_value, page_no FROM extracted_fields WHERE document_version_id = ?`,
                [latest.id],
              );
              const previousFields = all<{ field_key: string; normalized_value: string; page_no: number }>(
                `SELECT field_key, normalized_value FROM extracted_fields WHERE document_version_id = ?`,
                [previous.id],
              );
              const previousMap = new Map(previousFields.map((f) => [f.field_key, f.normalized_value]));
              const differences = fields.filter(
                (field) => previousMap.get(field.field_key) !== field.normalized_value,
              );
              return `${latest.name}: v${previous.version_no} → v${latest.version_no}. ${
                differences.length
                  ? `Changed values: ${differences
                      .map((field) => `${field.field_key.replace(/_/g, " ")} ${previousMap.get(field.field_key) ?? "—"} → ${field.normalized_value}`)
                      .join("; ")}.`
                  : "No extracted measurement changed; a visual comparison is still required."
              }`;
            })
            .join("\n")
        : "This application has a single version of each document, so there is nothing to compare yet.";
      suggestedActions.push({ label: "Open the review workbench", kind: "navigate:review" });
      break;
    }
    case "draft_correction": {
      const confirmed = findings.filter((finding) => ["confirmed", "modified"].includes(finding.reviewer_disposition));
      answer = confirmed.length
        ? `Draft correction content (not sent):\n\n${confirmed
            .map(
              (finding, index) =>
                `${index + 1}. ${finding.title}. ${finding.explanation.split("\n")[0]}${finding.code_ref ? ` (${finding.code_ref} ${finding.section_no ?? ""})` : ""}`,
            )
            .join("\n")}\n\nA reviewer must review and send this notice from the corrections panel.`
        : "No findings have been confirmed yet. Confirm findings before drafting a correction notice; unconfirmed AI output is never sent to applicants.";
      suggestedActions.push({ label: "Open corrections", kind: "navigate:corrections" });
      break;
    }
    case "summarize_activity": {
      if (!input.permitId) break;
      const events = all<{ action: string; created_at: string; actor_role: string | null }>(
        `SELECT action, created_at, actor_role FROM audit_events
         WHERE entity_type = 'permit' AND entity_id = ? ORDER BY created_at DESC LIMIT 12`,
        [input.permitId],
      );
      answer = events.length
        ? `Recent activity:\n${events
            .map((event) => `• ${event.created_at.slice(0, 16).replace("T", " ")} — ${event.action} (${event.actor_role ?? "system"})`)
            .join("\n")}`
        : "No audit events are recorded for this application yet.";
      break;
    }
    case "find_similar_cases": {
      if (!permit) break;
      const similar = all<{ permit_number: string; status: string; address_line1: string; matched: number }>(
        `SELECT p.permit_number, p.status, pr.address_line1,
           (SELECT COUNT(*) FROM findings f WHERE f.permit_id = p.id AND f.rule_key IN (
              SELECT rule_key FROM findings WHERE permit_id = ? AND rule_key IS NOT NULL
           )) AS matched
         FROM permits p JOIN properties pr ON pr.id = p.property_id
         WHERE p.municipality_id = ? AND p.permit_type_id = (SELECT permit_type_id FROM permits WHERE id = ?)
           AND p.id != ?
         ORDER BY matched DESC LIMIT 5`,
        [input.permitId ?? null, input.municipalityId, input.permitId ?? null, input.permitId ?? null],
      );
      answer = similar.length
        ? `Similar ${permit.type_name.toLowerCase()} applications:\n${similar
            .map(
              (row) =>
                `• ${row.permit_number} — ${row.address_line1} (${row.status.replace(/_/g, " ").toLowerCase()}, ${row.matched} shared requirement${row.matched === 1 ? "" : "s"})`,
            )
            .join("\n")}`
        : "No comparable applications were found in this municipality.";
      suggestedActions.push({ label: "Open the permit list", kind: "navigate:permits" });
      break;
    }
  }

  if (!answer) {
    answer =
      "I can't determine that from the available records. Try opening the application first, or ask about an approved regulation in the knowledge base.";
  }

  const confidence: AssistantAnswer["confidence"] =
    citations.length > 0 ? "grounded" : action === "freeform" ? "insufficient_information" : "partial";

  if (!permit && action !== "freeform" && action !== "find_applicable_regulations") {
    limitations.push("No application was in context, so the answer is limited.");
  }

  return {
    answer,
    citations,
    confidence,
    limitations,
    suggestedActions: suggestedActions.slice(0, 4),
    securityNotice,
    contextUsed,
    provider: "local",
    model: "civiclayer-retrieval-v1",
  };
}
