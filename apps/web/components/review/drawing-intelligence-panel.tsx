"use client";

import * as React from "react";
import {
  AlertTriangle,
  ChevronRight,
  FileText,
  Layers,
  Link2,
  Loader2,
  Ruler,
  ScanText,
} from "lucide-react";
import { Badge, Button, cn } from "@civiclayer/ui";
import type {
  DrawingBox,
  DrawingDocument,
  DrawingExtractionMethod,
  DrawingMeasurement,
  DrawingReference,
  DrawingSheet,
} from "@civiclayer/document-intelligence";

const METHOD_LABELS: Record<DrawingExtractionMethod, string> = {
  native_text: "Native text",
  ocr_text: "OCR text",
  vector: "Vector",
  vision: "Vision",
  hybrid: "Mixed sources",
};

const TITLE_SOURCE_LABELS: Record<DrawingSheet["titleSource"], string> = {
  title_block: "Title block",
  index_inferred: "Drawing index (inferred)",
  none: "Not found",
};

const REFERENCE_LABELS: Record<DrawingReference["kind"], string> = {
  sheet: "Sheet",
  detail: "Detail",
  section: "Section",
  elevation: "Elevation",
  plan: "Plan",
  callout: "Callout",
};

interface DrawingIntelligencePanelProps {
  documentId: string | null;
  versionId: string | null;
  pageNumber: number;
  onSelect: (input: { pageNo: number; box: DrawingBox | null; label: string }) => void;
}

function Stat({ label, value, attention }: { label: string; value: number | string; attention?: boolean }) {
  return (
    <div className="rounded border border-line px-2 py-1.5">
      <dt className="text-[10px] uppercase tracking-wide text-ink-subtle">{label}</dt>
      <dd className={cn("tnum mt-0.5 text-sm font-semibold", attention ? "text-warning" : "text-ink")}>{value}</dd>
    </div>
  );
}

function WarningList({ warnings }: { warnings: { code: string; message: string }[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {warnings.map((warning) => (
        <li
          key={`${warning.code}-${warning.message}`}
          className="flex items-start gap-1.5 rounded border border-warning/25 bg-warning-soft/40 px-2 py-1.5 text-2xs text-ink"
        >
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-warning" aria-hidden />
          <span>{warning.message}</span>
        </li>
      ))}
    </ul>
  );
}

function MeasurementItem({
  measurement,
  selected,
  onSelect,
}: {
  measurement: DrawingMeasurement;
  selected: boolean;
  onSelect: () => void;
}) {
  const label = measurement.label ?? "Unlabelled dimension";
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Show ${measurement.display} on page ${measurement.pageNo}${measurement.label ? ` — ${measurement.label}` : ""}`}
        aria-pressed={selected}
        className={cn(
          "w-full rounded border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
          selected ? "border-brand/40 bg-brand-soft/40" : "border-line hover:bg-surface-2",
        )}
      >
        <span className="flex flex-wrap items-center justify-between gap-1">
          <span className="text-2xs font-medium text-ink">{label}</span>
          <span className="flex items-center gap-1">
            {measurement.contradiction ? (
              <Badge tone="warning" size="sm">
                Values disagree
              </Badge>
            ) : null}
            {measurement.method !== "native_text" ? (
              <Badge tone="neutral" size="sm">
                {METHOD_LABELS[measurement.method]}
              </Badge>
            ) : null}
          </span>
        </span>
        <span className="mt-0.5 block text-xs text-ink">
          {measurement.raw}
          {measurement.raw !== measurement.display ? (
            <span className="text-ink-subtle"> → {measurement.display}</span>
          ) : null}
        </span>
        {measurement.alternates.length > 0 ? (
          <span className="mt-0.5 block text-2xs text-ink-subtle">
            Also stated: {measurement.alternates.map((alternate) => alternate.display).join(", ")}
          </span>
        ) : null}
        {measurement.notes.length > 0 ? (
          <span className="mt-0.5 block text-2xs text-ink-subtle">{measurement.notes[0]}</span>
        ) : null}
        {measurement.box ? null : <span className="mt-0.5 block text-2xs text-ink-subtle">No located text region.</span>}
      </button>
    </li>
  );
}

function ReferenceItem({
  reference,
  onSelect,
}: {
  reference: DrawingReference;
  onSelect: () => void;
}) {
  const body = (
    <>
      <span className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-2xs font-medium text-ink">
          {REFERENCE_LABELS[reference.kind]} · {reference.targetSheetNumber}
        </span>
        <Badge tone={reference.resolved ? "neutral" : "warning"} size="sm">
          {reference.resolved ? `Page ${reference.targetPageNo}` : "Not in this document"}
        </Badge>
      </span>
      <span className="mt-0.5 block text-2xs text-ink-muted">{reference.raw}</span>
      {reference.targetSheetTitle ? (
        <span className="mt-0.5 block text-2xs text-ink-subtle">{reference.targetSheetTitle}</span>
      ) : null}
    </>
  );

  if (!reference.resolved || reference.targetPageNo === null) {
    return (
      <li className="rounded border border-warning/25 bg-warning-soft/30 px-2 py-1.5 text-left text-2xs">
        {body}
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Open referenced sheet ${reference.targetSheetNumber} on page ${reference.targetPageNo}`}
        className="flex w-full items-center gap-1 rounded border border-line px-2 py-1.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
      >
        <span className="min-w-0 flex-1">{body}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
      </button>
    </li>
  );
}

