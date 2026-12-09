import { AlertTriangle, CheckCircle2, ClipboardCheck, FileWarning, Info, ShieldQuestion } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@civiclayer/ui";
import { formatDateTime } from "@civiclayer/contracts";
import type { CompletenessItem, CompletenessOutcome, CompletenessReport } from "@civiclayer/rules-engine";
import type { CompletenessCheckSummary, LatestCompletenessCheck } from "@/lib/completeness";
import { CompletenessRunner } from "./completeness-runner";

const OUTCOME_LABELS: Record<CompletenessOutcome, string> = {
  complete: "Configured requirements present",
  incomplete: "Incomplete",
  needs_human_review: "Needs human review",
  configuration_invalid: "Configuration invalid",
};

const OUTCOME_TONES: Record<CompletenessOutcome, "success" | "warning" | "danger"> = {
  complete: "success",
  incomplete: "warning",
  needs_human_review: "warning",
  configuration_invalid: "danger",
};

const STATUS_LABELS: Record<CompletenessItem["status"], string> = {
  missing: "Missing",
  not_processed: "Not processed",
  superseded_only: "Superseded only",
  invalid_value: "Not an accepted value",
  undetermined: "Cannot determine",
  disagrees: "Values disagree",
};

/** Render a citation link only for http(s). A citation URL becomes editable later. */
function safeHttpUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function completenessOutcomeLabel(outcome: CompletenessOutcome): string {
  return OUTCOME_LABELS[outcome];
}

