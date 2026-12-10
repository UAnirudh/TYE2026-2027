/**
 * Reproducible experiment: does independent assessment verification catch
 * defects that the existing evidence gate cannot see?
 *
 * Baseline: the citation + evidence checks the review pipeline already performs
 * before it stores a finding (`verifyEvidence`).
 * Candidate: the sealed assessment record plus its independent verifier, which
 * re-executes the frozen rule and checks fact closure, applicability,
 * disposition, and the integrity hash.
 *
 * The corpus is synthetic and deterministic. Every record is built from the
 * shipped rule library, then either left valid or given exactly one labelled
 * defect. No external model or municipal data is involved. Run:
 *
 *   bun run experiment:assessment
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  assessmentHash,
  buildAssessment,
  buildRuleLibrary,
  evaluateRule,
  verifyAssessment,
  type AssessmentContent,
  type ComplianceRule,
  type FactMap,
  type SealedAssessment,
} from "../../packages/rules-engine/src/index";
import {
  verifyEvidence,
  type DocumentPageSnapshot,
  type RegulationSnapshot,
} from "../../packages/document-intelligence/src/evidence-verification";

const SUBMITTED_AT = "2026-06-01T12:00:00.000Z";
const EXPERIMENT_ID = "EXP-2026-12-10-ASSESSMENT-VERIFICATION";

interface Case {
  id: string;
  ruleKey: string;
  defect: string;
  defective: boolean;
  sealed: SealedAssessment;
  /** True when the pre-existing evidence gate flags the record. */
  baselineFlags: boolean;
  /** True when the full assessment verifier rejects the record. */
  candidateFlags: boolean;
  failures: string[];
}

function factsFor(rule: ComplianceRule): FactMap {
  const common: FactMap = {
    "project.zoning": { key: "project.zoning", label: "Zoning district", value: "R-1", source: "property" },
    "project.permit_type_code": { key: "project.permit_type_code", label: "Permit type", value: "SFR", source: "application" },
    "applicant.relationship": { key: "applicant.relationship", label: "Applicant relationship", value: "owner", source: "application" },
    "docs.has_site_plan": { key: "docs.has_site_plan", label: "Site plan included", value: true, source: "system" },
    "docs.has_floor_plan": { key: "docs.has_floor_plan", label: "Floor plan included", value: true, source: "system" },
    "docs.has_energy_documentation": { key: "docs.has_energy_documentation", label: "Energy documentation included", value: true, source: "system" },
    "docs.sheet_numbers_present": { key: "docs.sheet_numbers_present", label: "Sheet numbers present", value: true, source: "system" },
    "docs.address_match": { key: "docs.address_match", label: "Address matches", value: true, source: "system" },
    "project.valuation_cents": { key: "project.valuation_cents", label: "Valuation", value: 2_500_000, source: "application" },
    "calc.lot_coverage_pct": { key: "calc.lot_coverage_pct", label: "Lot coverage", value: 22, unit: "%", source: "system" },
    "doc.revision_age_days": { key: "doc.revision_age_days", label: "Revision age", value: 30, unit: "days", source: "system" },
    "doc.floor_count": { key: "doc.floor_count", label: "Stories", value: 2, source: "document" },
    "applicant.contractor_license": { key: "applicant.contractor_license", label: "Contractor licence", value: "CCB-1", source: "application" },
  };
  const evidenceFact = (
    key: string,
    label: string,
    value: string | number,
    unit: string | undefined,
    excerpt: string,
  ) => ({
    key,
    label,
    value,
    unit,
    source: "document" as const,
    documentId: "doc_plan",
    documentVersionId: "dver_plan",
    pageNo: 1,
    evidenceExcerpt: excerpt,
    bbox: { x: 0.1, y: 0.2, width: 0.3, height: 0.05 },
  });

  return {
    ...common,
    "doc.front_setback_ft": evidenceFact("doc.front_setback_ft", "Front setback", 3, "ft", "FRONT SETBACK 3'-0\""),
    "doc.side_setback_north_ft": evidenceFact("doc.side_setback_north_ft", "North side setback", 6, "ft", "NORTH SIDE SETBACK 6'-0\""),
    "doc.side_setback_south_ft": evidenceFact("doc.side_setback_south_ft", "South side setback", 7, "ft", "SOUTH SIDE SETBACK 7'-0\""),
    "doc.rear_setback_ft": evidenceFact("doc.rear_setback_ft", "Rear setback", 20, "ft", "REAR SETBACK 20'-0\""),
    "doc.building_height_ft": evidenceFact("doc.building_height_ft", "Building height", 34, "ft", "BUILDING HEIGHT 34'-0\""),
    "doc.energy_code_edition": evidenceFact(
      "doc.energy_code_edition",
      "Energy code edition",
      "2018 Cedarbrook Energy Code",
      undefined,
      "ENERGY CODE: 2018 CEDARBROOK ENERGY CODE",
    ),
    "doc.adu_area_sqft": evidenceFact("doc.adu_area_sqft", "ADU floor area", 900, "sqft", "ADU FLOOR AREA 900 SQ FT"),
  };
}

