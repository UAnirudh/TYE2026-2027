"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  FileText,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  SeverityBadge,
  OutcomeBadge,
  VerificationBadge,
  Textarea,
  cn,
} from "@civiclayer/ui";
import {
  DOCUMENT_CATEGORY_LABELS,
  DISPOSITION_LABELS,
  roleHasPermission,
  type DocumentCategory,
  type ReviewerDisposition,
} from "@civiclayer/contracts";
import { PdfViewer, type EvidenceBox } from "./pdf-viewer";
import { FindingUncertaintyPanel } from "./finding-uncertainty-panel";
import { DrawingIntelligencePanel } from "./drawing-intelligence-panel";
import type { FindingUncertainty } from "@/lib/finding-uncertainty";

interface Doc {
  id: string;
  name: string;
  category: string;
  versionId: string | null;
  filename: string | null;
  versionNo: number;
  pageCount: number | null;
  processingStatus: string | null;
  extractionError: string | null;
  versionCount: number;
}

interface Finding {
  id: string;
  title: string;
  explanation: string;
  severity: string;
  outcome: string;
  verificationStatus: string;
  disposition: string;
  category: string;
  citation: string | null;
  regulationTitle: string | null;
  citedText: string | null;
  sourceUrl: string | null;
  evidenceDocumentId: string | null;
  evidenceVersionId: string | null;
  evidencePage: number | null;
  evidenceExcerpt: string | null;
  bbox: EvidenceBox | null;
  uncertainty: FindingUncertainty | null;
}

interface CoverageRow {
  key: string;
  label: string;
  detail: string;
  status: string;
  statusLabel: string;
}

interface Props {
  permitId: string;
  permitNumber: string;
  status: string;
  role: string;
  documents: Doc[];
  findings: Finding[];
  coverage: CoverageRow[];
  notExamined: string[];
  lastRun: string | null;
  initialFindingId: string | null;
  initialDocumentId: string | null;
}

const TONE: Record<string, "success" | "warning" | "danger" | "neutral" | "info"> = {
  checked: "success",
  issue_detected: "warning",
  insufficient_information: "info",
  not_applicable: "neutral",
  not_supported: "neutral",
  awaiting_human_verification: "warning",
};