function ItemGroup({ title, items, tone }: { title: string; items: CompletenessItem[]; tone: "warning" | "danger" }) {
  if (items.length === 0) return null;
  const toneClass =
    tone === "danger" ? "border-danger/20 bg-danger-soft/30" : "border-warning/20 bg-warning-soft/30";
  const iconClass = tone === "danger" ? "text-danger" : "text-warning";
  return (
    <section aria-labelledby={`completeness-${title.replace(/\s+/g, "-").toLowerCase()}`}>
      <h3
        id={`completeness-${title.replace(/\s+/g, "-").toLowerCase()}`}
        className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-subtle"
      >
        {tone === "danger" ? (
          <FileWarning className={`h-3.5 w-3.5 ${iconClass}`} aria-hidden />
        ) : (
          <AlertTriangle className={`h-3.5 w-3.5 ${iconClass}`} aria-hidden />
        )}
        {title} ({items.length})
      </h3>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={`${item.requirementKey}-${item.status}`} className={`rounded-md border px-3 py-2 text-xs ${toneClass}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-ink">{item.label}</span>
              <Badge tone={item.status === "missing" || item.status === "disagrees" ? "danger" : "warning"} size="sm">
                {STATUS_LABELS[item.status]}
              </Badge>
            </div>
            <p className="mt-1 text-ink-muted">{item.detail}</p>
            <p className="mt-1 text-2xs text-ink-subtle">
              Source: {item.source.label} · {item.source.version}
              {item.source.citation ? ` · § ${item.source.citation.sectionNo}` : " · permit-type configuration"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Metric({ label, value, attention }: { label: string; value: string | number; attention?: boolean }) {
  return (
    <div className="rounded-md border border-line px-3 py-2">
      <dt className="text-2xs uppercase tracking-wide text-ink-subtle">{label}</dt>
      <dd className={`mt-0.5 text-lg font-semibold tabular-nums ${attention ? "text-warning" : "text-ink"}`}>{value}</dd>
    </div>
  );
}

/**
 * Server-rendered completeness report.
 *
 * The report is a recommendation for a person. It cannot approve, deny, or
 * submit anything, and it says so on the panel.
 */
export function CompletenessPanel({
  permitId,
  latest,
  history,
  canRun,
  disabledReason,
}: {
  permitId: string;
  latest: LatestCompletenessCheck | null;
  history: CompletenessCheckSummary[];
  canRun: boolean;
  disabledReason?: string;
}) {
  const report: CompletenessReport | null = latest?.report ?? null;
  const stale = latest?.stale ?? false;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
            Application completeness
          </CardTitle>
          <p className="mt-0.5 text-xs text-ink-muted">
            Compares stored answers and documents with the permit-type configuration recorded by the municipality. Not a
            compliance review.
          </p>
        </div>
        {report ? (
          stale ? <Badge tone="warning">Out of date</Badge> : <Badge tone={OUTCOME_TONES[report.outcome]}>{OUTCOME_LABELS[report.outcome]}</Badge>
        ) : (
          <Badge tone="neutral">Not run</Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {!report ? (
          <div className="rounded-md border border-dashed border-line px-4 py-6 text-center">
            <ShieldQuestion className="mx-auto h-6 w-6 text-ink-subtle" aria-hidden />
            <p className="mt-2 text-sm font-medium text-ink">No completeness check has run for this application.</p>
            <p className="mx-auto mt-1 max-w-lg text-xs text-ink-muted">
              The check lists configured fields and documents that are missing, unprocessed, or in conflict. It never
              decides whether the application should be approved.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-subtle">
              <span>Checked {formatDateTime(latest?.checkedAt ?? report.asOf)}</span>
              <span aria-hidden>·</span>
              <span>As of {report.asOf.slice(0, 10)}</span>
              <span aria-hidden>·</span>
              <code className="rounded bg-surface-2 px-1 py-0.5" title={report.configurationVersion}>
                configuration {report.configurationVersion.slice(0, 26)}…
              </code>
            </div>

            {history.length > 0 ? (
              <section aria-labelledby="completeness-history">
                <h3 id="completeness-history" className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Check history
                </h3>
                <ul className="divide-y divide-line rounded-md border border-line">
                  {history.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                      <span className="text-ink-muted">{formatDateTime(entry.checkedAt)}</span>
                      <span className="flex flex-wrap items-center gap-2">
                        <Badge tone={OUTCOME_TONES[entry.outcome]} size="sm">
                          {OUTCOME_LABELS[entry.outcome]}
                        </Badge>
                        <span className="text-ink-subtle tabular-nums">
                          {entry.requirementsEvaluated} checked · {entry.missingFields} fields · {entry.missingDocuments} documents ·{" "}
                          {entry.inconsistencies} differences
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {stale ? (
              <p role="status" className="rounded-md border border-warning/30 bg-warning-soft/40 px-3 py-2 text-xs text-ink">
                <span className="font-medium">This report is out of date.</span>{" "}
                {latest?.staleReason ?? "The inputs changed after this check."} The figures below describe the previous inputs.
              </p>
            ) : null}

            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Metric label="Requirements met" value={`${report.requirementsSatisfied}/${report.requirementsApplicable}`} />
              <Metric label="Missing fields" value={report.missingFields.length} attention={report.missingFields.length > 0} />
              <Metric label="Missing documents" value={report.missingDocuments.length} attention={report.missingDocuments.length > 0} />
              <Metric
                label="Differences"
                value={report.potentialInconsistencies.length}
                attention={report.potentialInconsistencies.length > 0}
              />
            </dl>

            {report.outcome === "complete" ? (
              <p className="flex items-start gap-2 rounded-md border border-success/20 bg-success-soft/40 px-3 py-2 text-xs text-ink">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
                Every configured field and document is present and no configured value comparison disagreed. A person
                must still review the content and the regulatory requirements.
              </p>
            ) : null}

            {report.configurationIssues.length > 0 ? (
              <section aria-labelledby="completeness-configuration-issues">
                <h3
                  id="completeness-configuration-issues"
                  className="mb-2 text-xs font-medium uppercase tracking-wide text-danger"
                >
                  Configuration problems ({report.configurationIssues.length})
                </h3>
                <ul className="space-y-1.5">
                  {report.configurationIssues.map((issue) => (
                    <li key={`${issue.code}-${issue.requirementKey}`} className="rounded-md border border-danger/20 bg-danger-soft/30 px-3 py-2 text-xs">
                      <p className="font-medium text-ink">{issue.requirementKey}</p>
                      <p className="mt-0.5 text-ink-muted">{issue.message}</p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <ItemGroup title="Missing fields" items={report.missingFields} tone="danger" />
            <ItemGroup title="Missing documents" items={report.missingDocuments} tone="danger" />
            <ItemGroup title="Values not accepted" items={report.invalidValues} tone="warning" />
            <ItemGroup title="Cannot determine" items={report.undeterminedRequirements} tone="warning" />
            <ItemGroup title="Potential inconsistencies" items={report.potentialInconsistencies} tone="danger" />

            {report.consistencyNotEvaluated.length > 0 ? (
              <section aria-labelledby="completeness-not-compared">
                <h3 id="completeness-not-compared" className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Comparisons not performed ({report.consistencyNotEvaluated.length})
                </h3>
                <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
                  {report.consistencyNotEvaluated.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </section>
            ) : null}

            {report.notInForce.length > 0 ? (
              <section aria-labelledby="completeness-not-in-force">
                <h3 id="completeness-not-in-force" className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Not in force on the submission date ({report.notInForce.length})
                </h3>
                <ul className="space-y-1 text-xs text-ink-muted">
                  {report.notInForce.map((entry) => (
                    <li key={entry.requirementKey}>
                      <span className="text-ink">{entry.label}</span> — {entry.reason}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section aria-labelledby="completeness-human-verification">
              <h3
                id="completeness-human-verification"
                className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-subtle"
              >
                <Info className="h-3.5 w-3.5" aria-hidden /> Required human verification ({report.requiredHumanVerification.length})
              </h3>
              <ul className="list-disc space-y-1 pl-4 text-xs text-ink-muted">
                {report.requiredHumanVerification.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="completeness-sources">
              <h3 id="completeness-sources" className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
                Source references
              </h3>
              <ul className="space-y-1.5 text-xs">
                {report.sourceReferences.map((source) => {
                  const href = source.citation ? safeHttpUrl(source.citation.sourceUrl) : null;
                  return (
                    <li key={`${source.kind}-${source.label}-${source.version}`} className="rounded-md border border-line px-3 py-2">
                      <p className="font-medium text-ink">{source.label}</p>
                      <p className="text-2xs text-ink-subtle">
                        {source.kind === "regulatory_requirement" ? "Approved regulation" : "Permit-type configuration"} · version{" "}
                        {source.version}
                      </p>
                      {source.citation ? (
                        <p className="mt-1 text-2xs text-ink-muted">
                          § {source.citation.sectionNo} — “{source.citation.text}”
                          {href ? (
                            <>
                              {" "}
                              <a className="text-brand hover:underline" href={href} target="_blank" rel="noreferrer noopener">
                                Open source
                              </a>
                            </>
                          ) : null}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>

            {report.unsupportedChecks.length > 0 ? (
              <section aria-labelledby="completeness-unsupported">
                <h3 id="completeness-unsupported" className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-subtle">
                  Explicitly not checked
                </h3>
                <ul className="space-y-1 text-xs text-ink-muted">
                  {report.unsupportedChecks.map((check) => (
                    <li key={check.label}>
                      <span className="text-ink">{check.label}</span> — {check.reason}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <p className="rounded-md border border-line bg-surface-2/50 px-3 py-2 text-2xs text-ink-muted">{report.disclaimer}</p>
          </>
        )}

        <div className="border-t border-line pt-3">
          <CompletenessRunner
            permitId={permitId}
            hasResult={Boolean(report)}
            enabled={canRun}
            disabledReason={disabledReason}
          />
        </div>
      </CardContent>
    </Card>
  );
}
