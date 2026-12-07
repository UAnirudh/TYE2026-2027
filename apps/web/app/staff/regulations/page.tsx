import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Scale } from "lucide-react";
import { all } from "@civiclayer/database";
import { formatDate } from "@civiclayer/contracts";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  SeverityBadge,
  TableWrap,
} from "@civiclayer/ui";
import { requireStaff } from "@/lib/auth";
import {
  AuthorityBadge,
  DemoNotice,
  InfoNote,
  TableEmptyRow,
  humanize,
  regulationStatusTone,
} from "@/components/admin/shared";

export const metadata: Metadata = { title: "Regulations" };
export const dynamic = "force-dynamic";

export default async function RegulationsPage() {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";

  const regulations = all<{
    id: string;
    code_ref: string;
    title: string;
    category: string;
    authority_level: string;
    status: string;
    effective_from: string | null;
    effective_to: string | null;
    version: number;
    source_url: string | null;
    section_count: number;
    approved_sources: number;
  }>(
    `SELECT r.id, r.code_ref, r.title, r.category, r.authority_level, r.status, r.effective_from, r.effective_to,
            r.version, r.source_url,
            (SELECT COUNT(*) FROM regulation_sections s WHERE s.regulation_id = r.id) AS section_count,
            (SELECT COUNT(*) FROM knowledge_sources ks WHERE ks.regulation_id = r.id AND ks.status = 'approved') AS approved_sources
     FROM regulations r WHERE r.municipality_id = ? ORDER BY r.code_ref ASC`,
    [municipalityId],
  );

  const rules = all<{
    id: string;
    key: string;
    name: string;
    description: string | null;
    category: string;
    severity: string;
    citation_hint: string | null;
    enabled: number;
    version: number;
    code_ref: string | null;
    section_no: string | null;
  }>(
    `SELECT cr.id, cr.key, cr.name, cr.description, cr.category, cr.severity, cr.citation_hint, cr.enabled, cr.version,
            r.code_ref, s.section_no
     FROM compliance_rules cr
     LEFT JOIN regulation_sections s ON s.id = cr.regulation_section_id
     LEFT JOIN regulations r ON r.id = s.regulation_id
     WHERE cr.municipality_id = ?
     ORDER BY cr.category, cr.key`,
    [municipalityId],
  );

  const approved = regulations.filter((regulation) => regulation.status === "approved");
  const drafts = regulations.filter((regulation) => regulation.status !== "approved");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Regulations"
        description="Adopted and draft sources with version, effective dates, and the deterministic rules that cite them."
        actions={
          <>
            <Badge tone="success" dot>{approved.length} approved</Badge>
            <Badge tone="warning">{drafts.length} draft</Badge>
            <Badge tone="neutral">{rules.length} rules</Badge>
          </>
        }
      />

      <DemoNotice />

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Regulation library</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Each version is retained. Superseding a regulation must not silently change the citation used by an issued
              permit.
            </p>
          </div>
          <Scale className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">
              Regulation versions with authority level, effective dates, approval status, source count, and sections
            </caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Citation</th>
                <th scope="col" className="h-9 px-3 font-medium">Authority</th>
                <th scope="col" className="h-9 px-3 font-medium">Effective</th>
                <th scope="col" className="h-9 px-3 font-medium">Status</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Sections</th>
                <th scope="col" className="h-9 px-3 text-right font-medium">Approved sources</th>
                <th scope="col" className="h-9 px-3 font-medium">Version</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {regulations.length === 0 ? (
                <TableEmptyRow colSpan={7} message="No regulations have been imported." />
              ) : (
                regulations.map((regulation) => (
                  <tr key={regulation.id} className="align-top hover:bg-surface-2/50">
                    <td className="px-3 py-3">
                      <Link
                        href={`/staff/knowledge?regulation=${regulation.id}`}
                        className="font-medium text-brand hover:underline"
                      >
                        {regulation.code_ref}
                      </Link>
                      <p className="mt-0.5 max-w-md text-2xs leading-relaxed text-ink-muted">{regulation.title}</p>
                      <p className="mt-0.5 text-2xs text-ink-subtle">{humanize(regulation.category)}</p>
                    </td>
                    <td className="px-3 py-3"><AuthorityBadge level={regulation.authority_level} /></td>
                    <td className="whitespace-nowrap px-3 py-3 text-xs text-ink-muted">
                      {formatDate(regulation.effective_from)}
                      {regulation.effective_to ? (
                        <span className="block text-2xs text-ink-subtle">until {formatDate(regulation.effective_to)}</span>
                      ) : (
                        <span className="block text-2xs text-ink-subtle">open-ended</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={regulationStatusTone(regulation.status)} size="sm">
                        {humanize(regulation.status)}
                      </Badge>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink-muted">{regulation.section_count}</td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {regulation.approved_sources > 0 ? (
                        <span className="text-success">{regulation.approved_sources}</span>
                      ) : (
                        <span className="text-ink-subtle">0</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted">
                      v{regulation.version}
                      {regulation.source_url ? (
                        <a
                          href={regulation.source_url}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="mt-1 flex items-center gap-1 text-2xs text-brand hover:underline"
                        >
                          Source <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      ) : null}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableWrap>
        <div className="border-t border-line px-4 py-3 text-2xs text-ink-subtle">
          Draft sources are excluded from default retrieval and cannot be cited by an approved check. The demo library is
          fictional; no text here is copied from a real municipal code.
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Deterministic rule library</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              Typed evaluators with units and applicability. Rules produce candidate findings; a reviewer decides.
            </p>
          </div>
          <Badge tone="neutral">{rules.filter((rule) => rule.enabled).length} enabled</Badge>
        </CardHeader>
        <TableWrap>
          <table className="w-full border-collapse text-left text-[13px]">
            <caption className="sr-only">Compliance rules with severity, citation, category, and enabled state</caption>
            <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
              <tr>
                <th scope="col" className="h-9 px-3 font-medium">Rule</th>
                <th scope="col" className="h-9 px-3 font-medium">Category</th>
                <th scope="col" className="h-9 px-3 font-medium">Severity</th>
                <th scope="col" className="h-9 px-3 font-medium">Citation</th>
                <th scope="col" className="h-9 px-3 font-medium">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rules.length === 0 ? (
                <TableEmptyRow colSpan={5} message="No compliance rules are configured." />
              ) : (
                rules.map((rule) => (
                  <tr key={rule.id} className="align-top hover:bg-surface-2/50">
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-ink">{rule.name}</p>
                      <code className="text-2xs text-ink-subtle">{rule.key}</code>
                      {rule.description ? (
                        <p className="mt-0.5 max-w-lg text-2xs leading-relaxed text-ink-muted">{rule.description}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-xs">{humanize(rule.category)}</td>
                    <td className="px-3 py-2.5"><SeverityBadge severity={rule.severity} /></td>
                    <td className="px-3 py-2.5 text-xs">
                      {rule.code_ref ? (
                        <Link
                          href={`/staff/knowledge?q=${encodeURIComponent(rule.code_ref ?? "")}`}
                          className="text-brand hover:underline"
                        >
                          {rule.code_ref} {rule.section_no ? `§ ${rule.section_no}` : ""}
                        </Link>
                      ) : (
                        <span className="text-ink-subtle">No citation mapped</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge tone={rule.enabled ? "success" : "neutral"} size="sm">
                        {rule.enabled ? "Enabled" : "Disabled"}
                      </Badge>
                      <p className="mt-1 text-2xs text-ink-subtle">v{rule.version}</p>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </TableWrap>
      </Card>

      <InfoNote>
        A rule is not a legal determination. Findings are recommendations pending reviewer disposition, and every finding
        stores the exact section, document page, and evidence excerpt it relied on. Where a measurement is missing, the
        pipeline abstains instead of guessing.
      </InfoNote>
    </div>
  );
}