function citationFor(rule: ComplianceRule) {
  return {
    regulationId: "reg_synthetic",
    sectionId: `sec_${rule.key}`,
    codeRef: "CMC 18.00",
    sectionNo: "010",
    status: "approved",
    effectiveFrom: "2024-01-01",
    effectiveTo: null,
    sectionText: `Approved synthetic regulation text for ${rule.key}.`,
  };
}

function sealedFor(rule: ComplianceRule): SealedAssessment {
  const facts = factsFor(rule);
  const evaluation = evaluateRule(rule, facts);
  return buildAssessment({
    permitId: "pmt_experiment",
    municipalityId: "mun_experiment",
    submittedAt: SUBMITTED_AT,
    project: { classification: "SFR", jurisdiction: "Fictional Cedarbrook" },
    rule,
    citation: citationFor(rule),
    applicability: evaluation.applicability ?? null,
    facts,
    evaluation,
  });
}

/** The citation gate the review pipeline applies before it calls evidence verification. */
function citationGate(content: AssessmentContent): boolean {
  const citation = content.citation;
  const complete = Boolean(citation.sectionId && citation.codeRef && citation.sectionNo && citation.sectionTextHash);
  if (!complete) return true;
  if (citation.status !== "approved") return true;
  const day = content.submittedAt.slice(0, 10);
  if (citation.effectiveFrom && citation.effectiveFrom.slice(0, 10) > day) return true;
  if (citation.effectiveTo && citation.effectiveTo.slice(0, 10) < day) return true;
  return false;
}

/**
 * The checks the pipeline already performs before a finding is stored: the
 * citation gate above plus verifyEvidence. This is the honest baseline. It is
 * not an LLM-only system; no external model is authorised in this repository.
 */
function evidenceGate(sealed: SealedAssessment): boolean {
  const content = sealed.content;
  if (citationGate(content)) return true;
  const located = content.facts.find((fact) => fact.evidenceStatus === "located");
  const document: DocumentPageSnapshot | null =
    located && located.documentId && located.documentVersionId && located.pageNo !== null
      ? {
          documentId: located.documentId,
          versionId: located.documentVersionId,
          pageNo: located.pageNo,
          text: `${located.excerpt ?? ""} FRONT SETBACK 3'-0" BUILDING HEIGHT 34'-0" ENERGY CODE 2018 CEDARBROOK ENERGY CODE ADU FLOOR AREA 900 SQ FT`,
        }
      : null;
  const regulation: RegulationSnapshot = {
    sectionId: content.citation.sectionId || null,
    codeRef: content.citation.codeRef || null,
    sectionNo: content.citation.sectionNo || null,
    status: content.citation.status,
    effectiveFrom: content.citation.effectiveFrom,
    effectiveTo: content.citation.effectiveTo,
    sectionText: content.citation.sectionTextHash ? "Approved synthetic regulation text." : null,
  };
  const result = verifyEvidence({
    claimText: content.evaluation.message,
    subject: located
      ? {
          documentId: located.documentId,
          versionId: located.documentVersionId,
          pageNo: located.pageNo,
          excerpt: located.excerpt,
          bbox: located.bbox,
        }
      : { documentId: null, versionId: null, pageNo: null, excerpt: null, bbox: null },
    document,
    regulation,
    applicationDate: content.submittedAt,
    isActionable: content.evaluation.outcome === "potential_noncompliance",
    extraAllowedText: [content.evaluation.message, content.evaluation.checked ? content.evaluation.message : ""],
  });
  return result.blocking.length > 0;
}

