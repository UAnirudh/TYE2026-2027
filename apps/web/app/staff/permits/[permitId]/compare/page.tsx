import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, FileWarning } from "lucide-react";
import { all } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle, SeverityBadge, buttonVariants, cn } from "@civiclayer/ui";
import { formatDate, formatDateTime } from "@civiclayer/contracts";
import { requireStaff } from "@/lib/auth";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { compareVersions, loadVersions, versionForDocument } from "@/lib/revision-compare";
import { RevisionOverlay } from "@/components/review/revision-overlay";

export const metadata: Metadata = { title: "Compare revisions" };
export const dynamic = "force-dynamic";

const MODES = [
  { key: "side", label: "Side by side" },
  { key: "inline", label: "Inline changes" },
  { key: "overlay", label: "Visual overlay" },
] as const;

export default async function ComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ document?: string; from?: string; to?: string; mode?: string }>;
}) {
  const session = await requireStaff();
  const { permitId } = await params;
  const query = await searchParams;
  let permit;
  try {
    permit = loadPermitOrThrow(permitId);
    ensurePermitAccess(session, permit);
  } catch {
    notFound();
  }

  const documents = all<{ id: string; name: string; category: string; version_count: number }>(
    `SELECT d.id, d.name, d.category, (SELECT COUNT(*) FROM document_versions v WHERE v.document_id = d.id) AS version_count
     FROM documents d WHERE d.permit_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at`,
    [permit.id],
  );
  if (documents.length === 0) {
    return (
      <div className="space-y-3">
        <Link href={`/staff/permits/${permit.id}`} className="inline-flex items-center gap-1 text-xs text-ink-muted"><ArrowLeft className="h-3 w-3" aria-hidden /> Back to permit</Link>
        <Card><CardContent className="py-10 text-center text-sm text-ink-muted">This application has no documents to compare.</CardContent></Card>
      </div>
    );
  }

  const selectedDocument =
    documents.find((document) => document.id === query.document && document.version_count >= 2) ??
    documents.find((document) => document.version_count >= 2) ??
    documents[0];
  const versions = loadVersions(selectedDocument.id);
  const toVersion = versionForDocument(selectedDocument.id, query.to) ?? versions[0];
  const fromVersion =
    versionForDocument(selectedDocument.id, query.from) ??
    versions.find((version) => version.id !== toVersion?.id) ??
    versions[0];
  const diff = fromVersion && toVersion && fromVersion.id !== toVersion.id ? compareVersions(selectedDocument.id, fromVersion.id, toVersion.id) : null;
  const mode = MODES.find((candidate) => candidate.key === query.mode)?.key ?? "side";

  const relatedFindings = diff
    ? all<{
        id: string;
        title: string;
        severity: string;
        reviewer_disposition: string;
        evidence_page: number | null;
        code_ref: string | null;
        section_no: string | null;
      }>(
        `SELECT f.id, f.title, f.severity, f.reviewer_disposition, f.evidence_page, r.code_ref, s.section_no
         FROM findings f LEFT JOIN regulations r ON r.id = f.regulation_id LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
         WHERE f.permit_id = ? AND f.superseded_at IS NULL AND f.evidence_page IN (${diff.changedPages.map(() => "?").join(",") || "NULL"})`,
        [permit.id, ...diff.changedPages.map((page) => page.page)],
      )
    : [];

  const modeHref = (nextMode: string) =>
    `/staff/permits/${permit.id}/compare?document=${selectedDocument.id}&from=${fromVersion?.id ?? ""}&to=${toVersion?.id ?? ""}&mode=${nextMode}`;

  return (
    <div className="space-y-4">
      <Link href={`/staff/permits/${permit.id}`} className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to {permit.permit_number}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Revision comparison</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Compare extracted text, page positions, and rendered pages. Changes are evidence for staff review; they never resolve a correction automatically.
          </p>
        </div>
        <Link href={`/staff/permits/${permit.id}/review`} className={buttonVariants({ variant: "secondary" })}>
          Open review workbench
        </Link>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-2 rounded-card border border-line bg-surface p-3">
        <input type="hidden" name="mode" value={mode} />
        <label className="flex flex-col gap-1 text-2xs text-ink-muted">
          Document
          <select name="document" defaultValue={selectedDocument.id} className="h-8 min-w-52 rounded border border-line bg-surface px-2 text-xs">
            {documents.map((document) => (
              <option key={document.id} value={document.id} disabled={document.version_count < 2}>
                {document.name} ({document.version_count} version{document.version_count === 1 ? "" : "s"})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-2xs text-ink-muted">
          Compare
          <select name="from" defaultValue={fromVersion?.id} className="h-8 rounded border border-line bg-surface px-2 text-xs">
            {versions.map((version) => (
              <option key={version.id} value={version.id}>v{version.version_no} · {formatDate(version.uploaded_at)}</option>
            ))}
          </select>
        </label>
        <span className="pb-1.5 text-ink-subtle"><ArrowRightLeft className="h-4 w-4" aria-hidden /></span>
        <label className="flex flex-col gap-1 text-2xs text-ink-muted">
          With
          <select name="to" defaultValue={toVersion?.id} className="h-8 rounded border border-line bg-surface px-2 text-xs">
            {versions.map((version) => (
              <option key={version.id} value={version.id}>v{version.version_no} · {formatDate(version.uploaded_at)}</option>
            ))}
          </select>
        </label>
        <button type="submit" className={buttonVariants({ variant: "primary", size: "sm" })}>Compare</button>
      </form>

      {!diff ? (
        <Card><CardContent className="py-8 text-center text-sm text-ink-muted">Select two different versions of the same document to compare.</CardContent></Card>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent><p className="text-2xs text-ink-subtle">Compared</p><p className="mt-1 text-sm font-medium">v{diff.from.versionNo} → v{diff.to.versionNo}</p><p className="mt-0.5 text-2xs text-ink-muted">{formatDateTime(diff.to.uploadedAt)}</p></CardContent></Card>
            <Card><CardContent><p className="text-2xs text-ink-subtle">Text changes</p><p className="metric mt-1 text-2xl font-semibold">{diff.added.length + diff.removed.length}</p><p className="text-2xs text-ink-muted">{diff.added.length} added · {diff.removed.length} removed</p></CardContent></Card>
            <Card><CardContent><p className="text-2xs text-ink-subtle">Dimension-related changes</p><p className="metric mt-1 text-2xl font-semibold">{diff.dimensionChanges.length}</p><p className="text-2xs text-ink-muted">Text near dimension values, not measured geometry</p></CardContent></Card>
            <Card><CardContent><p className="text-2xs text-ink-subtle">Pages</p><p className="metric mt-1 text-2xl font-semibold">{diff.changedPages.length}</p><p className="text-2xs text-ink-muted">{diff.from.pageCount} → {diff.to.pageCount} page(s)</p></CardContent></Card>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-line bg-surface p-0.5">
              {MODES.map((candidate) => (
                <Link
                  key={candidate.key}
                  href={modeHref(candidate.key)}
                  aria-current={mode === candidate.key ? "page" : undefined}
                  className={cn("rounded px-2.5 py-1 text-xs", mode === candidate.key ? "bg-surface-2 font-medium text-ink shadow-card" : "text-ink-muted hover:text-ink")}
                >
                  {candidate.label}
                </Link>
              ))}
            </div>
            <p className="text-2xs text-ink-subtle">{diff.summary}</p>
          </div>

          {mode === "overlay" && fromVersion && toVersion ? (
            <RevisionOverlay
              fromUrl={`/api/v1/documents/${selectedDocument.id}/file?version=${fromVersion.id}`}
              toUrl={`/api/v1/documents/${selectedDocument.id}/file?version=${toVersion.id}`}
              fromLabel={`v${diff.from.versionNo}`}
              toLabel={`v${diff.to.versionNo}`}
              fromPageCount={diff.from.pageCount}
              toPageCount={diff.to.pageCount}
              changes={[
                ...diff.added.flatMap((change) => change.boxes.map((box) => ({ page: change.page, box, kind: "added" as const }))),
                ...diff.removed.flatMap((change) => change.boxes.map((box) => ({ page: change.page, box, kind: "removed" as const }))),
              ]}
            />
          ) : null}

          {mode === "inline" ? (
            <Card>
              <CardHeader><CardTitle>Extracted text changes</CardTitle><Badge tone="neutral">Page-anchored</Badge></CardHeader>
              <CardContent className="space-y-3">
                {diff.changedPages.length === 0 ? <p className="text-xs text-ink-muted">No extracted text differences.</p> : null}
                {diff.changedPages.map((page) => (
                  <div key={page.page} id={`page-${page.page}`} className="rounded border border-line">
                    <p className="border-b border-line bg-surface-2 px-3 py-1.5 text-2xs font-medium text-ink">Page {page.page}</p>
                    <div className="space-y-0.5 p-3 font-mono text-2xs leading-relaxed">
                      {diff.removed.filter((change) => change.page === page.page).map((change, index) => (
                        <p key={`r-${index}`} className="rounded bg-danger-soft px-1.5 py-0.5 text-danger"><span aria-hidden>− </span>{change.text}</p>
                      ))}
                      {diff.added.filter((change) => change.page === page.page).map((change, index) => (
                        <p key={`a-${index}`} className="rounded bg-success-soft px-1.5 py-0.5 text-success"><span aria-hidden>+ </span>{change.text}</p>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {mode === "side" ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {[diff.from, diff.to].map((version, index) => (
                <Card key={version.id}>
                  <CardHeader>
                    <div>
                      <CardTitle>v{version.versionNo} · {index === 0 ? "Older" : "Current"}</CardTitle>
                      <p className="mt-0.5 text-2xs text-ink-muted">{version.filename} · {version.pageCount} pages · {formatDate(version.uploadedAt)}</p>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {Array.from({ length: Math.max(diff.from.pageCount, diff.to.pageCount) }, (_, pageIndex) => pageIndex + 1).map((page) => {
                      const removed = index === 0 ? diff.removed.filter((change) => change.page === page) : [];
                      const added = index === 1 ? diff.added.filter((change) => change.page === page) : [];
                      return (
                        <div key={page} id={index === 0 ? `page-${page}` : undefined} className="rounded border border-line p-2">
                          <p className="text-2xs font-medium text-ink-subtle">Page {page}</p>
                          {removed.length === 0 && added.length === 0 ? (
                            <p className="mt-0.5 text-2xs text-ink-subtle">No extracted text changes on this page.</p>
                          ) : (
                            <div className="mt-1 space-y-0.5 font-mono text-2xs leading-relaxed">
                              {removed.map((change, changeIndex) => (
                                <p key={`r-${changeIndex}`} className="rounded bg-danger-soft px-1.5 py-0.5 text-danger">− {change.text}</p>
                              ))}
                              {added.map((change, changeIndex) => (
                                <p key={`a-${changeIndex}`} className="rounded bg-success-soft px-1.5 py-0.5 text-success">+ {change.text}</p>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Dimension-related text changes</CardTitle></CardHeader>
              <CardContent>
                {diff.dimensionChanges.length === 0 ? (
                  <p className="text-xs text-ink-muted">No paired dimension text changes were detected.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {diff.dimensionChanges.map((change, index) => (
                      <li key={index} className="rounded border border-line p-2 text-xs">
                        <p className="text-2xs text-ink-subtle">Page {change.page}</p>
                        <p className="mt-0.5 font-mono text-2xs text-danger">− {change.before}</p>
                        <p className="font-mono text-2xs text-success">+ {change.after}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 flex items-start gap-1.5 text-2xs text-warning">
                  <FileWarning className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                  Values come from extracted text. CivicLayer does not scale drawings or verify that a stated dimension matches geometry. Staff must
                  confirm critical dimensions against the plan.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Sheets and affected findings</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="text-ink-muted">
                  Sheets before: {diff.sheets.before.join(", ") || "none detected"}<br />
                  Sheets after: {diff.sheets.after.join(", ") || "none detected"}
                </p>
                {diff.sheets.added.length > 0 ? <p className="text-success">Added sheets: {diff.sheets.added.join(", ")}</p> : null}
                {diff.sheets.removed.length > 0 ? <p className="text-danger">Removed sheets: {diff.sheets.removed.join(", ")}</p> : null}
                <div className="border-t border-line pt-2">
                  <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Findings on changed pages</p>
                  {relatedFindings.length === 0 ? (
                    <p className="mt-1 text-2xs text-ink-subtle">No active findings reference these pages.</p>
                  ) : (
                    <ul className="mt-1 space-y-1">
                      {relatedFindings.map((finding) => (
                        <li key={finding.id} className="flex flex-wrap items-center gap-1.5">
                          <SeverityBadge severity={finding.severity} />
                          <span className="text-ink">{finding.title}</span>
                          <span className="text-2xs text-ink-subtle">p.{finding.evidence_page} · {finding.reviewer_disposition.replace(/_/g, " ")}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1.5 text-2xs text-ink-subtle">A change near a finding is not proof the correction is resolved.</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
