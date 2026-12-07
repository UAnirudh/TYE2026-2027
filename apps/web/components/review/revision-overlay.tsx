"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { TextBox } from "@/lib/revision-compare";

type PdfModule = typeof import("pdfjs-dist");
let pdfPromise: Promise<PdfModule> | null = null;
function loadPdfjs(): Promise<PdfModule> {
  if (!pdfPromise) {
    pdfPromise = import("pdfjs-dist").then((module) => {
      module.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
      return module;
    });
  }
  return pdfPromise;
}

interface ChangeBox {
  page: number;
  box: TextBox;
  kind: "added" | "removed";
}

export function RevisionOverlay({
  fromUrl,
  toUrl,
  fromLabel,
  toLabel,
  fromPageCount,
  toPageCount,
  changes,
}: {
  fromUrl: string;
  toUrl: string;
  fromLabel: string;
  toLabel: string;
  fromPageCount: number;
  toPageCount: number;
  changes: ChangeBox[];
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const baseRef = React.useRef<HTMLCanvasElement>(null);
  const overlayRef = React.useRef<HTMLCanvasElement>(null);
  const [page, setPage] = React.useState(1);
  const [opacity, setOpacity] = React.useState(0.5);
  const [showBoxes, setShowBoxes] = React.useState(true);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const docsRef = React.useRef<{ from: Awaited<ReturnType<PdfModule["getDocument"]>["promise"]>; to: Awaited<ReturnType<PdfModule["getDocument"]>["promise"]> } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      loadPdfjs(),
      loadPdfjs().then((pdfjs) => pdfjs.getDocument({ url: fromUrl, withCredentials: true }).promise),
      loadPdfjs().then((pdfjs) => pdfjs.getDocument({ url: toUrl, withCredentials: true }).promise),
    ])
      .then(([, from, to]) => {
        if (cancelled) return;
        docsRef.current = { from, to };
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("One of the revisions could not be rendered. Use the side-by-side text view instead.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fromUrl, toUrl]);

  React.useEffect(() => {
    const docs = docsRef.current;
    if (!docs || loading) return;
    let cancelled = false;
    (async () => {
      try {
        const containerWidth = containerRef.current?.clientWidth ?? 900;
        let width = 0;
        const rendered = await Promise.all(
          [
            { doc: docs.from, canvas: baseRef.current, page: Math.min(page, docs.from.numPages) },
            { doc: docs.to, canvas: overlayRef.current, page: Math.min(page, docs.to.numPages) },
          ].map(async ({ doc, canvas, page: targetPage }) => {
            if (!canvas) return null;
            const pdfPage = await doc.getPage(targetPage);
            const base = pdfPage.getViewport({ scale: 1 });
            const scale = Math.max(0.4, Math.min(2.5, (containerWidth - 40) / base.width));
            const viewport = pdfPage.getViewport({ scale });
            width = Math.max(width, viewport.width);
            const ratio = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(viewport.width * ratio);
            canvas.height = Math.floor(viewport.height * ratio);
            canvas.style.width = `${Math.floor(viewport.width)}px`;
            canvas.style.height = `${Math.floor(viewport.height)}px`;
            const context = canvas.getContext("2d");
            if (!context) return null;
            await pdfPage.render({ canvasContext: context, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined }).promise.catch(() => undefined);
            return { width: viewport.width, height: viewport.height };
          }),
        );
        if (cancelled) return;
        const base = rendered[0];
        if (base) {
          const wrapper = containerRef.current?.querySelector<HTMLDivElement>("[data-canvas-wrapper]");
          if (wrapper) {
            wrapper.style.width = `${Math.floor(base.width)}px`;
            wrapper.style.height = `${Math.floor(base.height)}px`;
          }
        }
      } catch {
        /* cancelled render */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, loading]);

  const pageBoxes = changes.filter((change) => change.page === page);
  const totalPages = Math.max(fromPageCount, toPageCount, 1);

  return (
    <div className="rounded-card border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 text-xs">
        <button type="button" className="rounded p-1 text-ink-muted hover:bg-surface-2 disabled:opacity-40" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <span className="tnum text-2xs text-ink-muted">Page {page} / {totalPages}</span>
        <button type="button" className="rounded p-1 text-ink-muted hover:bg-surface-2 disabled:opacity-40" onClick={() => setPage((value) => Math.min(totalPages, value + 1))} disabled={page >= totalPages} aria-label="Next page">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <label className="ml-2 flex items-center gap-1.5 text-2xs text-ink-muted">
          {fromLabel} <input type="range" min={0} max={100} value={Math.round((1 - opacity) * 100)} onChange={(event) => setOpacity(1 - Number(event.target.value) / 100)} aria-label="Overlay opacity" /> {toLabel}
        </label>
        <label className="flex items-center gap-1 text-2xs text-ink-muted">
          <input type="checkbox" checked={showBoxes} onChange={(event) => setShowBoxes(event.target.checked)} /> Highlight changed text
        </label>
        <span className="ml-auto text-2xs text-ink-subtle">Overlay is a visual comparison of page renders; geometry differences are not measured.</span>
      </div>
      <div ref={containerRef} className="relative flex min-h-[420px] justify-center overflow-auto bg-[#eef1f5] p-4">
        {loading ? <div className="flex items-center gap-2 self-center text-xs text-ink-subtle"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Rendering revisions…</div> : null}
        {error ? <p className="max-w-sm self-center rounded border border-line bg-surface p-3 text-center text-xs text-ink-muted">{error}</p> : null}
        <div data-canvas-wrapper className={loading || error ? "hidden" : "relative self-start"}>
          <canvas ref={baseRef} className="absolute left-0 top-0 bg-white shadow-raised" aria-label={`${fromLabel} page ${page}`} />
          <canvas ref={overlayRef} className="absolute left-0 top-0 bg-white shadow-raised" style={{ opacity }} aria-label={`${toLabel} page ${page} overlaid at ${Math.round(opacity * 100)}% opacity`} />
          {showBoxes
            ? pageBoxes.map((change, index) => (
                <span
                  key={`${change.kind}-${index}`}
                  className={change.kind === "added" ? "pointer-events-none absolute border-2 border-success/80 bg-success/10" : "pointer-events-none absolute border-2 border-danger/70 bg-danger/10"}
                  style={{
                    left: `${change.box.x * 100}%`,
                    top: `${change.box.y * 100}%`,
                    width: `${change.box.width * 100}%`,
                    height: `${change.box.height * 100}%`,
                  }}
                  aria-hidden
                />
              ))
            : null}
        </div>
      </div>
    </div>
  );
}