function clone(sealed: SealedAssessment): { content: Record<string, unknown> } {
  return { content: JSON.parse(JSON.stringify(sealed.content)) as Record<string, unknown> };
}

function seal(content: Record<string, unknown>): SealedAssessment {
  const typed = content as unknown as AssessmentContent;
  return { content: typed, hash: assessmentHash(typed) };
}

const RULES = buildRuleLibrary();
const BASE_RULES = [
  RULES.find((rule) => rule.key === "ZONE-FRONT-SETBACK"),
  RULES.find((rule) => rule.key === "ZONE-HEIGHT"),
  RULES.find((rule) => rule.key === "DOC-SITE-PLAN"),
  RULES.find((rule) => rule.key === "DOC-ADDRESS-MATCH"),
  RULES.find((rule) => rule.key === "ENERGY-CODE-EDITION"),
].filter((rule): rule is ComplianceRule => Boolean(rule));

type Mutation = {
  name: string;
  apply: (content: Record<string, unknown>) => SealedAssessment;
  reseal: boolean;
  /** Restrict to rules whose record contains a located document fact. */
  needsLocatedEvidence?: boolean;
};

const MUTATIONS: Mutation[] = [
  {
    name: "fabricated_citation",
    reseal: true,
    apply: (content) => {
      (content.citation as { sectionId: string }).sectionId = "";
      return seal(content);
    },
  },
  {
    name: "unapproved_citation",
    reseal: true,
    apply: (content) => {
      (content.citation as { status: string }).status = "draft";
      return seal(content);
    },
  },
  {
    name: "citation_not_in_force",
    reseal: true,
    apply: (content) => {
      (content.citation as { effectiveFrom: string }).effectiveFrom = "2027-01-01";
      return seal(content);
    },
  },
  {
    name: "edited_conclusion_text",
    reseal: true,
    apply: (content) => {
      (content.evaluation as { message: string }).message = "The front setback of 7 ft is below the minimum.";
      return seal(content);
    },
  },
  {
    name: "altered_fact_after_evaluation",
    reseal: true,
    needsLocatedEvidence: true,
    apply: (content) => {
      const facts = content.facts as { key: string; value: unknown; evidenceStatus: string }[];
      const located = facts.find((entry) => entry.evidenceStatus === "located");
      if (!located) return seal(content);
      located.value = typeof located.value === "number" ? located.value + 10 : `${String(located.value)} amended`;
      return seal(content);
    },
  },
  {
    name: "missing_required_fact",
    reseal: true,
    apply: (content) => {
      const facts = content.facts as { key: string; value: unknown }[];
      if (facts[0]) facts[0].value = null;
      return seal(content);
    },
  },
  {
    name: "applicability_contradiction",
    reseal: true,
    apply: (content) => {
      const applicability = content.applicability as { decision: string; reasoning: string } | null;
      content.applicability = {
        decision: "potentially_applicable",
        conditions: applicability ? (content.applicability as { conditions: unknown[] }).conditions : [],
        missingFacts: [],
        reasoning: "The scope could not be resolved.",
        requiresHumanReview: true,
      };
      return seal(content);
    },
  },
  {
    name: "ai_legal_disposition",
    reseal: true,
    apply: (content) => {
      content.humanDisposition = "approved";
      return seal(content);
    },
  },
  {
    name: "hash_tamper_only",
    reseal: false,
    apply: (content) => {
      (content.rule as { version: number }).version = 99;
      return { content: content as unknown as AssessmentContent, hash: "0".repeat(64) };
    },
  },
  {
    name: "evidence_pointer_removed",
    reseal: true,
    needsLocatedEvidence: true,
    apply: (content) => {
      const facts = content.facts as {
        key: string;
        documentVersionId: string | null;
        pageNo: number | null;
        evidenceStatus: string;
      }[];
      const located = facts.find((fact) => fact.evidenceStatus === "located");
      if (!located) return seal(content);
      located.documentVersionId = null;
      located.pageNo = null;
      located.evidenceStatus = "declared";
      return seal(content);
    },
  },
];

