import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ExternalLink, Filter, Search } from "lucide-react";
import { all, count, one } from "@civiclayer/database";
import { searchKnowledge } from "@civiclayer/document-intelligence";
import { formatDate } from "@civiclayer/contracts";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  PageHeader,
  TableWrap,
  cn,
} from "@civiclayer/ui";
import { requireStaff } from "@/lib/auth";
import { DEMO_MUNICIPALITY_NAME, DEMO_DATA_NOTICE } from "@/lib/seed/catalog";
import {
  AuthorityBadge,
  DemoNotice,
  InfoNote,
  TableEmptyRow,
  authorityLabel,
  humanize,
  regulationStatusTone,
} from "@/components/admin/shared";

export const metadata: Metadata = { title: "Knowledge base" };
export const dynamic = "force-dynamic";

interface RegulationRow {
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
  source_name: string | null;
  section_count: number;
  approved_sources: number;
  draft_sources: number;
}

function hrefWith(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return query ? `/staff/knowledge?${query}` : "/staff/knowledge";
}

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; regulation?: string }>;
}) {
  const session = await requireStaff();
  const municipalityId = session.municipalityId ?? "";
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const statusFilter = params.status === "draft" || params.status === "all" ? params.status : "approved";

  const regulations = all<RegulationRow>(
    `SELECT r.id, r.code_ref, r.title, r.category, r.authority_level, r.status, r.effective_from, r.effective_to,
            r.version, r.source_url, r.source_name,
            (SELECT COUNT(*) FROM regulation_sections s WHERE s.regulation_id = r.id) AS section_count,
            (SELECT COUNT(*) FROM knowledge_sources ks WHERE ks.regulation_id = r.id AND ks.status = 'approved') AS approved_sources,
            (SELECT COUNT(*) FROM knowledge_sources ks WHERE ks.regulation_id = r.id AND ks.status != 'approved') AS draft_sources
     FROM regulations r
     WHERE r.municipality_id = ?
     ORDER BY r.code_ref ASC`,
    [municipalityId],
  );

  const selectedId = params.regulation ?? regulations[0]?.id ?? null;
  const selected = regulations.find((regulation) => regulation.id === selectedId) ?? regulations[0] ?? null;

  const sections = selected
    ? all<{ id: string; section_no: string; heading: string; text: string; keywords: string | null }>(
        `SELECT id, section_no, heading, text, keywords FROM regulation_sections
         WHERE regulation_id = ? ORDER BY section_no ASC`,
        [selected.id],
      )
    : [];

  const canIncludeDraft = statusFilter !== "approved";
  const hits = query
    ? searchKnowledge(query, {
        municipalityId,
        limit: 8,
        includeDraft: canIncludeDraft,
        asOf: new Date().toISOString().slice(0, 10),
      }).filter((hit) => (statusFilter === "all" ? true : statusFilter === "draft" ? hit.regulationStatus !== "approved" : true))
    : [];

  const approvedTotal = regulations.filter((regulation) => regulation.status === "approved").length;
  const sectionTotal = regulations.reduce((sum, regulation) => sum + regulation.section_count, 0);
  const pendingSources = count(
    "SELECT COUNT(*) AS c FROM knowledge_sources WHERE municipality_id = ? AND status != 'approved'",
    [municipalityId],
  );
  const ruleCount = count(
    "SELECT COUNT(*) AS c FROM compliance_rules WHERE municipality_id = ? AND enabled = 1",
    [municipalityId],
  );
  const municipality = one<{ name: string; data_notice: string | null }>(
    "SELECT name, data_notice FROM municipalities WHERE id = ?",
    [municipalityId],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Knowledge base"
        description="Versioned, tenant-scoped sources for regulation retrieval. Imported material stays in draft until an authorised staff member approves it."
        actions={
          <>
            <Badge tone="success" dot>
              {approvedTotal} approved regulations
            </Badge>
            <Badge tone="neutral">{sectionTotal} sections imported</Badge>
          </>
        }
      />

      <DemoNotice>{municipality?.data_notice ?? DEMO_DATA_NOTICE}</DemoNotice>

      <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Find a requirement</CardTitle>
              <Search className="h-4 w-4 text-ink-subtle" aria-hidden />
            </CardHeader>
            <CardContent>
              <form action="/staff/knowledge" method="get" className="space-y-2.5" role="search">
                <label htmlFor="knowledge-q" className="text-xs font-medium text-ink">
                  Search approved regulation text
                </label>
                <div className="flex gap-2">
                  <Input
                    id="knowledge-q"
                    name="q"
                    defaultValue={query}
                    placeholder="e.g. side setback, ADU size"
                    aria-describedby="knowledge-search-help"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-btn bg-brand px-3 text-[13px] font-medium text-white hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                  >
                    Search
                  </button>
                </div>
                <p id="knowledge-search-help" className="text-2xs leading-relaxed text-ink-subtle">
                  Hybrid keyword + local vector retrieval. Results are ordered by fused rank, not a calibrated
                  probability. The assistant refuses to answer when no approved source supports the question.
                </p>
                <fieldset className="pt-1">
                  <legend className="flex items-center gap-1 text-2xs font-medium uppercase tracking-wide text-ink-subtle">
                    <Filter className="h-3 w-3" aria-hidden /> Include
                  </legend>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[
                      { key: "approved", label: "Approved only" },
                      { key: "draft", label: "Draft sources" },
                      { key: "all", label: "Everything" },
                    ].map((option) => (
                      <Link
                        key={option.key}
                        href={hrefWith({ q: query || undefined, status: option.key, regulation: selected?.id })}
                        className={cn(
                          "rounded-full border px-2.5 py-1 text-2xs font-medium transition-colors",
                          statusFilter === option.key
                            ? "border-brand/30 bg-brand-soft text-brand"
                            : "border-line bg-surface text-ink-muted hover:border-line-strong",
                        )}
                        aria-current={statusFilter === option.key ? "true" : undefined}
                      >
                        {option.label}
                      </Link>
                    ))}
                  </div>
                </fieldset>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Sources</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">
                  {regulations.length} regulations · {pendingSources} source{pendingSources === 1 ? "" : "s"} awaiting approval
                </p>
              </div>
            </CardHeader>
            <nav aria-label="Regulations" className="max-h-[520px] overflow-y-auto">
              <ul className="divide-y divide-line/70">
                {regulations.map((regulation) => {
                  const active = regulation.id === selected?.id;
                  return (
                    <li key={regulation.id}>
                      <Link
                        href={hrefWith({
                          q: query || undefined,
                          status: statusFilter === "approved" ? undefined : statusFilter,
                          regulation: regulation.id,
                        })}
                        className={cn(
                          "block px-4 py-3 transition-colors hover:bg-surface-2",
                          active && "bg-brand-soft/50",
                        )}
                        aria-current={active ? "true" : undefined}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold text-ink">{regulation.code_ref}</span>
                            <span className="mt-0.5 block text-2xs leading-snug text-ink-muted">{regulation.title}</span>
                          </span>
                          <Badge tone={regulationStatusTone(regulation.status)} size="sm">
                            {humanize(regulation.status)}
                          </Badge>
                        </span>
                        <span className="mt-1 block text-2xs text-ink-subtle">
                          v{regulation.version} · {regulation.section_count} sections
                          {regulation.draft_sources > 0 ? ` · ${regulation.draft_sources} draft source` : ""}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </Card>
        </div>

        <div className="space-y-4">
          {query ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Ranked passages for “{query}”</CardTitle>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {hits.length} passage{hits.length === 1 ? "" : "s"} returned from{" "}
                    {canIncludeDraft ? "approved and draft sources" : "approved sources only"}.
                  </p>
                </div>
                <Link href={hrefWith({ regulation: selected?.id, status: statusFilter === "approved" ? undefined : statusFilter })} className="text-xs text-brand hover:underline">
                  Clear search
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {hits.length === 0 ? (
                  <div className="rounded-lg border border-line bg-surface-2/60 px-4 py-8 text-center">
                    <p className="text-sm font-medium text-ink">No supported passage found</p>
                    <p className="mx-auto mt-1 max-w-md text-xs text-ink-muted">
                      The retrieval layer will not invent a citation. Try a different phrase, or widen the search to include
                      draft sources if you are authorised to review them.
                    </p>
                  </div>
                ) : (
                  hits.map((hit) => (
                    <article key={hit.chunkId} className="rounded-lg border border-line bg-surface p-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-ink">
                          {hit.codeRef} · § {hit.sectionNo}
                        </span>
                        <Badge tone="neutral" size="sm">
                          v{hit.version}
                        </Badge>
                        {hit.regulationStatus !== "approved" ? (
                          <Badge tone="warning" size="sm">
                            Not approved
                          </Badge>
                        ) : null}
                        <span className="ml-auto text-2xs text-ink-subtle">fused rank {hit.score.toFixed(3)}</span>
                      </div>
                      <h3 className="mt-1.5 text-sm font-medium text-ink">{hit.heading}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">{hit.text}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-2xs text-ink-subtle">
                        <span>keyword rank: {hit.keywordRank ?? "—"}</span>
                        <span>vector rank: {hit.vectorRank ?? "—"}</span>
                        <span>effective: {formatDate(hit.effectiveFrom)}</span>
                        <Link
                          href={hrefWith({ regulation: hit.regulationId, status: statusFilter === "approved" ? undefined : statusFilter })}
                          className="ml-auto text-brand hover:underline"
                        >
                          Open regulation
                        </Link>
                      </div>
                    </article>
                  ))
                )}
              </CardContent>
            </Card>
          ) : null}

          {selected ? (
            <Card>
              <CardHeader>
                <div className="min-w-0">
                  <p className="text-2xs font-medium uppercase tracking-[0.14em] text-ink-subtle">
                    {selected.code_ref} · version {selected.version}
                  </p>
                  <CardTitle className="mt-1">{selected.title}</CardTitle>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <AuthorityBadge level={selected.authority_level} />
                    <Badge tone={regulationStatusTone(selected.status)} size="sm">
                      {humanize(selected.status)}
                    </Badge>
                    <Badge tone="outline" size="sm">
                      {humanize(selected.category)}
                    </Badge>
                    <Badge tone="neutral" size="sm">
                      Effective {formatDate(selected.effective_from)}
                      {selected.effective_to ? ` – ${formatDate(selected.effective_to)}` : ""}
                    </Badge>
                  </div>
                </div>
                <BookOpen className="h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid gap-2 text-2xs text-ink-muted sm:grid-cols-2">
                  <p>
                    <span className="text-ink-subtle">Authority:</span> {authorityLabel(selected.authority_level)}.{" "}
                    {selected.status === "approved"
                      ? "Approved for retrieval."
                      : "Not approved; excluded from default retrieval."}
                  </p>
                  <p className="sm:text-right">
                    <span className="text-ink-subtle">Source:</span>{" "}
                    {selected.source_url ? (
                      <a
                        href={selected.source_url}
                        rel="noreferrer noopener"
                        target="_blank"
                        className="inline-flex items-center gap-1 text-brand hover:underline"
                      >
                        {selected.source_name ?? "Source document"}
                        <ExternalLink className="h-3 w-3" aria-hidden />
                      </a>
                    ) : (
                      (selected.source_name ?? "Not recorded")
                    )}
                  </p>
                </div>

                {sections.length === 0 ? (
                  <p className="rounded-md border border-line bg-surface-2 px-3 py-6 text-center text-xs text-ink-subtle">
                    No sections have been imported for this regulation yet.
                  </p>
                ) : (
                  <ol className="space-y-2">
                    {sections.map((section) => (
                      <li key={section.id} className="rounded-lg border border-line">
                        <details className="group">
                          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2.5 text-xs font-medium text-ink hover:bg-surface-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 [&::-webkit-details-marker]:hidden">
                            <span>
                              <span className="font-mono text-2xs text-ink-subtle">§ {section.section_no}</span>{" "}
                              {section.heading}
                            </span>
                            <span className="text-2xs text-ink-subtle group-open:hidden">Show text</span>
                            <span className="hidden text-2xs text-ink-subtle group-open:inline">Hide</span>
                          </summary>
                          <div className="border-t border-line px-3 py-2.5">
                            <p className="whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">{section.text}</p>
                            {section.keywords ? (
                              <p className="mt-2 text-2xs text-ink-subtle">Indexed keywords: {section.keywords}</p>
                            ) : null}
                          </div>
                        </details>
                      </li>
                    ))}
                  </ol>
                )}

                <InfoNote>
                  Retrieval is restricted to this municipality and to sources marked approved. Deterministic rules cite
                  these sections directly; the assistant is instructed to abstain when support is insufficient.{" "}
                  <Link href="/staff/regulations" className="font-medium underline">
                    See the rule library
                  </Link>
                  . Importing a new source from a URL is not exposed in this build; the seeded library was ingested
                  through the repository pipeline and is labelled as synthetic.
                </InfoNote>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent>
                <p className="text-sm text-ink-muted">No regulations have been imported for this municipality.</p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Source governance</CardTitle>
                <p className="mt-0.5 text-xs text-ink-muted">How imported material becomes retrievable.</p>
              </div>
            </CardHeader>
            <TableWrap>
              <table className="w-full border-collapse text-left text-[13px]">
                <caption className="sr-only">Knowledge source approval status by regulation</caption>
                <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                  <tr>
                    <th scope="col" className="h-9 px-3 font-medium">Regulation</th>
                    <th scope="col" className="h-9 px-3 font-medium">Approved sources</th>
                    <th scope="col" className="h-9 px-3 font-medium">Draft sources</th>
                    <th scope="col" className="h-9 px-3 font-medium">Indexed sections</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/70">
                  {regulations.length === 0 ? (
                    <TableEmptyRow colSpan={4} message="No knowledge sources imported." />
                  ) : (
                    regulations.slice(0, 8).map((regulation) => (
                      <tr key={regulation.id} className="hover:bg-surface-2/50">
                        <td className="px-3 py-2.5">
                          <Link href={hrefWith({ regulation: regulation.id })} className="font-medium text-brand hover:underline">
                            {regulation.code_ref}
                          </Link>
                          <p className="text-2xs text-ink-subtle">{regulation.title}</p>
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">{regulation.approved_sources}</td>
                        <td className="px-3 py-2.5 tabular-nums text-ink-muted">{regulation.draft_sources}</td>
                        <td className="px-3 py-2.5 tabular-nums text-ink-muted">{regulation.section_count}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </TableWrap>
            <div className="border-t border-line px-4 py-3 text-2xs text-ink-subtle">
              {ruleCount} deterministic rules currently reference this library. {DEMO_MUNICIPALITY_NAME} · demonstration
              tenant.
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
