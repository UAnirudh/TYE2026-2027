import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@civiclayer/ui";
import type { PlanCheckStatus, ReviewPlan } from "@civiclayer/document-intelligence";

/**
 * What the stored rules could check before any of them run (CL6-005).
 *
 * Readiness is not a result. The panel uses text, not colour alone, and keeps
 * unsupported areas visible so a short list cannot look like a full review.
 */

const STATUS_LABEL: Record<PlanCheckStatus, string> = {
  ready: "Ready",
  blocked_missing_fact: "Blocked: missing fact",
  blocked_missing_citation: "Blocked: citation",
  blocked_document_unreadable: "Blocked: no readable document",
};

const PLAN_TONE = { ready: "success", partial: "warning", blocked: "danger" } as const;

const PLAN_LABEL = { ready: "Ready", partial: "Partial", blocked: "Blocked" } as const;

function readableCategory(category: string): string {
  return category.replace(/_/g, " ");
}

export function ReviewPlanPanel({ plan }: { plan: ReviewPlan }) {
  const departments = new Map(plan.departments.map((department) => [department.code, department.name]));

  return (
    <Card id="review-plan">
      <CardHeader className="flex-wrap gap-2">
        <div className="min-w-0">
          <CardTitle>Review plan</CardTitle>
          <CardDescription>
            What this submission can be checked for before any rule runs. A plan is not a result and no check has passed.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={PLAN_TONE[plan.status]} dot>
            {PLAN_LABEL[plan.status]} plan
          </Badge>
          <Badge tone="neutral">{plan.readyChecks} ready</Badge>
          <Badge tone="warning">{plan.blockedChecks} blocked</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-ink">{plan.summary}</p>

        {plan.missingDocuments.length > 0 ? (
          <section aria-labelledby="plan-documents-heading" className="rounded-control border border-line bg-surface-2 p-4">
            <h3 id="plan-documents-heading" className="text-sm font-semibold text-ink">
              Required documents missing or unreadable
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-ink-muted">
              {plan.missingDocuments.map((category) => (
                <li key={category}>{readableCategory(category)}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {plan.checks.length === 0 ? (
          <p className="rounded-control border border-line bg-surface-2 px-4 py-3 text-sm text-ink-muted">
            No enabled rules are configured for this municipality, so no review can run.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-sm">
              <caption className="sr-only">Planned checks with their readiness and blocker</caption>
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-muted">
                  <th scope="col" className="py-2 pr-4 font-medium">Check</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Department</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Readiness</th>
                  <th scope="col" className="py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody>
                {plan.checks.map((check) => (
                  <tr key={check.ruleKey} className="border-b border-line/70 align-top last:border-0">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-ink">{check.name}</div>
                      <div className="mt-0.5 text-xs text-ink-subtle">
                        {check.ruleKey} · {check.severity}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-ink-muted">{departments.get(check.departmentCode) ?? check.departmentCode}</td>
                    <td className="py-3 pr-4">
                      <span className="text-sm text-ink">{STATUS_LABEL[check.status]}</span>
                    </td>
                    <td className="py-3 text-ink-muted">
                      <span className="text-xs">{check.reason}</span>
                      {check.missingFacts.length > 0 ? (
                        <span className="mt-0.5 block text-xs text-ink-subtle">
                          Missing facts: {check.missingFacts.join(", ")}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <section aria-labelledby="plan-unsupported-heading">
          <h3 id="plan-unsupported-heading" className="text-sm font-semibold text-ink">
            Not assessed by this product
          </h3>
          <ul className="mt-2 space-y-2 text-xs text-ink-muted">
            {plan.unsupported.map((entry) => (
              <li key={entry.area}>
                <span className="font-medium text-ink">{entry.area}:</span> {entry.reason}
              </li>
            ))}
          </ul>
        </section>

        <ul className="space-y-1 text-xs text-ink-subtle">
          {plan.limitations.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
