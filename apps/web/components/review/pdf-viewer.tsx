"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
  Search,
} from "lucide-react";
import { cn } from "@civiclayer/ui";
import { rotateEvidenceBox } from "@/lib/evidence-box";

export interface EvidenceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PdfViewerProps {
  fileUrl: string;
  pageNumber: number;
  onPageChange: (page: number) => void;
  highlight: EvidenceBox | null;
  documentName: string;
  versionNo: number;
  versionLabel?: string;
  onShowCurrentVersion?: () => void;
  pages: { pageNo: number; text: string }[] | null;
}

// pdf.js is loaded lazily so the rest of the workspace does not pay for it.
type PdfModule = typeof import("pdfjs-dist");
let pdfModulePromise: Promise<PdfModule> | null = null;
async function loadPdfjs(): Promise<PdfModule> {
  if (!pdfModulePromise) {
    pdfModulePromise = import("pdfjs-dist").then((module) => {
      // The worker is served as a static asset (copied from pdfjs-dist at install
      // time) so webpack does not try to resolve an ESM external package path.
      module.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
      return module;
    });
  }
  return pdfModulePromise;
}

export function PdfViewer({
  fileUrl,
  pageNumber,
  onPageChange,
  highlight,
  documentName,
  versionNo,
  versionLabel,
  onShowCurrentVersion,
  pages,
}: PdfViewerProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = React.useState<Awaited<ReturnType<PdfModule["getDocument"]>["promise"]> | null>(null);
  const [pageCount, setPageCount] = React.useState(0);
  const [zoom, setZoom] = React.useState(1);
  const [fitWidth, setFitWidth] = React.useState(true);
  const [rotation, setRotation] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [matches, setMatches] = React.useState<{ page: number; snippet: string }[]>([]);
  const renderTaskRef = React.useRef<{ cancel: () => void } | null>(null);
  const orientedHighlight = highlight ? rotateEvidenceBox(highlight, rotation) : null;

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadPdfjs()
      .then((pdfjs) => pdfjs.getDocument({ url: fileUrl, withCredentials: true }).promise)
      .then((loaded) => {
        if (cancelled) return;
        setDoc(loaded);
        setPageCount(loaded.numPages);
        if (pageNumber > loaded.numPages) onPageChange(1);
      })
      .catch(() => {
        if (!cancelled) setError("This document could not be rendered. Download it to inspect the file.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileUrl]);

  React.useEffect(() => {
    if (!doc || !canvasRef.current) return;
    let cancelled = false;

    (async () => {
      try {
        const page = await doc.getPage(Math.min(Math.max(1, pageNumber), doc.numPages));
        if (cancelled || !canvasRef.current) return;
        const containerWidth = containerRef.current?.clientWidth ?? 800;
        const base = page.getViewport({ scale: 1, rotation });
        const scale = fitWidth ? Math.max(0.3, (containerWidth - 48) / base.width) : zoom;
        const viewport = page.getViewport({ scale, rotation });
        const canvas = canvasRef.current;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        const context = canvas.getContext("2d");
        if (!context) return;
        renderTaskRef.current?.cancel();
        const task = page.render({
          canvasContext: context,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });
        renderTaskRef.current = task;
        await task.promise.catch(() => undefined);
      } catch {
        /* render cancelled */
      }
    })();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [doc, pageNumber, zoom, fitWidth, rotation]);

  React.useEffect(() => {
    if (!search.trim() || !pages) {
      setMatches([]);
      return;
    }
    const term = search.trim().toLowerCase();
    setMatches(
      pages
        .filter((page) => page.text.toLowerCase().includes(term))
        .slice(0, 8)
        .map((page) => {
          const index = page.text.toLowerCase().indexOf(term);
          return {
            page: page.pageNo,
            snippet: `${index > 60 ? "…" : ""}${page.text.slice(Math.max(0, index - 40), index + term.length + 70).replace(/\s+/g, " ")}…`,
          };
        }),
    );
  }, [search, pages]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-line bg-surface-2/60 px-2 py-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, pageNumber - 1))}
          disabled={pageNumber <= 1}
          className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-40"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <span className="tnum text-2xs text-ink-muted">
          {pageNumber} / {pageCount || "—"}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(pageCount || 1, pageNumber + 1))}
          disabled={pageNumber >= pageCount}
          className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink disabled:opacity-40"
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <span className="mx-1 h-4 w-px bg-line" aria-hidden />
        <button type="button" onClick={() => { setFitWidth(false); setZoom((value) => Math.max(0.4, value - 0.15)); }} className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink" aria-label="Zoom out">
          <Minus className="h-3.5 w-3.5" aria-hidden />
        </button>
        <span className="tnum w-10 text-center text-2xs text-ink-subtle">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => { setFitWidth(false); setZoom((value) => Math.min(3, value + 0.15)); }} className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink" aria-label="Zoom in">
          <Plus className="h-3.5 w-3.5" aria-hidden />
        </button>
        <button type="button" onClick={() => setFitWidth(true)} className={cn("rounded px-1.5 py-1 text-2xs", fitWidth ? "bg-surface text-ink shadow-card" : "text-ink-muted hover:text-ink")} aria-pressed={fitWidth}>
          Fit width
        </button>
        <button type="button" onClick={() => setRotation((value) => (value + 90) % 360)} className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink" aria-label="Rotate page">
          <RotateCw className="h-3.5 w-3.5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => containerRef.current?.requestFullscreen?.().catch(() => undefined)}
          className="rounded p-1 text-ink-muted hover:bg-surface hover:text-ink"
          aria-label="Fullscreen"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden />
        </button>
        <a href={fileUrl} className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-1 text-2xs text-ink-muted hover:bg-surface hover:text-ink" download>
          <Download className="h-3.5 w-3.5" aria-hidden /> Download
        </a>
      </div>

      <div className="relative flex items-center gap-2 border-b border-line px-2 py-1.5">
        <Search className="h-3.5 w-3.5 text-ink-subtle" aria-hidden />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search extracted text"
          className="h-6 flex-1 rounded border border-line bg-surface px-2 text-2xs outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
          aria-label="Search extracted text in this document"
        />
        {matches.length > 0 ? <span className="text-2xs text-ink-subtle">{matches.length} page(s)</span> : null}
      </div>
      {matches.length > 0 ? (
        <ul className="max-h-28 overflow-y-auto border-b border-line bg-surface px-2 py-1">
          {matches.map((match) => (
            <li key={match.page}>
              <button
                type="button"
                onClick={() => onPageChange(match.page)}
                className="w-full truncate rounded px-1 py-1 text-left text-2xs text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                <span className="font-medium">p.{match.page}</span> {match.snippet}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div ref={containerRef} className="scrollbar-thin relative flex min-h-0 flex-1 justify-center overflow-auto bg-[#eef1f5] p-4">
        {loading ? (
          <div className="flex items-center gap-2 text-xs text-ink-subtle">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Rendering document…
          </div>
        ) : error ? (
          <div className="max-w-sm self-center rounded-card border border-line bg-surface p-4 text-center text-xs text-ink-muted">
            <p className="font-medium text-ink">Preview unavailable</p>
            <p className="mt-1">{error}</p>
            <a href={fileUrl} className="mt-2 inline-block text-brand hover:underline">Download the file</a>
          </div>
        ) : null}
        <div className={cn("relative self-start", loading || error ? "hidden" : "block")}>
          <canvas ref={canvasRef} className="rounded-sm bg-white shadow-raised" aria-label={`${documentName} version ${versionNo}, page ${pageNumber}`} role="img" />
          {orientedHighlight ? (
            <div
              data-evidence-highlight="true"
              data-page-rotation={rotation}
              className="pointer-events-none absolute border-2 border-warning bg-warning/20 shadow-[0_0_0_9999px_rgba(15,23,42,0.06)]"
              style={{
                left: `${orientedHighlight.x * 100}%`,
                top: `${orientedHighlight.y * 100}%`,
                width: `${orientedHighlight.width * 100}%`,
                height: `${orientedHighlight.height * 100}%`,
              }}
              aria-hidden
            />
          ) : null}
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-2 border-t border-line px-2 py-1 text-2xs text-ink-subtle">
        <span>
          {documentName} · {versionLabel ?? `v${versionNo}`} · rendered locally with PDF.js. Evidence boxes come from
          extracted text positions; no coordinates are invented.
        </span>
        {versionLabel === "evidence version" && onShowCurrentVersion ? (
          <button type="button" onClick={onShowCurrentVersion} className="text-brand hover:underline">
            Return to current version
          </button>
        ) : null}
      </p>
    </div>
  );
}