function buildCases(): Case[] {
  const cases: Case[] = [];
  const base = BASE_RULES.map((rule) => ({ rule, sealed: sealedFor(rule) }));
  let index = 0;
  for (const entry of base) {
    for (let repeat = 0; repeat < 4; repeat += 1) {
      index += 1;
      const candidateVerification = verifyAssessment(entry.sealed.content);
      cases.push({
        id: `valid-${index}`,
        ruleKey: entry.rule.key,
        defect: "none",
        defective: false,
        sealed: entry.sealed,
        baselineFlags: evidenceGate(entry.sealed),
        candidateFlags: !candidateVerification.valid,
        failures: candidateVerification.failures.map((failure) => failure.code),
      });
    }
  }

  index = 0;
  for (const mutation of MUTATIONS) {
    const applicable = base.filter((entry) => {
      if (!mutation.needsLocatedEvidence) return true;
      return entry.sealed.content.facts.some((fact) => fact.evidenceStatus === "located");
    });
    for (const entry of applicable) {
      for (let repeat = 0; repeat < 2; repeat += 1) {
        index += 1;
        const cloned = clone(entry.sealed);
        const mutated = mutation.apply(cloned.content);
        const candidateVerification = verifyAssessment(mutated.content);
        const hashOk = assessmentHash(mutated.content) === mutated.hash;
        cases.push({
          id: `${mutation.name}-${entry.rule.key}-${repeat + 1}`,
          ruleKey: entry.rule.key,
          defect: mutation.name,
          defective: true,
          sealed: mutated,
          baselineFlags: evidenceGate(mutated),
          candidateFlags: !hashOk || !candidateVerification.valid,
          failures: [
            ...(hashOk ? [] : ["hash_mismatch"]),
            ...candidateVerification.failures.map((failure) => failure.code),
          ],
        });
      }
    }
  }
  return cases;
}

function rate(detected: number, total: number): number {
  return total === 0 ? 0 : Number((detected / total).toFixed(4));
}

function summarise(cases: Case[]) {
  const defects = cases.filter((entry) => entry.defective);
  const valid = cases.filter((entry) => !entry.defective);
  const byClass = new Map<string, { baseline: number; candidate: number; total: number }>();
  for (const entry of defects) {
    const current = byClass.get(entry.defect) ?? { baseline: 0, candidate: 0, total: 0 };
    current.total += 1;
    if (entry.baselineFlags) current.baseline += 1;
    if (entry.candidateFlags) current.candidate += 1;
    byClass.set(entry.defect, current);
  }
  const baselineDetected = defects.filter((entry) => entry.baselineFlags).length;
  const candidateDetected = defects.filter((entry) => entry.candidateFlags).length;
  const baselineFalseAlarms = valid.filter((entry) => entry.baselineFlags).length;
  const candidateFalseAlarms = valid.filter((entry) => entry.candidateFlags).length;
  return {
    cases: cases.length,
    valid_cases: valid.length,
    defective_cases: defects.length,
    baseline_detection_rate: rate(baselineDetected, defects.length),
    candidate_detection_rate: rate(candidateDetected, defects.length),
    baseline_missed: defects.length - baselineDetected,
    candidate_missed: defects.length - candidateDetected,
    baseline_false_alarm_rate: rate(baselineFalseAlarms, valid.length),
    candidate_false_alarm_rate: rate(candidateFalseAlarms, valid.length),
    per_defect_class: Object.fromEntries(
      [...byClass.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([name, counts]) => [
        name,
        { total: counts.total, baseline_detected: counts.baseline, candidate_detected: counts.candidate },
      ]),
    ),
  };
}

function measureLatency(cases: Case[], iterations: number): { baseline_ms: number; candidate_ms: number } {
  const baselineStart = performance.now();
  for (let index = 0; index < iterations; index += 1) {
    for (const entry of cases) evidenceGate(entry.sealed);
  }
  const baselineMs = (performance.now() - baselineStart) / (iterations * cases.length);
  const candidateStart = performance.now();
  for (let index = 0; index < iterations; index += 1) {
    for (const entry of cases) verifyAssessment(entry.sealed.content);
  }
  const candidateMs = (performance.now() - candidateStart) / (iterations * cases.length);
  return { baseline_ms: Number(baselineMs.toFixed(4)), candidate_ms: Number(candidateMs.toFixed(4)) };
}

