import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_VERSION,
  assessmentHash,
  buildAssessment,
  summariseAssessment,
  verifyAssessment,
  verifySealedAssessment,
  type AssessmentContent,
  type AssessmentInput,
  type SealedAssessment,
} from "./assessment";
import type { ApplicabilityAssessment } from "./applicability";
import type { ComplianceRule, FactMap, RuleEvaluation } from "./types";
import { evaluateRule } from "./evaluate";

const RULE: ComplianceRule = {
  key: "ZONE-FRONT-SETBACK",
  name: "Front setback",
  description: "Structures must be set back at least 5 ft.",
  category: "zoning",
  severity: "high",
  requirementKey: "front_setback",
  citationHint: "CMC 18.14.030(A)",
  version: 3,
  logic: {
    appliesWhen: [{ fact: "project.zoning", op: "in", value: ["R-1", "R-2"], label: "Zoning district" }],
    requires: ["doc.front_setback_ft"],
    all: [{ fact: "doc.front_setback_ft", op: "gte", value: 5, label: "Front setback" }],
    outcomeWhenPass: "satisfied",
    outcomeWhenFail: "potential_noncompliance",
    passMessage: "The front setback of {doc.front_setback_ft} meets the 5 ft minimum.",
    failMessage: "The front setback of {doc.front_setback_ft} is less than the 5 ft minimum.",
  },
};

const CITATION = {
  regulationId: "reg_cedar",
  sectionId: "sec_setback",
  codeRef: "CMC 18.14.030",
  sectionNo: "(A)",
  status: "approved",
  effectiveFrom: "2024-01-01",
  effectiveTo: null,
  sectionText: "Structures must be set back at least five feet from the front property line.",
};

function facts(value: number | null = 3): FactMap {
  return {
    "project.zoning": { key: "project.zoning", label: "Zoning district", value: "R-1", source: "property" },
    "doc.front_setback_ft": {
      key: "doc.front_setback_ft",
      label: "Front setback",
      value,
      unit: "ft",
      source: "document",
      documentId: "doc_plan",
      documentVersionId: "dver_plan_2",
      pageNo: 1,
      evidenceExcerpt: "FRONT SETBACK 3'-0\"",
      bbox: { x: 0.1, y: 0.2, width: 0.2, height: 0.03 },
    },
  };
}

function input(overrides: Partial<AssessmentInput> = {}): AssessmentInput {
  const factMap = overrides.facts ?? facts();
  const evaluation: RuleEvaluation = overrides.evaluation ?? evaluateRule(RULE, factMap);
  return {
    permitId: "pmt_1",
    municipalityId: "mun_cedar",
    submittedAt: "2026-06-01T12:00:00.000Z",
    project: { classification: "SFR", jurisdiction: "Cedarbrook" },
    rule: RULE,
    citation: CITATION,
    applicability: evaluation.applicability ?? null,
    facts: factMap,
    evaluation,
    ...overrides,
  };
}

function sealed(overrides: Partial<AssessmentInput> = {}): SealedAssessment {
  return buildAssessment(input(overrides));
}

function mutate(record: SealedAssessment, change: (content: Record<string, unknown>) => void): SealedAssessment {
  const raw = JSON.parse(JSON.stringify(record.content)) as Record<string, unknown>;
  change(raw);
  const content = raw as unknown as AssessmentContent;
  return { content, hash: assessmentHash(content) };
}

describe("buildAssessment", () => {
  it("seals a complete record that independently verifies", () => {
    const record = sealed();
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(true);
    expect(verification.failures).toEqual([]);
    expect(verification.reexecuted?.outcome).toBe("potential_noncompliance");
    expect(record.content.assessmentVersion).toBe(ASSESSMENT_VERSION);
    expect(record.content.rule.version).toBe(3);
    expect(record.content.citation.sectionTextHash).toHaveLength(64);
    expect(record.content.facts.find((fact) => fact.key === "doc.front_setback_ft")?.evidenceStatus).toBe("located");
    expect(record.content.dependencies.find((entry) => entry.kind === "regulation_version")?.resolved).toBe(true);
    expect(record.hash).toBe(assessmentHash(record.content));
  });

  it("records unresolved required facts as dependencies instead of inventing a value", () => {
    const emptyFacts: FactMap = {
      "project.zoning": { key: "project.zoning", label: "Zoning district", value: "R-1", source: "property" },
    };
    const record = sealed({ facts: emptyFacts });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(true);
    expect(record.content.evaluation.outcome).toBe("unable_to_determine");
    const dependency = record.content.dependencies.find((entry) => entry.key === "doc.front_setback_ft");
    expect(dependency?.resolved).toBe(false);
    expect(verification.limitations.some((line) => /Unresolved dependency/i.test(line))).toBe(true);
  });
});

