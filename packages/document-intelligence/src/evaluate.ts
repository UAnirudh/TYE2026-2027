import { all, json, nowIso, parseJson, run, uid } from "@civiclayer/database";
import { evaluateRules, type ComplianceRule, type FactMap } from "@civiclayer/rules-engine";

/**
 * Evaluation harness.
 *
 * The dataset is synthetic and labelled. It measures the deterministic rule
 * engine against expected requirement keys (precision/recall), not model
 * "intelligence". Scores are only meaningful for the rules and fixtures that
 * ship in this repository, and the UI says so.
 */

export interface EvaluationCase {
  id: string;
  name: string;
  category: string;
  payload: { facts: Record<string, string | number | boolean | null>; rules: string[] };
  expected: { failedRequirements: string[]; abstain?: string[] };
  split: string;
}

export function runRulesEvaluation(input: {
  municipalityId: string;
  datasetId: string;
  actorId?: string | null;
}): {
  runId: string;
  metrics: {
    cases: number;
    truePositives: number;
    falsePositives: number;
    falseNegatives: number;
    precision: number | null;
    recall: number | null;
    falsePositiveRate: number | null;
    citationValidity: number | null;
    abstentionRate: number | null;
    meanLatencyMs: number;
  };
  results: { caseName: string; passed: boolean; missing: string[]; unexpected: string[] }[];
} {
  const started = Date.now();
  const cases = all<{
    id: string;
    name: string;
    category: string;
    payload_json: string;
    expected_json: string;
    split: string;
  }>("SELECT id, name, category, payload_json, expected_json, split FROM evaluation_cases WHERE dataset_id = ? ORDER BY name", [
    input.datasetId,
  ]);

  const ruleRows = all<{
    key: string;
    name: string;
    description: string | null;
    category: string;
    severity: string;
    logic_json: string;
    version: number;
    regulation_section_id: string | null;
  }>("SELECT key, name, description, category, severity, logic_json, version, regulation_section_id FROM compliance_rules WHERE municipality_id = ? AND enabled = 1", [
    input.municipalityId,
  ]);

  const rules = new Map<string, ComplianceRule>();
  for (const row of ruleRows) {
    const logic = parseJson<ComplianceRule["logic"] | null>(row.logic_json, null);
    if (!logic) continue;
    rules.set(row.key, {
      key: row.key,
      name: row.name,
      description: row.description ?? "",
      category: row.category as ComplianceRule["category"],
      severity: row.severity as ComplianceRule["severity"],
      requirementKey: row.key,
      logic,
      version: row.version,
    });
  }

  const runId = uid("eval");
  run(
    `INSERT INTO evaluation_runs (id, municipality_id, dataset_id, status, agent_key, model, started_at, created_by)
     VALUES (?, ?, ?, 'running', 'compliance_review', 'cedarbrook-rules-v1', ?, ?)`,
    [runId, input.municipalityId, input.datasetId, nowIso(), input.actorId ?? null],
  );

  let truePositives = 0;
  let falsePositives = 0;
  let falseNegatives = 0;
  let abstained = 0;
  let citedPredictions = 0;
  const results: { caseName: string; passed: boolean; missing: string[]; unexpected: string[] }[] = [];

  for (const testCase of cases) {
    const caseStart = Date.now();
    const payload = parseJson<{ facts: Record<string, string | number | boolean | null>; rules: string[] }>(
      testCase.payload_json,
      { facts: {}, rules: [] },
    );
    const expected = parseJson<{ failedRequirements: string[]; abstain?: string[] }>(testCase.expected_json, {
      failedRequirements: [],
    });

    const factMap: FactMap = {};
    for (const [key, value] of Object.entries(payload.facts)) {
      factMap[key] = { key, label: key, value, source: "application" };
    }

    const selected = payload.rules.map((key) => rules.get(key)).filter((rule): rule is ComplianceRule => Boolean(rule));
    const evaluations = evaluateRules(selected, factMap);
    const predicted = evaluations
      .filter((evaluation) => evaluation.checked && evaluation.outcome === "potential_noncompliance")
      .map((evaluation) => evaluation.ruleKey)
      .sort();
    const actual = [...expected.failedRequirements].sort();
    const missing = actual.filter((key) => !predicted.includes(key));
    const unexpected = predicted.filter((key) => !actual.includes(key));

    falseNegatives += missing.length;
    falsePositives += unexpected.length;
    truePositives += predicted.filter((key) => actual.includes(key)).length;
    if (expected.abstain && expected.abstain.length > 0) {
      const abstainedCorrectly = evaluations.some(
        (evaluation) => !evaluation.checked && expected.abstain?.includes(evaluation.ruleKey),
      );
      if (abstainedCorrectly) abstained += 1;
    }
    for (const evaluation of evaluations) {
      if (!evaluation.checked) continue;
      if (evaluation.outcome !== "potential_noncompliance") continue;
      const linked = ruleRows.find((row) => row.key === evaluation.ruleKey)?.regulation_section_id;
      if (linked) citedPredictions += 1;
    }

    const passed = missing.length === 0 && unexpected.length === 0;
    results.push({ caseName: testCase.name, passed, missing, unexpected });
    run(
      `INSERT INTO evaluation_results (id, run_id, case_id, passed, outcome_json, latency_ms, cost_cents)
       VALUES (?, ?, ?, ?, ?, ?, 0)`,
      [
        uid("evr"),
        runId,
        testCase.id,
        passed ? 1 : 0,
        json({ predicted, actual, missing, unexpected }),
        Date.now() - caseStart,
      ],
    );
  }

  const precision = truePositives + falsePositives > 0 ? truePositives / (truePositives + falsePositives) : null;
  const recall = truePositives + falseNegatives > 0 ? truePositives / (truePositives + falseNegatives) : null;
  const totalPredictions = truePositives + falsePositives;
  const metrics = {
    cases: cases.length,
    truePositives,
    falsePositives,
    falseNegatives,
    precision: precision === null ? null : Number(precision.toFixed(3)),
    recall: recall === null ? null : Number(recall.toFixed(3)),
    falsePositiveRate: totalPredictions > 0 ? Number((falsePositives / totalPredictions).toFixed(3)) : null,
    citationValidity:
      truePositives + falsePositives > 0
        ? Number(Math.min(1, citedPredictions / (truePositives + falsePositives)).toFixed(3))
        : null,
    abstentionRate: cases.length > 0 ? Number((abstained / cases.length).toFixed(3)) : null,
    meanLatencyMs: cases.length > 0 ? Math.round((Date.now() - started) / cases.length) : 0,
  };

  run(
    `UPDATE evaluation_runs SET status = 'completed', finished_at = ?, metrics_json = ?,
       notes = ? WHERE id = ?`,
    [
      nowIso(),
      json(metrics),
      "Synthetic labelled fixtures. Measures deterministic rules only; not a claim of production accuracy.",
      runId,
    ],
  );

  return { runId, metrics, results };
}
