import type { Metadata } from "next";
import { ExternalLink, Layers } from "lucide-react";
import {
  ILLUSTRATIVE_PACKAGE,
  STATUS_LABELS,
  WASHINGTON_JURISDICTIONS,
  listJurisdictions,
  registryDisclosure,
  resolveRegulatoryRequirements,
} from "@civiclayer/rules-engine";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  TableWrap,
} from "@civiclayer/ui";
import { requireStaff } from "@/lib/auth";
import { DemoNotice, InfoNote, TableEmptyRow, humanize } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Jurisdictions" };
export const dynamic = "force-dynamic";

const CONTEXT = { permitTypeCode: "RES-ALT", date: "2026-11-14T10:00:00.000Z", zoning: "R-1" };

export default async function JurisdictionsPage() {
  await requireStaff();

  const records = listJurisdictions(WASHINGTON_JURISDICTIONS, { state: "WA" });
  const disclosure = registryDisclosure(records);
  // The resolver is pure, so the illustrative package can be resolved at render
  // time without a database read or a model call.
  const resolution = resolveRegulatoryRequirements(ILLUSTRATIVE_PACKAGE, CONTEXT);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Jurisdictions"
        description="Which municipalities have been researched, how far their regulatory configuration has progressed, and which layers produce a requirement."
        actions={
          <>
            <Badge tone="neutral">{disclosure.total} researched</Badge>
            <Badge tone="warning">{disclosure.researchOnly} research only</Badge>
            <Badge tone="neutral">{disclosure.operational} approved</Badge>
          </>
        }
      />

      <DemoNotice />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Washington registry</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">{disclosure.statement}</p>
          </div>
          <Badge tone="neutral">{records.length} entries</Badge>
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">
              Researched Washington jurisdictions with configuration stage, public sources, and recorded limitations
            </caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Municipality</th>
                <th scope="col" className="h-9 px-3 font-medium">Configuration</th>
                <th scope="col" className="h-9 px-3 font-medium">Public sources</th>
                <th scope="col" className="h-9 px-3 font-medium">Last verified</th>
                <th scope="col" className="h-9 px-3 font-medium">Recorded limitations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {records.length === 0 ? (
                <TableEmptyRow colSpan={5} message="No jurisdictions are registered." />
              ) : (
                records.map((record) => (
                  <tr key={record.id} className="align-top hover:bg-surface-2/50">
                    <td className="px-3 py-3">
                      <p className="font-medium text-ink">{record.name}</p>
                      <p className="text-2xs text-ink-subtle">
                        {record.state} · {record.id}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <Badge
                        tone={
                          record.configurationStatus === "public_sources_identified"
                            ? "info"
                            : record.configurationStatus === "research_started"
                              ? "neutral"
                              : "warning"
                        }
                        size="sm"
                      >
                        {STATUS_LABELS[record.configurationStatus]}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {record.publicSources.length === 0 ? (
                        <span className="text-ink-subtle">None reviewed</span>
                      ) : (
                        <ul className="space-y-1.5">
                          {record.publicSources.map((source) => (
                            <li key={source.url}>
                              <a
                                href={source.url}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="flex items-center gap-1 text-brand hover:underline"
                              >
                                {source.label} <ExternalLink className="h-3 w-3" aria-hidden />
                              </a>
                              <p className="mt-0.5 max-w-md text-2xs text-ink-muted">{source.observation}</p>
                              <p className="text-2xs text-ink-subtle">
                                {humanize(source.kind)} · retrieved {source.retrievedAt}
                              </p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-ink-muted">
                      {record.lastVerifiedAt ?? <span className="text-ink-subtle">Not reviewed</span>}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted">
                      <ul className="list-disc space-y-1 pl-4">
                        {record.knownLimitations.map((limitation) => (
                          <li key={limitation}>{limitation}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableWrap>
        <div className="border-t border-line px-4 py-3 text-2xs text-ink-subtle">
          Research coverage is not operational regulatory support. No entry has an approved code configuration, and no
          municipality has been contacted or has agreed to a pilot.
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Regulatory layers — illustrative package</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Fictional Cedarbrook data resolved for permit type {CONTEXT.permitTypeCode} in{" "}
              {CONTEXT.zoning} on {CONTEXT.date.slice(0, 10)}.
            </p>
          </div>
          <Layers className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="warning">{humanize(resolution.regulatoryStatus)}</Badge>
            <Badge tone="neutral">{resolution.appliedLayers.length} layers in force</Badge>
            <Badge tone="neutral">{resolution.requirements.length} requirements</Badge>
            <Badge tone={resolution.conflicts.length > 0 ? "danger" : "success"}>
              {resolution.conflicts.length} unresolved conflicts
            </Badge>
          </div>

          {resolution.blocked ? (
            <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-ink">
              {resolution.blockedReason}
            </p>
          ) : (
            <TableWrap>
              <table className="w-full border-collapse text-left text-[13px]">
                <caption className="sr-only">
                  Resolved requirements with their approved value, governing layer, citation, and status
                </caption>
                <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                  <tr>
                    <th scope="col" className="h-9 px-3 font-medium">Requirement</th>
                    <th scope="col" className="h-9 px-3 font-medium">Approved value</th>
                    <th scope="col" className="h-9 px-3 font-medium">Governing layer</th>
                    <th scope="col" className="h-9 px-3 font-medium">Citation</th>
                    <th scope="col" className="h-9 px-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {resolution.requirements.map((requirement) => (
                    <tr key={requirement.key} className="align-top hover:bg-surface-2/50">
                      <td className="px-3 py-3">
                        <p className="font-medium text-ink">{requirement.label}</p>
                        <code className="text-2xs text-ink-subtle">{requirement.key}</code>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-ink-muted">
                        {requirement.value === null
                          ? "—"
                          : `${String(requirement.value)}${requirement.unit ? ` ${requirement.unit}` : ""}`}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {requirement.provenance.map((entry) => (
                          <div key={`${entry.layerId}-${entry.sectionNo}`} className="mb-1">
                            <p className="text-ink">{entry.layerLabel}</p>
                            <p className="text-2xs text-ink-subtle">
                              {humanize(entry.layerKind)} · v{entry.version} ·{" "}
                              {entry.contribution === "override" ? "local override" : "definition"}
                            </p>
                            {entry.reason ? (
                              <p className="text-2xs text-ink-muted">Reason recorded: {entry.reason}</p>
                            ) : null}
                          </div>
                        ))}
                        {requirement.replaced.length > 0 ? (
                          <p className="text-2xs text-ink-subtle">
                            Replaced: {requirement.replaced.map((entry) => entry.layerLabel).join(", ")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-xs">
                        {requirement.provenance.map((entry) => (
                          <p key={`${entry.layerId}-cite`} className="text-ink-muted">
                            § {entry.sectionNo}
                          </p>
                        ))}
                      </td>
                      <td className="px-3 py-3">
                        <Badge
                          tone={
                            requirement.status === "resolved"
                              ? "success"
                              : requirement.status === "conflict"
                                ? "danger"
                                : "warning"
                          }
                          size="sm"
                        >
                          {humanize(requirement.status)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-md border border-line p-3">
              <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Layers excluded</p>
              {resolution.ignoredLayers.length === 0 ? (
                <p className="mt-1 text-xs text-ink-muted">Every layer in the package was in force.</p>
              ) : (
                <ul className="mt-1 space-y-1 text-xs text-ink-muted">
                  {resolution.ignoredLayers.map((entry) => (
                    <li key={entry.layerId}>
                      <span className="text-ink">{entry.layerId}</span> — {entry.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-md border border-line p-3">
              <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Precedence policy</p>
              <p className="mt-1 text-xs text-ink-muted">
                {resolution.policy
                  ? `${resolution.policy.order.join(" < ")} · approved by ${resolution.policy.approvedBy} on ${resolution.policy.approvedAt}`
                  : "No approved precedence policy. The resolver refuses to produce an effective set."}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <InfoNote>
        The resolver never infers legal precedence. A jurisdiction must record an approved precedence policy, only
        approved layers contribute, effective dates are evaluated against the submission date, and two approved sources
        that disagree become a recorded conflict with no value rather than a silent choice. This package is fictional
        test data, not law.
      </InfoNote>
    </div>
  );
}
