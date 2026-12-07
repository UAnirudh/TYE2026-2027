import type { Metadata } from "next";
import { Download, FileText } from "lucide-react";
import { all } from "@civiclayer/database";
import { Badge, Card, CardContent, CardHeader, CardTitle } from "@civiclayer/ui";
import { DOCUMENT_CATEGORY_LABELS, formatDate, type DocumentCategory } from "@civiclayer/contracts";
import { requireApplicant } from "@/lib/auth";
import { loadPortalPermit } from "@/lib/portal";
import { DocumentUpload } from "@/components/portal/document-upload";

export const metadata: Metadata = { title: "Application documents" };
export const dynamic = "force-dynamic";

export default async function PortalDocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireApplicant();
  const { id } = await params;
  const permit = loadPortalPermit(session, id);
  const documents = all<{
    id: string;
    name: string;
    category: string;
    current_version_id: string | null;
    version_no: number | null;
    filename: string | null;
    page_count: number | null;
    processing_status: string | null;
    created_at: string;
    version_count: number;
  }>(
    `SELECT d.id, d.name, d.category, d.current_version_id, v.version_no, v.filename, v.page_count, v.processing_status, d.created_at,
            (SELECT COUNT(*) FROM document_versions vv WHERE vv.document_id = d.id) AS version_count
     FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC`,
    [permit.id],
  );

  const canUpload = ["DRAFT", "INCOMPLETE", "CORRECTIONS_REQUIRED"].includes(permit.status);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Documents</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Documents shared with the review team. Downloads use your signed-in session.</p>
          </div>
          <Badge tone="neutral">{documents.length} files</Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          {documents.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">No documents uploaded yet.</p>
          ) : (
            documents.map((document) => (
              <div key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line px-3 py-2.5">
                <div className="flex min-w-0 items-start gap-2">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-ink">{document.name}</p>
                    <p className="text-2xs text-ink-subtle">
                      {DOCUMENT_CATEGORY_LABELS[document.category as DocumentCategory] ?? document.category} · v{document.version_no ?? 1}
                      {document.version_count > 1 ? ` of ${document.version_count}` : ""} ·{" "}
                      {document.page_count ? `${document.page_count} pages · ` : ""}uploaded {formatDate(document.created_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={document.processing_status === "ready" ? "success" : document.processing_status === "failed" ? "danger" : "neutral"}
                    size="sm"
                  >
                    {document.processing_status ?? "queued"}
                  </Badge>
                  {document.current_version_id ? (
                    <a
                      href={`/api/v1/documents/${document.id}/file`}
                      className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-2xs text-ink-muted hover:bg-surface-2 hover:text-ink"
                    >
                      <Download className="h-3 w-3" aria-hidden /> Download
                    </a>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
      <div className="space-y-3">
        {canUpload ? (
          <DocumentUpload permitId={permit.id} />
        ) : (
          <div className="rounded-card border border-line bg-surface-2/50 p-3 text-2xs leading-relaxed text-ink-muted">
            <p className="font-semibold text-ink">Uploads are closed</p>
            <p className="mt-1">
              New versions can be uploaded while the application is a draft, marked incomplete, or awaiting a correction response. The
              current status is {permit.status.replace(/_/g, " ").toLowerCase()}.
            </p>
          </div>
        )}
        <div className="rounded-card border border-line bg-surface-2/50 p-3 text-2xs leading-relaxed text-ink-muted">
          <p className="font-semibold text-ink">File requirements</p>
          <p className="mt-1">PDF, PNG, or JPEG up to 25 MB. Upload the full plan set; multi-page PDFs are preferred.</p>
          <p className="mt-1">Scanned pages must be legible. Text extraction runs locally; unreadable pages are flagged for staff review rather than guessed.</p>
        </div>
      </div>
    </div>
  );
}