/**
 * Review-side projection of the explicit drawing model.
 *
 * The panel is read-only. Selecting an item only moves the viewer or highlights
 * a stored text region; it changes no record and makes no decision.
 */
export function DrawingIntelligencePanel({ documentId, versionId, pageNumber, onSelect }: DrawingIntelligencePanelProps) {
  const [model, setModel] = React.useState<DrawingDocument | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [announcement, setAnnouncement] = React.useState<string | null>(null);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!documentId || !versionId) {
      setModel(null);
      setLoading(false);
      setError(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setModel(null);
    setSelectedId(null);
    setAnnouncement(null);

    fetch(`/api/v1/documents/${documentId}/drawing?version=${encodeURIComponent(versionId)}`)
      .then(async (response) => {
        const body = (await response.json().catch(() => null)) as
          | DrawingDocument
          | { error?: { message?: string } }
          | null;
        if (!response.ok) {
          const message = body && "error" in body ? body.error?.message : null;
          throw new Error(message ?? "The drawing model could not be loaded.");
        }
        return body as DrawingDocument;
      })
      .then((data) => {
        if (!cancelled) setModel(data);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "The drawing model could not be loaded.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [documentId, versionId, reloadKey]);

  const sheet = model?.sheets.find((candidate) => candidate.pageNo === pageNumber) ?? null;
  const documentWarnings = model?.warnings.filter((warning) => warning.pageNo === null) ?? [];
  const indexEntries = model?.indexEntries.filter((entry) => entry.pageNo === pageNumber) ?? [];

  function select(input: { pageNo: number; box: DrawingBox | null; label: string; id?: string }) {
    onSelect({ pageNo: input.pageNo, box: input.box, label: input.label });
    if (input.id) setSelectedId(input.id);
    setAnnouncement(`Selected ${input.label} on page ${input.pageNo}.`);
  }

  return (
    <div role="region" aria-label="Drawing intelligence" className="scrollbar-thin flex-1 overflow-y-auto p-2.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Ruler className="h-3.5 w-3.5 text-ink-subtle" aria-hidden /> Drawing intelligence
          </p>
          <p className="mt-0.5 text-2xs text-ink-subtle">Explicit text only. A person must verify every value.</p>
        </div>
        {loading ? <Loader2 className="mt-0.5 h-3.5 w-3.5 animate-spin text-ink-subtle" aria-label="Loading drawing model" /> : null}
      </div>

      {!documentId || !versionId ? (
        <p className="mt-4 rounded border border-dashed border-line p-3 text-xs text-ink-subtle">
          Open a processed document to read its sheets and explicit dimensions.
        </p>
      ) : null}

      {loading ? (
        <p role="status" className="mt-4 flex items-center gap-2 rounded border border-line px-2 py-3 text-xs text-ink-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Reading the stored text layer…
        </p>
      ) : null}

      {error ? (
        <div role="alert" className="mt-3 rounded border border-danger/25 bg-danger-soft/30 p-2.5 text-xs text-ink">
          <p className="font-medium">The drawing model could not be loaded.</p>
          <p className="mt-0.5 text-ink-muted">{error}</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => setReloadKey((key) => key + 1)}>
            Try again
          </Button>
        </div>
      ) : null}

      {model && !loading ? (
        <div className="mt-3 space-y-3">
          <dl className="grid grid-cols-2 gap-1.5">
            <Stat label="Sheets identified" value={`${model.stats.sheetsIdentified}/${model.stats.pages}`} />
            <Stat label="Explicit dimensions" value={model.stats.measurements} />
            <Stat
              label="Sheet references"
              value={model.stats.references}
              attention={model.stats.unresolvedReferences > 0}
            />
            <Stat label="Index entries" value={model.stats.indexEntries} />
            <Stat label="Ratio/slope lines ignored" value={model.stats.ignoredRatioLines} />
            <Stat label="Bearing lines ignored" value={model.stats.ignoredBearingLines} />
          </dl>

          <WarningList warnings={documentWarnings} />

          {model.stats.pages === 0 ? (
            <p className="rounded border border-dashed border-line p-3 text-xs text-ink-subtle">
              This document has no extracted pages. No sheet content was inferred.
            </p>
          ) : null}

          {sheet ? (
            <section aria-labelledby="drawing-sheet-identity" className="rounded border border-line p-2">
              <h3 id="drawing-sheet-identity" className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">
                Current sheet · page {sheet.pageNo}
              </h3>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge tone={sheet.sheetNumber ? "info" : "warning"} size="sm">
                  {sheet.sheetNumber ? `Sheet ${sheet.sheetNumber}` : "Sheet number not found"}
                </Badge>
                <span className="text-xs font-medium text-ink">{sheet.title ?? "No title found"}</span>
              </div>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-2xs text-ink-subtle">
                <span className="inline-flex items-center gap-1">
                  <FileText className="h-3 w-3" aria-hidden /> {TITLE_SOURCE_LABELS[sheet.titleSource]}
                </span>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1">
                  <ScanText className="h-3 w-3" aria-hidden />
                  {sheet.hasTextLayer ? "Native text layer" : "No native text layer"}
                </span>
              </p>
              <WarningList warnings={sheet.warnings} />
            </section>
          ) : model.stats.pages > 0 ? (
            <p className="rounded border border-dashed border-line p-2 text-2xs text-ink-subtle">
              Page {pageNumber} is outside this document.
            </p>
          ) : null}

          {indexEntries.length > 0 ? (
            <details className="rounded border border-line p-2">
              <summary className="cursor-pointer text-2xs font-semibold uppercase tracking-wide text-ink-subtle">
                Drawing index on this page ({indexEntries.length})
              </summary>
              <ul className="mt-1.5 space-y-1">
                {indexEntries.map((entry) => {
                  const target = model.sheets.find((candidate) => candidate.sheetKey === entry.sheetKey);
                  return (
                    <li key={entry.id}>
                      {target ? (
                        <button
                          type="button"
                          onClick={() =>
                            select({
                              pageNo: target.pageNo,
                              box: null,
                              label: `sheet ${entry.sheetNumber}`,
                              id: entry.id,
                            })
                          }
                          className="flex w-full items-center gap-1 rounded px-1.5 py-1 text-left text-2xs text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                        >
                          <Layers className="h-3 w-3 shrink-0 text-ink-subtle" aria-hidden />
                          <span className="font-medium">{entry.sheetNumber}</span>
                          <span className="min-w-0 flex-1 truncate text-ink-muted">{entry.title}</span>
                          <span className="shrink-0 text-ink-subtle">p.{target.pageNo}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-1 rounded px-1.5 py-1 text-2xs text-warning">
                          <Layers className="h-3 w-3 shrink-0" aria-hidden />
                          <span className="font-medium">{entry.sheetNumber}</span>
                          <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                          <span className="shrink-0">Not in this document</span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </details>
          ) : null}

          <section aria-labelledby="drawing-dimensions">
            <h3 id="drawing-dimensions" className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">
              Explicit length dimensions ({sheet?.measurements.length ?? 0})
            </h3>
            {sheet && sheet.measurements.length > 0 ? (
              <ul className="mt-1.5 space-y-1">
                {sheet.measurements.map((measurement) => (
                  <MeasurementItem
                    key={measurement.id}
                    measurement={measurement}
                    selected={selectedId === measurement.id}
                    onSelect={() =>
                      select({
                        pageNo: measurement.pageNo,
                        box: measurement.box,
                        label: `dimension ${measurement.display}${measurement.label ? ` (${measurement.label})` : ""}`,
                        id: measurement.id,
                      })
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 rounded border border-dashed border-line p-2 text-2xs text-ink-subtle">
                No explicit length dimensions on this page. Bare numbers and scale ratios are not converted.
              </p>
            )}
          </section>

          {sheet && sheet.rejectedMeasurements.length > 0 ? (
            <details className="rounded border border-line p-2">
              <summary className="cursor-pointer text-2xs font-semibold uppercase tracking-wide text-ink-subtle">
                Not accepted as dimensions ({sheet.rejectedMeasurements.length})
              </summary>
              <ul className="mt-1.5 space-y-1.5">
                {sheet.rejectedMeasurements.map((rejected) => (
                  <li key={rejected.id} className="rounded bg-surface-2/60 px-2 py-1.5 text-2xs">
                    <p className="font-medium text-ink">{rejected.raw}</p>
                    <p className="mt-0.5 text-ink-muted">{rejected.reason}</p>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <section aria-labelledby="drawing-references">
            <h3 id="drawing-references" className="flex items-center gap-1 text-2xs font-semibold uppercase tracking-wide text-ink-subtle">
              <Link2 className="h-3 w-3" aria-hidden /> Sheet references ({sheet?.references.length ?? 0})
            </h3>
            {sheet && sheet.references.length > 0 ? (
              <ul className="mt-1.5 space-y-1">
                {sheet.references.map((reference) => (
                  <ReferenceItem
                    key={reference.id}
                    reference={reference}
                    onSelect={() =>
                      select({
                        pageNo: reference.targetPageNo ?? reference.pageNo,
                        box: null,
                        label: `referenced sheet ${reference.targetSheetNumber}`,
                        id: reference.id,
                      })
                    }
                  />
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 rounded border border-dashed border-line p-2 text-2xs text-ink-subtle">
                No explicit sheet reference on this page.
              </p>
            )}
          </section>

          <p className="rounded border border-line bg-surface-2/50 px-2 py-1.5 text-[10px] leading-relaxed text-ink-muted">
            {model.disclaimer}
          </p>

          {announcement ? (
            <p role="status" aria-live="polite" className="rounded border border-brand/20 bg-brand-soft/30 px-2 py-1.5 text-2xs text-ink">
              {announcement}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
