import type { Metadata } from "next";
import { all, parseJson } from "@civiclayer/database";
import { can } from "@civiclayer/auth";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
} from "@civiclayer/ui";
import { formatDateTime, formatNumber, formatPercent } from "@civiclayer/contracts";
import { requirePermission } from "@/lib/auth";
import { EvaluationRunner } from "@/components/workflow/evaluation-runner";

export const metadata: Metadata = { title: "Evaluation center" };
export const dynamic = "force-dynamic";

interface DatasetRow {
  id: string;
  name: string;
  description: string | null;
  is_held_out: number;
  created_at: string;
  cases: number;
  held_out_cases: number;
}

interface CaseRow {
  id: string;
  dataset_id: string;
  name: string;
  category: string;
  split: string;
  expected_json: string;
}

interface RunRow {
  id: string;
  dataset_id: string;
  dataset_name: string | null;
  status: string;
  agent_key: string;
  model: string | null;
  started_at: string;
  finished_at: string | null;
  metrics_json: string | null;
  notes: string | null;
  actor: string | null;
}

interface Metrics {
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
}

export default async function EvaluationsPage() {
  const session = await requirePermission("evaluation.read");
  const municipalityId = session.municipalityId ?? "";

  const datasets = all<DatasetRow>(
    `SELECT d.id, d.name, d.description, d.is_held_out, d.created_at,
            (SELECT COUNT(*) FROM evaluation_cases c WHERE c.dataset_id = d.id) AS cases,
            (SELECT COUNT(*) FROM evaluation_cases c WHERE c.dataset_id = d.id AND c.split = 'holdout') AS held_out_cases
     FROM evaluation_datasets d WHERE d.municipality_id = ? ORDER BY d.created_at DESC`,
    [municipalityId],
  );

  const cases = all<CaseRow>(
    `SELECT c.id, c.dataset_id, c.name, c.category, c.split, c.expected_json
     FROM evaluation_cases c JOIN evaluation_datasets d ON d.id = c.dataset_id
     WHERE d.municipality_id = ? ORDER BY c.category, c.name`,
    [municipalityId],
  );

  const runs = all<RunRow>(
    `SELECT r.id, r.dataset_id, d.name AS dataset_name, r.status, r.agent_key, r.model, r.started_at, r.finished_at,
            r.metrics_json, r.notes, u.name AS actor
     FROM evaluation_runs r
     LEFT JOIN evaluation_datasets d ON d.id = r.dataset_id
     LEFT JOIN users u ON u.id = r.created_by
     WHERE r.municipality_id = ? ORDER BY r.started_at DESC LIMIT 8`,
    [municipalityId],
  );

  const categories = [...new Set(cases.map((row) => row.category))];
  const latestCompleted = runs.find((row) => row.status === "completed" && row.metrics_json);
  const latestMetrics = latestCompleted
    ? parseJson<Metrics | null>(latestCompleted.metrics_json, null)
    : null;
  const canRun = can(session.role, "evaluation.manage");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Evaluation center"
        description="Measure AI-assisted review against labelled examples. Scores here are baselines from synthetic fixtures — not production accuracy or marketing evidence."
        actions={
          <Badge tone={latestCompleted ? "success" : "neutral"} dot>
            {runs.length} recorded run{runs.length === 1 ? "" : "s"}
          </Badge>
        }
      />

      <div className="rounded-card border border-warning/20 bg-warning-soft/60 px-4 py-3 text-xs leading-relaxed text-warning">
        <p className="font-medium">How to read these numbers</p>
        <p className="mt-1">
          The dataset is fictional and deliberately small. Results measure the deterministic rule engine against expected
          requirement keys (precision and recall of rule outcomes). They do not measure an LLM, do not establish
          representativeness, and must not be shown to a municipality as evidence of production reliability. A held-out
          split is retained but is not used to tune prompts.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Datasets</p>
            <p className="metric text-lg font-semibold">{formatNumber(datasets.length)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Labelled cases</p>
            <p className="metric text-lg font-semibold">{formatNumber(cases.length)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Latest precision</p>
            <p className="metric text-lg font-semibold">{latestMetrics ? formatPercent(latestMetrics.precision, 1) : "—"}</p>
            <p className="text-2xs text-ink-subtle">{latestCompleted ? formatDateTime(latestCompleted.started_at) : "No completed run"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="py-3.5">
            <p className="text-2xs text-ink-subtle">Latest recall</p>
            <p className="metric text-lg font-semibold">{latestMetrics ? formatPercent(latestMetrics.recall, 1) : "—"}</p>
            <p className="text-2xs text-ink-subtle">Deterministic rules only</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Datasets</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">Synthetic cases covering compliance, ambiguity, and missing evidence.</p>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {datasets.length === 0 ? (
              <p className="text-xs text-ink-subtle">No evaluation datasets are configured.</p>
            ) : (
              datasets.map((dataset) => (
                <div key={dataset.id} className="rounded-md border border-line px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-ink">{dataset.name}</p>
                    <div className="flex items-center gap-1.5">
                      {dataset.is_held_out ? (
                        <Badge tone="info" size="sm">
                          held-out retained
                        </Badge>
                      ) : null}
                      <Badge tone="neutral" size="sm">
                        {dataset.cases} cases
                      </Badge>
                    </div>
                  </div>
                  {dataset.description ? (
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">{dataset.description}</p>
                  ) : null}
                  <p className="mt-1 text-2xs text-ink-subtle">
                    {dataset.held_out_cases} held-out case(s) · created {formatDateTime(dataset.created_at)}
                  </p>
                </div>
              ))
            )}
            {categories.length > 0 ? (
              <div>
                <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">Coverage by category</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {categories.map((category) => (
                    <Badge key={category} tone="outline" size="sm">
                      {category.replace(/_/g, " ")} ({cases.filter((row) => row.category === category).length})
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>What is measured</CardTitle>
              <p className="mt-0.5 text-xs text-ink-muted">From the harness in document-intelligence.</p>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs leading-relaxed text-ink-muted">
              <li><strong className="font-medium text-ink">Finding precision and recall</strong> against expected requirement keys.</li>
              <li><strong className="font-medium text-ink">False positives and negatives</strong> per case, so a regression is visible.</li>
              <li><strong className="font-medium text-ink">Citation validity</strong>: share of predicted failures whose rule links an adopted section.</li>
              <li><strong className="font-medium text-ink">Abstention</strong>: cases where the engine correctly declines to decide due to missing input.</li>
              <li><strong className="font-medium text-ink">Latency</strong> for deterministic evaluation; model cost is not incurred.</li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <EvaluationRunner
        datasets={datasets.map((dataset) => ({ id: dataset.id, name: dataset.name, cases: dataset.cases }))}
        canRun={canRun}
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recorded runs</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Persisted in evaluation_runs and evaluation_results. A run is never edited after completion.
            </p>
          </div>
        </CardHeader>
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Started</TH>
                <TH>Dataset</TH>
                <TH>Status</TH>
                <TH className="text-right">Precision</TH>
                <TH className="text-right">Recall</TH>
                <TH className="text-right">FP rate</TH>
                <TH className="text-right">Citation</TH>
                <TH>Run by</TH>
              </TR>
            </THead>
            <TBody>
              {runs.length === 0 ? (
                <TR>
                  <TD colSpan={8} className="py-8 text-center text-xs text-ink-subtle">
                    No evaluation has been run yet. {canRun ? "Use the panel above to start one." : "An administrator can start one."}
                  </TD>
                </TR>
              ) : (
                runs.map((row) => {
                  const metrics = parseJson<Metrics | null>(row.metrics_json, null);
                  return (
                    <TR key={row.id}>
                      <TD className="text-xs text-ink-muted">{formatDateTime(row.started_at)}</TD>
                      <TD className="text-xs">{row.dataset_name ?? "Unknown dataset"}</TD>
                      <TD>
                        <Badge
                          tone={row.status === "completed" ? "success" : row.status === "running" ? "info" : "danger"}
                          size="sm"
                        >
                          {row.status}
                        </Badge>
                      </TD>
                      <TD className="text-right text-xs tabular-nums">{formatPercent(metrics?.precision, 1)}</TD>
                      <TD className="text-right text-xs tabular-nums">{formatPercent(metrics?.recall, 1)}</TD>
                      <TD className="text-right text-xs tabular-nums">{formatPercent(metrics?.falsePositiveRate, 1)}</TD>
                      <TD className="text-right text-xs tabular-nums">{formatPercent(metrics?.citationValidity, 1)}</TD>
                      <TD className="text-xs text-ink-muted">{row.actor ?? "System"}</TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </TableWrap>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Cases</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Expected outcomes supplied with each synthetic case.</p>
          </div>
        </CardHeader>
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Case</TH>
                <TH>Category</TH>
                <TH>Split</TH>
                <TH>Expected failed requirements</TH>
              </TR>
            </THead>
            <TBody>
              {cases.length === 0 ? (
                <TR>
                  <TD colSpan={4} className="py-8 text-center text-xs text-ink-subtle">
                    No cases in the dataset.
                  </TD>
                </TR>
              ) : (
                cases.map((row) => {
                  const expected = parseJson<{ failedRequirements?: string[]; abstain?: string[] }>(row.expected_json, {});
                  return (
                    <TR key={row.id}>
                      <TD className="text-xs">{row.name}</TD>
                      <TD className="text-xs capitalize text-ink-muted">{row.category.replace(/_/g, " ")}</TD>
                      <TD>
                        <Badge tone={row.split === "holdout" ? "info" : "neutral"} size="sm">
                          {row.split === "holdout" ? "held-out" : row.split}
                        </Badge>
                      </TD>
                      <TD className="font-mono text-[11px] text-ink-muted">
                        {expected.failedRequirements?.length ? expected.failedRequirements.join(", ") : "none"}
                        {expected.abstain?.length ? ` · abstain: ${expected.abstain.join(", ")}` : ""}
                      </TD>
                    </TR>
                  );
                })
              )}
            </TBody>
          </Table>
        </TableWrap>
      </Card>
    </div>
  );
}
