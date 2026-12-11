import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileSearch, ShieldAlert } from "lucide-react";
import { all, one } from "@civiclayer/database";
import { Badge, PageHeader, buttonVariants } from "@civiclayer/ui";
import { requireStaff } from "@/lib/auth";
import { ensurePermitAccess, loadPermitOrThrow } from "@/lib/permits";
import { coverageLabel, reviewCoverage } from "@/lib/review-coverage";
import { ReviewWorkbench } from "@/components/review/review-workbench";
import { AssessmentIntegrityPanel } from "@/components/review/assessment-integrity-panel";
import { ReviewPlanPanel } from "@/components/review/review-plan-panel";
import { parseFindingUncertainty } from "@/lib/finding-uncertainty";
import { loadAssessmentReport } from "@/lib/assessments";
import { loadReviewPlan } from "@/lib/review-plan";

export const metadata: Metadata = { title: "Review workbench" };
export const dynamic = "force-dynamic";

export default async function ReviewWorkbenchPage({
  params,
  searchParams,
}: {
  params: Promise<{ permitId: string }>;
  searchParams: Promise<{ finding?: string; document?: string }>;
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

  const property = one<{ address_line1: string | null }>("SELECT address_line1 FROM properties WHERE id = ?", [permit.property_id]);
  const documents = all<{
    id: string;
    name: string;
    category: string;
    current_version_id: string | null;
    filename: string | null;
    version_no: number | null;
    page_count: number | null;
    processing_status: string | null;
    extraction_error: string | null;
    version_count: number;
  }>(
    `SELECT d.id, d.name, d.category, d.current_version_id, v.filename, v.version_no, v.page_count, v.processing_status,
            v.extraction_error, (SELECT COUNT(*) FROM document_versions vv WHERE vv.document_id = d.id) AS version_count
     FROM documents d LEFT JOIN document_versions v ON v.id = d.current_version_id
     WHERE d.permit_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at`,
    [permit.id],
  );
  const findings = all<{
    id: string;
    title: string;
    explanation: string;
    severity: string;
    outcome: string;
    verification_status: string;
    reviewer_disposition: string;
    category: string;
    code_ref: string | null;
    regulation_title: string | null;
    section_no: string | null;
    cited_text: string | null;
    source_url: string | null;
    evidence_document_id: string | null;
    evidence_version_id: string | null;
    evidence_page: number | null;
    evidence_excerpt: string | null;
    bbox_json: string | null;
    doubt_reason: string | null;
    uncertainty_json: string | null;
  }>(
    `SELECT f.id, f.title, f.explanation, f.severity, f.outcome, f.verification_status, f.reviewer_disposition, f.category,
            r.code_ref, r.title AS regulation_title, r.source_url, s.section_no, f.cited_text, f.evidence_document_id,
            f.evidence_version_id, f.evidence_page, f.evidence_excerpt, f.bbox_json, f.uncertainty_json,
            f.reviewer_reasoning AS doubt_reason
     FROM findings f
     LEFT JOIN regulations r ON r.id = f.regulation_id
     LEFT JOIN regulation_sections s ON s.id = f.regulation_section_id
     WHERE f.permit_id = ? AND f.superseded_at IS NULL
     ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, f.created_at`,
    [permit.id],
  );
  const coverage = reviewCoverage(permit.id);
  const assessmentReport = loadAssessmentReport(permit.id, permit.municipality_id);
  const reviewPlan = loadReviewPlan(permit.id, permit.municipality_id);
  const requirements = one<{ required_documents_json: string }>("SELECT required_documents_json FROM permit_types WHERE id = ?", [
    permit.permit_type_id,
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href={`/staff/permits/${permit.id}`} className="inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to {permit.permit_number}
          </Link>
          <PageHeader
            className="mt-1"
            title="Review workbench"
            description={
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{permit.permit_number}</span>
                <span className="text-ink-subtle">·</span>
                <span>{property?.address_line1}</span>
                <span className="text-ink-subtle">·</span>
                <span>{findings.filter((finding) => finding.reviewer_disposition === "pending").length} findings awaiting disposition</span>
              </span>
            }
            actions={
              <>
                <Link href={`/staff/permits/${permit.id}/compare`} className={buttonVariants({ variant: "secondary" })}>
                  <FileSearch className="h-3.5 w-3.5" aria-hidden /> Compare revisions
                </Link>
                <Badge tone="warning" className="h-8 px-3">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden /> AI advises; staff decide
                </Badge>
              </>
            }
          />
        </div>
      </div>

      {assessmentReport.summary.failed > 0 ? (
        <div role="alert" className="rounded-control border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger">
          <p className="font-medium">
            {assessmentReport.summary.failed} sealed assessment record
            {assessmentReport.summary.failed === 1 ? " has" : "s have"} failed verification.
          </p>
          <p className="mt-1 text-xs">
            Resolve the listed failures before confirming or modifying the linked findings. Dismissing a finding stays
            available.{" "}
            <a href="#assessment-records" className="underline">
              Review assessment records
            </a>
          </p>
        </div>
      ) : null}

      {reviewPlan ? <ReviewPlanPanel plan={reviewPlan} /> : null}

      <ReviewWorkbench
        permitId={permit.id}
        permitNumber={permit.permit_number}
        status={permit.status}
        role={session.role}
        documents={documents.map((document) => ({
          id: document.id,
          name: document.name,
          category: document.category,
          versionId: document.current_version_id,
          filename: document.filename,
          versionNo: document.version_no ?? 1,
          pageCount: document.page_count,
          processingStatus: document.processing_status,
          extractionError: document.extraction_error,
          versionCount: document.version_count,
        }))}
        findings={findings.map((finding) => ({
          id: finding.id,
          title: finding.title,
          explanation: finding.explanation,
          severity: finding.severity,
          outcome: finding.outcome,
          verificationStatus: finding.verification_status,
          disposition: finding.reviewer_disposition,
          category: finding.category,
          citation: finding.code_ref ? `${finding.code_ref} ${finding.section_no ?? ""}`.trim() : null,
          regulationTitle: finding.regulation_title,
          citedText: finding.cited_text,
          sourceUrl: finding.source_url,
          evidenceDocumentId: finding.evidence_document_id,
          evidenceVersionId: finding.evidence_version_id,
          evidencePage: finding.evidence_page,
          evidenceExcerpt: finding.evidence_excerpt,
          bbox: finding.bbox_json ? (JSON.parse(finding.bbox_json) as { x: number; y: number; width: number; height: number }) : null,
          uncertainty: parseFindingUncertainty(finding.uncertainty_json),
        }))}
        coverage={coverage.rows.map((row) => ({ ...row, label: row.label, statusLabel: coverageLabel(row.status) }))}
        notExamined={coverage.notExamined}
        lastRun={coverage.lastRun}
        initialFindingId={query.finding ?? null}
        initialDocumentId={query.document ?? null}
      />

      <AssessmentIntegrityPanel permitId={permit.id} report={assessmentReport} />
    </div>
  );
}
