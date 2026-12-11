import Link from "next/link";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@civiclayer/ui";
import type { AssessmentReport, BoundedFactView } from "@/lib/assessments";

function formatRange(fact: BoundedFactView): string {
  return `${fact.low}\u2013${fact.high}${fact.unit ? ` ${fact.unit}` : ""}`;
}

/**
 * The measurement values a record keeps when sheets disagree. Both readings are
 * shown as text, with their pointers, so a reviewer never sees only one sheet.
 */
export function RecordedRanges({ facts, abstained }: { facts: BoundedFactView[]; abstained: boolean }) {
  if (facts.length === 0) return null;
  return (
    <div className="mt-2 space-y-1 text-xs text-ink-muted">
      <p className="font-medium text-ink">Recorded range from more than one sheet</p>
      <ul className="space-y-2">
        {facts.map((fact) => (
          <li key={fact.key}>
            <span className="text-ink">{fact.label}:</span> {formatRange(fact)} from {fact.evidence.length} located
            reading{fact.evidence.length === 1 ? "" : "s"}.
            {fact.evidence.length > 0 ? (
              <details className="mt-0.5">
                <summary className="cursor-pointer">Show evidence pointers</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {fact.evidence.map((pointer) => (
                    <li key={pointer}>
                      <code>{pointer}</code>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        ))}
      </ul>
      {abstained ? (
        <p>This check abstains because the range crosses its threshold. A person must confirm the exact value.</p>
      ) : (
        <p>The range stays on one side of the threshold, so the recorded outcome still holds.</p>
      )}
    </div>
  );
}

/**
 * Read-only summary of the proof-carrying assessment records on one review.
 *
 * The panel separates "the record verifies" from "the requirement is met". A
 * person still decides every finding, and the panel says so.
 */
export function AssessmentIntegrityPanel({
  permitId,
  report,
}: {
  permitId: string;
  report: AssessmentReport;
}) {
  const { summary, assessments, clarification, limitations } = report;
  const pending = assessments.filter((assessment) => !assessment.superseded && assessment.disposition === "pending");

  return (
    <Card id="assessment-records">
      <CardHeader className="flex-wrap gap-2">
        <div className="min-w-0">
          <CardTitle>Assessment records</CardTitle>
          <CardDescription>
            Each record carries the rule, facts, citation snapshot, and evidence pointer behind one recommendation.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={summary.failed === 0 ? "success" : "danger"} dot>
            {summary.verified} of {summary.total} verified
          </Badge>
          {pending.length > 0 ? <Badge tone="warning">{pending.length} awaiting disposition</Badge> : null}
          {summary.withoutRecord > 0 ? (
            <Badge tone="neutral">{summary.withoutRecord} without a rule record</Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-xs text-ink-muted">
          A verified record means the stored rule, facts, citation, and evidence agree when the record is checked again.
          It is not a compliance result. Staff decide every finding.
        </p>

        {assessments.length === 0 ? (
          <p className="rounded-control border border-line bg-surface-2 px-4 py-3 text-sm text-ink-muted">
            No assessment record exists yet. Run a review to create rule-based records, then return here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <caption className="sr-only">
                Sealed assessment records for this application, with their independent verification result
              </caption>
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th scope="col" className="py-2 pr-4 font-medium">Requirement</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Outcome</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Record</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Disposition</th>
                  <th scope="col" className="py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((assessment) => (
                  <tr key={assessment.id} className="border-b border-line/70 align-top last:border-0">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/staff/permits/${permitId}/review?finding=${assessment.findingId}`}
                        className="font-medium text-ink hover:text-brand"
                      >
                        {assessment.ruleName}
                      </Link>
                      <div className="mt-0.5 text-xs text-ink-subtle">
                        v{assessment.ruleVersion}
                        {assessment.citation ? ` · ${assessment.citation}` : ""}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-ink-muted">
                      {assessment.outcome.replace(/_/g, " ")}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge tone={assessment.integrity === "verified" ? "success" : "danger"}>
                        {assessment.integrity === "verified" ? "Record verified" : "Record failed"}
                      </Badge>
                      {assessment.superseded ? (
                        <div className="mt-1 text-xs text-ink-subtle">Superseded run</div>
                      ) : null}
                    </td>
                    <td className="py-3 pr-4 text-ink-muted">{assessment.disposition.replace(/_/g, " ")}</td>
                    <td className="py-3">
                      {assessment.failures.length > 0 ? (
                        <ul className="list-disc space-y-1 pl-4 text-xs text-danger">
                          {assessment.failures.map((failure) => (
                            <li key={`${failure.code}:${failure.message}`}>{failure.message}</li>
                          ))}
                        </ul>
                      ) : (
                        <div className="space-y-1">
                          <span className="text-xs text-ink-subtle">
                            {assessment.factCount} fact{assessment.factCount === 1 ? "" : "s"} checked
                            {assessment.unresolvedDependencies > 0
                              ? ` · ${assessment.unresolvedDependencies} unresolved dependenc${assessment.unresolvedDependencies === 1 ? "y" : "ies"}`
                              : ""}
                          </span>
                          <RecordedRanges
                            facts={assessment.boundedFacts}
                            abstained={assessment.outcome === "unable_to_determine"}
                          />
                          {assessment.limitations.length > 0 ? (
                            <details className="text-xs text-ink-muted">
                              <summary className="cursor-pointer">
                                {assessment.limitations.length} record note
                                {assessment.limitations.length === 1 ? "" : "s"}
                              </summary>
                              <ul className="mt-1 list-disc space-y-1 pl-4">
                                {assessment.limitations.map((limitation) => (
                                  <li key={limitation}>{limitation}</li>
                                ))}
                              </ul>
                            </details>
                          ) : null}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {clarification.requestCount > 0 ? (
          <section aria-labelledby="clarification-heading" className="rounded-control border border-line bg-surface-2 p-4">
            <h3 id="clarification-heading" className="text-sm font-semibold text-ink">
              Smallest information request
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              {clarification.requestCount} grouped request{clarification.requestCount === 1 ? "" : "s"} with{" "}
              {clarification.factCount} fact{clarification.factCount === 1 ? "" : "s"} cover{" "}
              {clarification.groups.reduce((total, group) => total + group.requirements.length, 0)} open check
              {clarification.groups.reduce((total, group) => total + group.requirements.length, 0) === 1 ? "" : "s"}.
              A per-check plan would issue {clarification.naiveRequestCount}. Staff approve any official request.
            </p>
            <ul className="mt-3 space-y-2">
              {clarification.groups.map((group) => (
                <li key={group.facts.map((fact) => fact.key).join("|")} className="text-sm text-ink">
                  {group.message}
                  <div className="mt-0.5 text-xs text-ink-subtle">
                    {group.requirements.map((requirement) => requirement.label).join(" · ")}
                    {group.audience === "mixed" ? " · needs applicant and staff input" : ""}
                  </div>
                </li>
              ))}
            </ul>
            {!clarification.exact ? (
              <p className="mt-2 text-xs text-warning">
                The search budget was reached. This plan is a valid cover, but its minimality was not proven.
              </p>
            ) : null}
          </section>
        ) : null}

        {summary.failed > 0 ? (
          <p className="rounded-control border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
            One or more records failed verification. Do not rely on those recommendations until a reviewer resolves the
            listed failures.
          </p>
        ) : null}

        <ul className="space-y-1 text-xs text-ink-subtle">
          {limitations.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