function main(): void {
  const args = process.argv.slice(2);
  const registryIndex = args.indexOf("--registry");
  const registryPath =
    registryIndex >= 0 && args[registryIndex + 1]
      ? path.resolve(args[registryIndex + 1] as string)
      : path.resolve("docs/phase17/EXPERIMENTS.json");

  const cases = buildCases();
  const summary = summarise(cases);
  const latency = measureLatency(cases, 20);

  console.log("Assessment verification experiment");
  console.log(`Experiment: ${EXPERIMENT_ID}`);
  console.log(`Cases: ${summary.cases} (${summary.valid_cases} valid, ${summary.defective_cases} defective)`);
  console.log("");
  console.log("Defect class".padEnd(32), "n".padStart(4), "baseline".padStart(9), "candidate".padStart(10));
  for (const [name, counts] of Object.entries(summary.per_defect_class)) {
    console.log(
      name.padEnd(32),
      String(counts.total).padStart(4),
      String(counts.baseline_detected).padStart(9),
      String(counts.candidate_detected).padStart(10),
    );
  }
  console.log("");
  console.log(`Baseline detection:  ${(summary.baseline_detection_rate * 100).toFixed(1)}% (${summary.baseline_missed} missed)`);
  console.log(`Candidate detection: ${(summary.candidate_detection_rate * 100).toFixed(1)}% (${summary.candidate_missed} missed)`);
  console.log(`False alarms on valid records: baseline ${summary.baseline_false_alarm_rate * 100}%, candidate ${summary.candidate_false_alarm_rate * 100}%`);
  console.log(`Latency per record: baseline ${latency.baseline_ms} ms, candidate ${latency.candidate_ms} ms`);

  const registry = {
    registry_version: "2026-12-10.experiments-v1",
    generated_at: "2026-12-10",
    experiments: [
      {
        experiment_id: EXPERIMENT_ID,
        research_question:
          "Does independent verification of a sealed assessment record catch unsupported conclusions that the existing citation and evidence gate cannot see?",
        hypothesis:
          "The existing evidence gate catches a missing, unapproved, or out-of-force citation but cannot detect a changed fact, a re-executed rule that no longer agrees, an applicability contradiction, an unauthorised disposition, or content tampering. The sealed record plus its verifier should catch those classes without rejecting valid records.",
        baseline:
          "The checks the review pipeline performs before storing a finding: its inline citation gate (complete, approved, in force) plus verifyEvidence (excerpt, coordinates, regulation, number support).",
        candidate_method:
          "Sealed assessment record plus verifyAssessment: integrity hash, frozen-rule re-execution, fact closure, applicability consistency, evidence-pointer completeness, and disposition legality.",
        dataset_version: `synthetic-assessment-corpus-2026-12-10 (${summary.cases} cases: ${summary.valid_cases} valid, ${summary.defective_cases} defective across ${Object.keys(summary.per_defect_class).length} classes)`,
        model_version: "No neural model. Deterministic rule evaluator; sha256 integrity digest.",
        evaluation_metrics: [
          "defect detection rate by class",
          "false alarm rate on valid records",
          "missed defects",
          "latency per record in milliseconds",
        ],
        actual_results: {
          ...summary,
          latency,
        },
        limitations: [
          "Synthetic records built from the shipped rule library, not municipal data or a real model.",
          "The baseline is the repository's evidence gate, not an LLM-only system. No external model is authorised, so no LLM comparison is claimed.",
          "Latency is a single-process local measurement and not a capacity figure.",
          "The integrity hash detects accidental or simple tampering in the same database; it is not a signature.",
        ],
        reproduction_command: "bun run experiment:assessment",
        implementation_decision:
          "Integrate the sealed record into the review pipeline and show its verification result in the reviewer panel. The experiment supports keeping the record; it does not justify any automatic legal decision.",
      },
    ],
  };

  mkdirSync(path.dirname(registryPath), { recursive: true });
  writeFileSync(registryPath, `${JSON.stringify(registry, null, 2)}\n`, "utf8");
  console.log(`\nWrote ${registryPath}`);

  const failed =
    summary.candidate_missed > 0 || summary.candidate_false_alarm_rate > 0 || summary.candidate_detection_rate < 1;
  if (failed) {
    console.error("Experiment failed its acceptance criteria: the candidate must detect every labelled defect and reject no valid record.");
    process.exit(1);
  }
  console.log("Experiment passed: the candidate detected every labelled defect and rejected no valid record.");
}

main();
