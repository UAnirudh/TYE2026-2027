import { compileProvision, extractProvision, segmentRegulation, type RuleDraftMapping } from "@civiclayer/regulatory-compiler";
import { evaluateRule, factsFromValues } from "@civiclayer/rules-engine";
import type { CaseResult } from "../types";
import { caseResult, finaliseSuite } from "./helpers";

/**
 * Regulatory compiler suite.
 *
 * Checks that extraction, compilation, and the generated boundary tests agree
 * with each other on fixed provisions. The provisions are illustrative text
 * written for the test, not quotations from a real code.
 */

const SETBACK_TEXT = "The minimum front setback shall be 20 feet in the R-1 district.";

function setbackMapping(overrides: Partial<RuleDraftMapping> = {}): RuleDraftMapping {
  return {
    ruleKey: "EVAL-CDC-16.20.020",
    name: "Front setback",
    category: "zoning",
    severity: "high",
    factKey: "doc.front_setback_ft",
    factLabel: "Front setback",
    factUnit: "ft",
    baseFacts: { "project.zoning": "R-1" },
    outOfScopeFacts: { "project.zoning": "R-2", "doc.front_setback_ft": 1 },
    appliesWhen: [{ fact: "project.zoning", op: "eq", value: "R-1" }],
    ...overrides,
  };
}

export function runRegulatorySuite() {
  const cases: CaseResult[] = [];

  const provision = extractProvision({
    codeRef: "CDC",
    sectionNo: "16.20.020",
    heading: "Front setback",
    text: SETBACK_TEXT,
  });

  const compiled = compileProvision({ provision, mapping: setbackMapping() });
  const draft = compiled.draft;

  cases.push(caseResult("regulatory", "extracts-a-threshold", "true", String(provision.requirements.some((entry) => entry.threshold !== null))));
  cases.push(caseResult("regulatory", "compiles-a-draft", "true", String(draft !== null)));
  cases.push(caseResult("regulatory", "draft-is-never-approved", "true", String(draft?.approvalRequired === true)));
  cases.push(caseResult("regulatory", "draft-status", "draft", draft?.status ?? "none"));
  cases.push(
    caseResult(
      "regulatory",
      "self-check-passes",
      "true",
      String(draft?.validation.ok ?? false),
      draft?.validation.issues.map((entry) => entry.message).join(" | ") || null,
    ),
  );

  const generated = draft?.generatedTests ?? [];
  cases.push(caseResult("regulatory", "generates-boundary-tests", "true", String(generated.length >= 3), `${generated.length} tests`));

  let mismatches = 0;
  if (draft) {
    for (const test of generated) {
      const evaluation = evaluateRule(draft.rule, factsFromValues(test.facts));
      if (evaluation.outcome !== test.expectedOutcome) mismatches += 1;
    }
  }
  cases.push(
    caseResult(
      "regulatory",
      "generated-tests-reproduce",
      "0",
      String(mismatches),
      "Every generated test must be reproduced by the rule engine.",
    ),
  );

  const scopeTest = generated.find((test) => test.expectedOutcome === "not_applicable");
  cases.push(caseResult("regulatory", "generates-a-scope-test", "true", String(Boolean(scopeTest))));

  const bareUnit = extractProvision({
    codeRef: "CDC",
    sectionNo: "16.20.030",
    heading: "Lot area",
    text: "The minimum lot area shall be 7000.",
  });
  const bareCompiled = compileProvision({
    provision: bareUnit,
    mapping: setbackMapping({ ruleKey: "EVAL-CDC-16.20.030", factKey: "doc.lot_area_sqft", factUnit: "sqft" }),
  });
  cases.push(
    caseResult(
      "regulatory",
      "refuses-a-threshold-without-a-unit",
      "true",
      String(bareCompiled.issues.some((entry) => entry.code === "missing_unit")),
      bareCompiled.issues.map((entry) => entry.code).join(", ") || null,
    ),
  );
  cases.push(
    caseResult(
      "regulatory",
      "unitless-draft-is-not-valid",
      "false",
      String(bareCompiled.draft?.validation.ok ?? false),
    ),
  );

  const mismatchedUnit = compileProvision({
    provision,
    mapping: setbackMapping({ factKey: "doc.lot_area_sqft", factUnit: "sqft" }),
  });
  cases.push(
    caseResult(
      "regulatory",
      "refuses-incompatible-units",
      "true",
      String(mismatchedUnit.issues.some((entry) => entry.code === "unit_mismatch")),
      mismatchedUnit.issues.map((entry) => entry.code).join(", ") || null,
    ),
  );

  const segmented = segmentRegulation({
    codeRef: "CDC",
    text: "16.20.020 Front setback\n\nThe minimum front setback shall be 20 feet.\n\n16.20.030 Lot area\n\nThe minimum lot area shall be 7000 square feet.",
  });
  cases.push(
    caseResult("regulatory", "segments-numbered-sections", "2", String(segmented.provisions.length)),
  );

  const discretionary = extractProvision({
    codeRef: "CDC",
    sectionNo: "16.20.040",
    heading: "Design review",
    text: "The planning director may require design review for projects of unusual scale.",
  });
  cases.push(
    caseResult(
      "regulatory",
      "flags-discretionary-language",
      "true",
      String(
        discretionary.requirements.some((entry) =>
          entry.ambiguities.some((ambiguity) => ambiguity.code === "discretionary_language"),
        ),
      ),
    ),
  );

  return finaliseSuite(
    "regulatory",
    "Extraction, draft compilation, and generated-test self-consistency on fixed provisions.",
    cases,
  );
}