describe("verifyAssessment", () => {
  it("detects content changed after sealing", () => {
    const record = sealed();
    const tampered = mutate(record, (content) => {
      const factsRaw = content.facts as { key: string; value: unknown }[];
      const fact = factsRaw.find((entry) => entry.key === "doc.front_setback_ft");
      if (fact) fact.value = 6;
      content.hashNote = "edited";
    });
    const verification = verifySealedAssessment({ content: tampered.content, hash: record.hash });

    expect(verification.valid).toBe(false);
    expect(verification.failures[0]?.code).toBe("hash_mismatch");
  });

  it("detects a resealed record whose facts no longer produce the recorded outcome", () => {
    const record = sealed();
    const tampered = mutate(record, (content) => {
      const factsRaw = content.facts as { key: string; value: unknown }[];
      const fact = factsRaw.find((entry) => entry.key === "doc.front_setback_ft");
      if (fact) fact.value = 6;
    });
    const verification = verifySealedAssessment(tampered);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "rule_reexecution_mismatch")).toBe(true);
    expect(verification.reexecuted?.outcome).toBe("satisfied");
  });

  it("refuses a citation that is not approved", () => {
    const record = mutate(sealed(), (content) => {
      const citation = content.citation as { status: string };
      citation.status = "draft";
    });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "citation_not_approved")).toBe(true);
  });

  it("refuses a citation that took effect after submission", () => {
    const record = mutate(sealed(), (content) => {
      const citation = content.citation as { effectiveFrom: string };
      citation.effectiveFrom = "2027-01-01";
    });
    const verification = verifySealedAssessment(record);

    expect(verification.failures.some((failure) => failure.code === "citation_not_in_force")).toBe(true);
  });

  it("refuses a definitive outcome when applicability was never decided", () => {
    const unresolved: ApplicabilityAssessment = {
      decision: "potentially_applicable",
      conditions: [],
      missingFacts: [],
      reasoning: "The use could not be resolved.",
      requiresHumanReview: true,
    };
    const evaluation = evaluateRule(RULE, facts());
    const record = sealed({ applicability: unresolved, evaluation: { ...evaluation, outcome: "potential_noncompliance" } });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "applicability_contradiction")).toBe(true);
  });

  it("refuses a check recorded as performed when a required fact is absent", () => {
    const record = mutate(sealed(), (content) => {
      const factsRaw = content.facts as { key: string; value: unknown }[];
      const fact = factsRaw.find((entry) => entry.key === "doc.front_setback_ft");
      if (fact) fact.value = null;
    });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "missing_required_fact")).toBe(true);
  });

  it("refuses an AI-recorded legal disposition", () => {
    const record = mutate(sealed(), (content) => {
      content.humanDisposition = "approved";
    });
    const verification = verifySealedAssessment(record);

    expect(verification.failures.some((failure) => failure.code === "disposition_invalid")).toBe(true);
  });

  it("refuses a document-based conclusion without a located evidence region", () => {
    const detached: FactMap = {
      ...facts(),
      "doc.front_setback_ft": {
        key: "doc.front_setback_ft",
        label: "Front setback",
        value: 3,
        unit: "ft",
        source: "document",
        documentId: "doc_plan",
        documentVersionId: null,
        pageNo: null,
      },
    };
    const record = sealed({ facts: detached });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "evidence_not_located")).toBe(true);
  });

  it("accepts a missing-document request that rests on system-derived presence", () => {
    const presenceRule: ComplianceRule = {
      ...RULE,
      key: "DOC-SITE-PLAN",
      name: "Site plan submitted",
      category: "documentation",
      logic: {
        requires: ["docs.has_site_plan"],
        all: [{ fact: "docs.has_site_plan", op: "eq", value: true }],
        outcomeWhenPass: "satisfied",
        outcomeWhenFail: "missing_information",
        passMessage: "A site plan is included.",
        failMessage: "No site plan was identified.",
      },
    };
    const presenceFacts: FactMap = {
      "docs.has_site_plan": { key: "docs.has_site_plan", label: "Site plan", value: false, source: "system" },
    };
    const evaluation = evaluateRule(presenceRule, presenceFacts);
    const record = buildAssessment(
      input({
        rule: presenceRule,
        facts: presenceFacts,
        evaluation,
        applicability: null,
      }),
    );
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(true);
    expect(record.content.evaluation.outcome).toBe("missing_information");
  });

  it("returns a failed record instead of throwing on malformed stored content", () => {
    const verification = verifyAssessment({} as unknown as AssessmentContent);

    expect(verification.valid).toBe(false);
    expect(verification.failures[0]?.code).toBe("record_malformed");
    expect(verification.factsChecked).toBe(0);
  });

  it("rejects a resealed record whose applicability was edited", () => {
    const record = mutate(sealed(), (content) => {
      const applicability = content.applicability as { reasoning: string; conditions: unknown[] };
      applicability.reasoning = "Edited after sealing.";
      applicability.conditions = [];
    });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "applicability_not_reproducible")).toBe(true);
  });

  it("rejects a resealed record whose dependencies were edited", () => {
    const record = mutate(sealed(), (content) => {
      const dependencies = content.dependencies as { resolved: boolean }[];
      if (dependencies[0]) dependencies[0].resolved = false;
    });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "dependencies_not_reproducible")).toBe(true);
  });

  it("rejects a record that claims a reviewer disposition", () => {
    const record = mutate(sealed(), (content) => {
      content.humanDisposition = "recorded_by_reviewer";
    });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "disposition_invalid")).toBe(true);
  });

  it("rejects an impossible effective date", () => {
    const record = mutate(sealed(), (content) => {
      const citation = content.citation as { effectiveFrom: string };
      citation.effectiveFrom = "2026-02-30";
    });
    const verification = verifySealedAssessment(record);

    expect(verification.valid).toBe(false);
    expect(verification.failures.some((failure) => failure.code === "citation_date_invalid")).toBe(true);
  });

  it("keeps a golden digest so serializer drift is visible", () => {
    // The digest changed deliberately when each fact record gained `bounds` and
    // `evidence` for interval reasoning. Any other change is serializer drift.
    expect(assessmentHash(sealed().content)).toBe(
      "71317c5b3142d8b4978948a05fb2d858d3af542bb508d41023df758c1278320e",
    );
  });

  it("never describes a verified record as compliance", () => {
    const text = summariseAssessment(sealed());
    expect(text).toMatch(/record verified/i);
    expect(text).not.toMatch(/compliant/i);
  });
});
