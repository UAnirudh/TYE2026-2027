"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, Loader2 } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  cn,
} from "@civiclayer/ui";
import { formatPercent } from "@civiclayer/contracts";

interface DatasetOption {
  id: string;
  name: string;
  cases: number;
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

interface RunResult {
  runId: string;
  persisted: boolean;
  datasetName: string;
  metrics: Metrics;
  results: { caseName: string; passed: boolean; missing: string[]; unexpected: string[] }[];
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2">
      <p className="text-2xs text-ink-subtle">{label}</p>
      <p className="metric mt-0.5 text-lg font-semibold leading-tight">{value}</p>
      {hint ? <p className="mt-0.5 text-2xs leading-snug text-ink-subtle">{hint}</p> : null}
    </div>
  );
}

export function EvaluationRunner({ datasets, canRun }: { datasets: DatasetOption[]; canRun: boolean }) {
  const router = useRouter();
  const [datasetId, setDatasetId] = React.useState(datasets[0]?.id ?? "");
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<RunResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function run() {
    if (!datasetId) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/v1/evaluations/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ datasetId }),
      });
      const data = (await response.json()) as RunResult & { error?: { message?: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The evaluation could not be run.");
        return;
      }
      setResult(data);
      router.refresh();
    } catch {
      setError("The evaluation service did not respond. No run was recorded.");
    } finally {
      setRunning(false);
    }
  }

  const selected = datasets.find((dataset) => dataset.id === datasetId);

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Run an evaluation</CardTitle>
          <p className="mt-0.5 text-xs text-ink-muted">
            Executes the labelled synthetic cases against the deterministic rule engine and records the run.
          </p>
        </div>
        <FlaskConical className="h-4 w-4 text-ink-subtle" aria-hidden />
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[240px] flex-1">
            <label htmlFor="evaluation-dataset" className="mb-1 block text-xs font-medium text-ink">
              Dataset
            </label>
            <select
              id="evaluation-dataset"
              value={datasetId}
              onChange={(event) => setDatasetId(event.target.value)}
              className="h-9 w-full rounded-input border border-line bg-surface px-3 text-sm text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              disabled={running || datasets.length === 0}
            >
              {datasets.map((dataset) => (
                <option key={dataset.id} value={dataset.id}>
                  {dataset.name} ({dataset.cases} cases)
                </option>
              ))}
            </select>
          </div>
          <Button variant="primary" size="md" onClick={() => void run()} loading={running} disabled={!canRun || !datasetId}>
            {running ? "Running…" : "Run evaluation"}
          </Button>
        </div>

        {!canRun ? (
          <p className="rounded-md border border-line bg-surface-2 px-3 py-2 text-2xs text-ink-muted">
            Your role can read evaluation results but not start a run. Only municipality administrators hold the
            evaluation.manage permission in this demonstration.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-md border border-danger/20 bg-danger-soft px-3 py-2 text-xs text-danger">
            {error}
          </p>
        ) : null}

        {running ? (
          <p role="status" className="flex items-center gap-2 text-xs text-ink-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Evaluating {selected?.cases ?? 0} labelled cases…
          </p>
        ) : null}

        {result ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-2xs">
              <Badge tone="success" dot>
                Run completed
              </Badge>
              <Badge tone="neutral">{result.persisted ? "recorded in evaluation_runs" : "not saved"}</Badge>
              <span className="text-ink-subtle">
                {result.datasetName} · {result.metrics.cases} cases · run {result.runId}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <Metric
                label="Precision"
                value={formatPercent(result.metrics.precision, 1)}
                hint={`${result.metrics.truePositives} true / ${result.metrics.truePositives + result.metrics.falsePositives} predicted`}
              />
              <Metric
                label="Recall"
                value={formatPercent(result.metrics.recall, 1)}
                hint={`${result.metrics.falseNegatives} missed requirement(s)`}
              />
              <Metric
                label="False positive rate"
                value={formatPercent(result.metrics.falsePositiveRate, 1)}
                hint={`${result.metrics.falsePositives} unexpected finding(s)`}
              />
              <Metric
                label="Citation validity"
                value={formatPercent(result.metrics.citationValidity, 1)}
                hint="Findings whose rule links an adopted regulation section"
              />
              <Metric
                label="Abstention rate"
                value={formatPercent(result.metrics.abstentionRate, 1)}
                hint="Cases where a rule correctly declined to decide"
              />
              <Metric
                label="Mean latency"
                value={`${result.metrics.meanLatencyMs} ms`}
                hint="Deterministic rules only; no model call"
              />
            </div>

            <div className="overflow-hidden rounded-md border border-line">
              <TableWrap>
                <Table>
                  <THead>
                    <TR>
                      <TH>Case</TH>
                      <TH>Result</TH>
                      <TH>Missed requirements</TH>
                      <TH>Unexpected findings</TH>
                    </TR>
                  </THead>
                  <TBody>
                    {result.results.map((row) => (
                      <TR key={row.caseName}>
                        <TD className="text-xs">{row.caseName}</TD>
                        <TD>
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-2xs font-medium",
                              row.passed ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
                            )}
                          >
                            {row.passed ? "exact match" : "mismatch"}
                          </span>
                        </TD>
                        <TD className="font-mono text-[11px] text-ink-muted">
                          {row.missing.length ? row.missing.join(", ") : "—"}
                        </TD>
                        <TD className="font-mono text-[11px] text-ink-muted">
                          {row.unexpected.length ? row.unexpected.join(", ") : "—"}
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </TableWrap>
            </div>

            <p className="text-2xs leading-relaxed text-ink-subtle">
              This measures the deterministic rule engine against synthetic, labelled fixtures. It is not a claim of
              production accuracy, model quality, or representativeness, and the scores should not be shared as marketing
              results. The held-out split is not used to design prompts.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