export function ReviewWorkbench({
  permitId,
  permitNumber,
  status,
  role,
  documents,
  findings,
  coverage,
  notExamined,
  lastRun,
  initialFindingId,
  initialDocumentId,
}: Props) {
  const router = useRouter();
  const [tableWidth, setTableWidth] = React.useState(264);
  const [panelWidth, setPanelWidth] = React.useState(388);
  const [activeDocumentId, setActiveDocumentId] = React.useState<string | null>(
    initialDocumentId ?? documents.find((document) => document.versionId)?.id ?? null,
  );
  const [page, setPage] = React.useState(1);
  const [viewVersionId, setViewVersionId] = React.useState<string | null>(null);
  const [activeFindingId, setActiveFindingId] = React.useState<string | null>(initialFindingId);
  const [severityFilter, setSeverityFilter] = React.useState("all");
  const [dispositionFilter, setDispositionFilter] = React.useState("pending");
  const [panelTab, setPanelTab] = React.useState<"findings" | "coverage" | "drawing">("findings");
  const [manualHighlight, setManualHighlight] = React.useState<{
    documentId: string;
    page: number;
    box: EvidenceBox | null;
    label: string;
  } | null>(null);
  const [pages, setPages] = React.useState<{ pageNo: number; text: string }[] | null>(null);
  const [pagesLoading, setPagesLoading] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [runMessage, setRunMessage] = React.useState<string | null>(null);
  const [disposing, setDisposing] = React.useState<Finding | null>(null);
  const [disposition, setDisposition] = React.useState<ReviewerDisposition>("confirmed");
  const [reasoning, setReasoning] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const canRunReview = roleHasPermission(role, "review.run");
  const canDispose = roleHasPermission(role, "finding.disposition");
  const activeDocument = documents.find((document) => document.id === activeDocumentId) ?? null;
  const activeFinding = findings.find((finding) => finding.id === activeFindingId) ?? null;
  const effectiveVersionId =
    (activeFinding?.evidenceDocumentId === activeDocumentId ? activeFinding.evidenceVersionId : null) ??
    viewVersionId ??
    activeDocument?.versionId ??
    null;
  const showingEvidenceCopy = Boolean(
    activeFinding?.evidenceVersionId && effectiveVersionId && activeFinding.evidenceVersionId === effectiveVersionId && effectiveVersionId !== activeDocument?.versionId,
  );

  React.useEffect(() => {
    setViewVersionId(activeDocument?.versionId ?? null);
  }, [activeDocument?.id, activeDocument?.versionId]);

  React.useEffect(() => {
    if (!activeDocument?.versionId || !effectiveVersionId) return;
    let cancelled = false;
    setPages(null);
    setPagesLoading(true);
    fetch(`/api/v1/documents/${activeDocument.id}/pages?version=${effectiveVersionId}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { pages?: { pageNo: number; text: string }[] } | null) => {
        if (!cancelled && data?.pages) setPages(data.pages);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setPagesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeDocument?.id, activeDocument?.versionId, effectiveVersionId]);

  function selectFinding(finding: Finding) {
    setActiveFindingId(finding.id);
    setManualHighlight(null);
    if (finding.evidenceDocumentId) {
      setActiveDocumentId(finding.evidenceDocumentId);
      setViewVersionId(finding.evidenceVersionId ?? null);
      setPage(finding.evidencePage ?? 1);
    }
  }

  function startResize(which: "left" | "right", event: React.PointerEvent) {
    event.preventDefault();
    const startX = event.clientX;
    const startLeft = tableWidth;
    const startRight = panelWidth;
    function move(moveEvent: PointerEvent) {
      const delta = moveEvent.clientX - startX;
      if (which === "left") setTableWidth(Math.min(400, Math.max(200, startLeft + delta)));
      else setPanelWidth(Math.min(560, Math.max(320, startRight - delta)));
    }
    function up() {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  async function runReview() {
    setRunning(true);
    setRunMessage(null);
    setError(null);
    try {
      const response = await fetch(`/api/v1/permits/${permitId}/review-runs`, { method: "POST" });
      const data = (await response.json()) as { message?: string; failed?: boolean; error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The review could not be started.");
        return;
      }
      setRunMessage(data.message ?? "Review complete.");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setRunning(false);
    }
  }

  async function saveDisposition() {
    if (!disposing) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/findings/${disposing.id}/disposition`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ disposition, reasoning }),
      });
      const data = (await response.json()) as { error?: { message: string } };
      if (!response.ok) {
        setError(data.error?.message ?? "The disposition could not be saved.");
        return;
      }
      setDisposing(null);
      setReasoning("");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  const filteredFindings = findings.filter((finding) => {
    if (severityFilter !== "all" && finding.severity !== severityFilter) return false;
    if (dispositionFilter === "pending" && finding.disposition !== "pending") return false;
    if (dispositionFilter === "reviewed" && finding.disposition === "pending") return false;
    return true;
  });

  const fileUrl = activeDocument
    ? `/api/v1/documents/${activeDocument.id}/file${effectiveVersionId ? `?version=${effectiveVersionId}` : ""}`
    : "";
  const actionable = findings.filter((finding) => finding.disposition === "pending").length;

  return (
    <div className="flex h-[calc(100vh-210px)] min-h-[620px] flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" aria-hidden /> {documents.length} documents</span>
          <span className="inline-flex items-center gap-1"><Sparkles className="h-3.5 w-3.5" aria-hidden /> {findings.length} findings</span>
          <span className="text-ink-subtle">{lastRun ? `Last run ${new Date(lastRun).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "No completed run"}</span>
        </div>
        <div className="flex items-center gap-2">
          {runMessage ? <span className="text-2xs text-success">{runMessage}</span> : null}
          {canRunReview ? (
            <Button size="sm" variant="primary" onClick={() => void runReview()} loading={running}>
              <Play className="h-3.5 w-3.5" aria-hidden /> Run AI review
            </Button>
          ) : (
            <span className="text-2xs text-ink-subtle">Read-only — your role cannot start a review run.</span>
          )}
        </div>
      </div>
      {error ? <p role="alert" className="border-b border-danger/20 bg-danger-soft px-3 py-1.5 text-xs text-danger">{error}</p> : null}

      <div className="flex min-h-0 flex-1">
        <aside style={{ width: tableWidth }} className="flex shrink-0 flex-col border-r border-line">
          <div className="border-b border-line px-2.5 py-2">
            <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">Documents</p>
          </div>
          <div className="scrollbar-thin flex-1 overflow-y-auto p-1.5">
            <ul className="space-y-1">
              {documents.map((document) => (
                <li key={document.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDocumentId(document.id);
                      setPage(1);
                      setManualHighlight(null);
                    }}
                    aria-current={activeDocumentId === document.id ? "true" : undefined}
                    className={cn(
                      "w-full rounded-md border px-2 py-1.5 text-left text-xs transition-colors",
                      activeDocumentId === document.id
                        ? "border-brand/30 bg-brand-soft text-brand"
                        : "border-transparent text-ink-muted hover:bg-surface-2 hover:text-ink",
                    )}
                  >
                    <span className="block truncate font-medium">{document.name}</span>
                    <span className="mt-0.5 flex items-center justify-between gap-1 text-2xs text-ink-subtle">
                      <span className="truncate">
                        {DOCUMENT_CATEGORY_LABELS[document.category as DocumentCategory] ?? document.category} · v{document.versionNo}
                      </span>
                      <span
                        className={cn(
                          "shrink-0 rounded px-1",
                          document.processingStatus === "ready" ? "bg-success-soft text-success" : document.processingStatus === "failed" ? "bg-danger-soft text-danger" : "bg-surface-3 text-ink-muted",
                        )}
                      >
                        {document.processingStatus ?? "queued"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {activeDocument && (activeDocument.pageCount ?? 0) > 0 ? (
              <div className="mt-3 border-t border-line pt-2">
                <p className="px-1 pb-1 text-2xs font-semibold uppercase tracking-wide text-ink-subtle">Pages</p>
                <div className="grid grid-cols-4 gap-1">
                  {Array.from({ length: activeDocument.pageCount ?? 0 }, (_, index) => index + 1).map((number) => (
                    <button
                      key={number}
                      type="button"
                      onClick={() => setPage(number)}
                      aria-current={page === number ? "true" : undefined}
                      className={cn(
                        "tnum rounded border py-1 text-2xs",
                        page === number ? "border-brand bg-brand-soft text-brand" : "border-line text-ink-muted hover:bg-surface-2",
                      )}
                    >
                      {number}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {activeDocument?.extractionError ? (
              <p className="mt-2 rounded border border-warning/20 bg-warning-soft p-2 text-2xs text-warning">
                Extraction note: {activeDocument.extractionError}
              </p>
            ) : null}
            {activeDocument && activeDocument.processingStatus !== "ready" ? (
              <p className="mt-2 rounded border border-info/20 bg-info-soft p-2 text-2xs text-info">
                Extraction is {activeDocument.processingStatus ?? "queued"}. Evidence may be incomplete until it finishes.
              </p>
            ) : null}
          </div>
        </aside>

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize document list"
          onPointerDown={(event) => startResize("left", event)}
          className="w-1 cursor-col-resize bg-transparent hover:bg-brand/20"
        />

        <section className="min-w-0 flex-1">
          {activeDocument ? (
            <PdfViewer
              fileUrl={fileUrl}
              pageNumber={page}
              onPageChange={setPage}
              highlight={
                manualHighlight?.documentId === activeDocument.id && manualHighlight.page === page
                  ? manualHighlight.box
                  : activeFinding &&
                      activeFinding.evidenceDocumentId === activeDocument.id &&
                      (!activeFinding.evidenceVersionId || activeFinding.evidenceVersionId === effectiveVersionId)
                    ? activeFinding.bbox
                    : null
              }
              documentName={activeDocument.name}
              versionNo={activeDocument.versionNo}
              versionLabel={showingEvidenceCopy ? "evidence version" : `v${activeDocument.versionNo}`}
              onShowCurrentVersion={() => {
                setViewVersionId(activeDocument.versionId);
                setActiveFindingId(null);
                setManualHighlight(null);
              }}
              pages={pages}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center text-xs text-ink-subtle">
              No document is available for this application.
            </div>
          )}
        </section>

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize findings panel"
          onPointerDown={(event) => startResize("right", event)}
          className="w-1 cursor-col-resize bg-transparent hover:bg-brand/20"
        />

        <aside style={{ width: panelWidth }} className="flex shrink-0 flex-col border-l border-line">
          <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
            <button
              type="button"
              onClick={() => setPanelTab("findings")}
              aria-pressed={panelTab === "findings"}
              className={cn("rounded px-2 py-1 text-xs font-medium", panelTab === "findings" ? "bg-surface-2 text-ink" : "text-ink-subtle hover:text-ink")}
            >
              Findings {actionable > 0 ? <span className="ml-1 rounded-full bg-warning-soft px-1.5 text-2xs text-warning">{actionable}</span> : null}
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("drawing")}
              aria-pressed={panelTab === "drawing"}
              className={cn("rounded px-2 py-1 text-xs font-medium", panelTab === "drawing" ? "bg-surface-2 text-ink" : "text-ink-subtle hover:text-ink")}
            >
              Drawing
            </button>
            <button
              type="button"
              onClick={() => setPanelTab("coverage")}
              aria-pressed={panelTab === "coverage"}
              className={cn("rounded px-2 py-1 text-xs font-medium", panelTab === "coverage" ? "bg-surface-2 text-ink" : "text-ink-subtle hover:text-ink")}
            >
              Coverage
            </button>
          </div>

          {panelTab === "drawing" ? (
            <DrawingIntelligencePanel
              documentId={activeDocument?.id ?? null}
              versionId={effectiveVersionId}
              pageNumber={page}
              onSelect={(selection) => {
                setPage(selection.pageNo);
                setManualHighlight({
                  documentId: activeDocument?.id ?? "",
                  page: selection.pageNo,
                  box: selection.box,
                  label: selection.label,
                });
              }}
            />
          ) : panelTab === "findings" ? (
            <>
              <div className="flex items-center gap-1.5 border-b border-line px-2 py-1.5">
                <select
                  value={severityFilter}
                  onChange={(event) => setSeverityFilter(event.target.value)}
                  aria-label="Filter findings by severity"
                  className="h-7 rounded border border-line bg-surface px-1.5 text-2xs"
                >
                  <option value="all">All severities</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                <select
                  value={dispositionFilter}
                  onChange={(event) => setDispositionFilter(event.target.value)}
                  aria-label="Filter findings by review status"
                  className="h-7 rounded border border-line bg-surface px-1.5 text-2xs"
                >
                  <option value="pending">Pending</option>
                  <option value="reviewed">Reviewed</option>
                  <option value="all">All</option>
                </select>
              </div>
              <div className="scrollbar-thin flex-1 overflow-y-auto p-2">
                {filteredFindings.length === 0 ? (
                  <p className="px-2 py-8 text-center text-xs text-ink-subtle">
                    No findings match these filters. Run a review or change the filters.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {filteredFindings.map((finding) => (
                      <li key={finding.id}>
                        <button
                          type="button"
                          onClick={() => selectFinding(finding)}
                          className={cn(
                            "w-full rounded-md border p-2 text-left transition-colors",
                            activeFindingId === finding.id ? "border-brand/40 bg-brand-soft/50" : "border-line hover:bg-surface-2",
                          )}
                        >
                          <span className="flex flex-wrap items-center gap-1">
                            <SeverityBadge severity={finding.severity} />
                            <OutcomeBadge outcome={finding.outcome} />
                            <VerificationBadge status={finding.verificationStatus} />
                          </span>
                          <span className="mt-1 block text-xs font-medium text-ink">{finding.title}</span>
                          <span className="mt-0.5 block text-2xs text-ink-subtle">
                            {finding.citation ?? "No citation"} · {finding.disposition.replace(/_/g, " ")}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {activeFinding ? (
                <div className="scrollbar-thin max-h-[46%] overflow-y-auto border-t border-line p-3">
                  <div className="flex flex-wrap items-center gap-1">
                    <SeverityBadge severity={activeFinding.severity} />
                    <Badge tone={activeFinding.disposition === "pending" ? "warning" : "neutral"}>
                      {DISPOSITION_LABELS[activeFinding.disposition as ReviewerDisposition] ?? activeFinding.disposition}
                    </Badge>
                  </div>
                  <h3 className="mt-1.5 text-[13px] font-semibold text-ink">{activeFinding.title}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">{activeFinding.explanation}</p>

                  {activeFinding.uncertainty ? (
                    <FindingUncertaintyPanel uncertainty={activeFinding.uncertainty} />
                  ) : null}

                  {activeFinding.evidenceExcerpt ? (
                    <div className="mt-2 rounded border border-line bg-surface-2/60 p-2">
                      <p className="text-2xs font-medium uppercase tracking-wide text-ink-subtle">Document evidence · page {activeFinding.evidencePage ?? "—"}</p>
                      <p className="mt-1 text-2xs leading-relaxed text-ink">{activeFinding.evidenceExcerpt}</p>
                    </div>
                  ) : null}

                  {activeFinding.citation ? (
                    <div className="mt-2 rounded border border-brand/15 bg-brand-soft/40 p-2">
                      <p className="text-2xs font-medium uppercase tracking-wide text-brand">Applicable regulation</p>
                      <p className="mt-1 text-2xs font-semibold text-ink">{activeFinding.citation} · {activeFinding.regulationTitle}</p>
                      {activeFinding.citedText ? <p className="mt-1 line-clamp-5 text-2xs leading-relaxed text-ink-muted">{activeFinding.citedText}</p> : null}
                      {activeFinding.sourceUrl ? (
                        <a href={activeFinding.sourceUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-2xs text-brand hover:underline">
                          Source record
                        </a>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-2 rounded border border-warning/20 bg-warning-soft p-2 text-2xs text-warning">
                      This finding has no verified citation and cannot be sent to an applicant until that is resolved.
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {canDispose ? (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          setDisposing(activeFinding);
                          setDisposition("confirmed");
                          setReasoning("");
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Decide
                      </Button>
                    ) : (
                      <p className="text-2xs text-ink-subtle">Read-only — your role cannot record findings dispositions.</p>
                    )}
                    <Badge tone="neutral" size="sm"><ShieldCheck className="h-3 w-3" aria-hidden /> Human decision required</Badge>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
              <p className="text-2xs leading-relaxed text-ink-muted">
                Coverage records what the pipeline actually examined. No detected issue does not mean full regulatory
                compliance.
              </p>
              <ul className="mt-2 space-y-1.5">
                {coverage.map((row) => (
                  <li key={row.key} className="rounded border border-line p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xs font-medium text-ink">{row.label}</span>
                      <Badge tone={TONE[row.status] ?? "neutral"} size="sm">{row.statusLabel}</Badge>
                    </div>
                    <p className="mt-0.5 text-2xs text-ink-subtle">{row.detail}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 rounded border border-warning/20 bg-warning-soft/50 p-2">
                <p className="flex items-center gap-1 text-2xs font-semibold text-warning"><AlertTriangle className="h-3 w-3" aria-hidden /> Not examined</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-2xs text-warning">
                  {notExamined.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </aside>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2/40 px-3 py-1.5 text-2xs text-ink-subtle">
        <span>Permit {permitNumber} · {status.replace(/_/g, " ").toLowerCase()} · acting as {role.replace(/_/g, " ")}</span>
        <span className="inline-flex items-center gap-1">
          <Loader2 className={cn("h-3 w-3", pagesLoading ? "animate-spin" : "hidden")} aria-hidden />
          {manualHighlight
            ? `Selected ${manualHighlight.label} on page ${manualHighlight.page}.`
            : activeFinding?.bbox
              ? "Evidence region highlighted from extracted coordinates"
              : "Click a finding to jump to its evidence"}
        </span>
      </div>

      <Dialog open={Boolean(disposing)} onOpenChange={(open) => !open && setDisposing(null)}>
        <DialogContent size="sm">
          {disposing ? (
            <>
              <DialogHeader>
                <DialogTitle>Reviewer decision</DialogTitle>
                <DialogDescription>
                  Record your disposition for “{disposing.title}”. This is stored against your account and feeds the
                  evaluation dataset; it does not close the permit.
                </DialogDescription>
              </DialogHeader>
              <Field label="Disposition" htmlFor="disposition">
                <select
                  id="disposition"
                  value={disposition}
                  onChange={(event) => setDisposition(event.target.value as ReviewerDisposition)}
                  className="h-9 w-full rounded-input border border-line bg-surface px-2 text-sm"
                >
                  <option value="confirmed">Confirm — the requirement applies and is not met</option>
                  <option value="modified">Modify — applies, but the wording needs adjustment</option>
                  <option value="dismissed">Dismiss — not applicable or evidence disproves it</option>
                  <option value="additional_information_required">Request additional information</option>
                </select>
              </Field>
              <div className="mt-3">
                <Field label="Reasoning" htmlFor="reasoning" required hint="Required. This is visible in the audit trail.">
                  <Textarea
                    id="reasoning"
                    rows={4}
                    value={reasoning}
                    onChange={(event) => setReasoning(event.target.value)}
                    placeholder="Explain the basis for your decision…"
                  />
                </Field>
              </div>
              {error ? <p role="alert" className="mt-2 rounded border border-danger/20 bg-danger-soft px-2 py-1.5 text-xs text-danger">{error}</p> : null}
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setDisposing(null)} disabled={saving}>Cancel</Button>
                <Button variant="primary" onClick={() => void saveDisposition()} loading={saving} disabled={reasoning.trim().length < 5}>
                  Save decision
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
