import { estimateTextWidth } from "@civiclayer/document-intelligence";

/**
 * A tiny PDF writer for synthetic demonstration drawings.
 *
 * It emits uncompressed content streams with Helvetica text and vector lines so
 * the text layer is reliable for extraction and the browser can render it with
 * PDF.js. The drawings are original geometry, not reproductions of any real
 * plan set.
 */

interface TextItem {
  kind: "text";
  text: string;
  x: number;
  y: number;
  size?: number;
  bold?: boolean;
  color?: [number, number, number];
}

interface LineItem {
  kind: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
  color?: [number, number, number];
  dash?: boolean;
}

interface RectItem {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  stroke?: boolean;
  fill?: boolean;
  lineWidth?: number;
  color?: [number, number, number];
}

type Item = TextItem | LineItem | RectItem;

export class PdfBuilder {
  private pages: Item[][] = [];
  private current: Item[] = [];
  private width = 612;
  private height = 792;

  constructor(width = 612, height = 792) {
    this.width = width;
    this.height = height;
  }

  newPage(): void {
    if (this.current.length > 0) this.pages.push(this.current);
    this.current = [];
  }

  text(text: string, x: number, y: number, options: { size?: number; bold?: boolean; color?: [number, number, number] } = {}) {
    this.current.push({ kind: "text", text, x, y, ...options });
    return this;
  }

  line(x1: number, y1: number, x2: number, y2: number, options: Omit<LineItem, "kind" | "x1" | "y1" | "x2" | "y2"> = {}) {
    this.current.push({ kind: "line", x1, y1, x2, y2, ...options });
    return this;
  }

  rect(x: number, y: number, width: number, height: number, options: Omit<RectItem, "kind" | "x" | "y" | "width" | "height"> = {}) {
    this.current.push({ kind: "rect", x, y, width, height, ...options });
    return this;
  }

  /** Dimension string with a leader line, drawn in the plan's top-left coordinate space. */
  dimension(x1: number, y1: number, x2: number, y2: number, label: string) {
    this.line(x1, y1, x2, y2, { width: 0.6, dash: true });
    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    this.text(label, midX - estimateTextWidth(label, 7) / 2, midY - 3, { size: 7 });
    return this;
  }

  toBuffer(title: string): Buffer {
    if (this.current.length > 0) this.pages.push(this.current);
    this.current = [];

    const objects: string[] = [];
    const pageObjectNumbers: number[] = [];
    // Object numbering: 1 catalog, 2 pages, 3-4 fonts, then page/content pairs.
    const firstPageObject = 5;
    this.pages.forEach((_, index) => {
      pageObjectNumbers.push(firstPageObject + index * 2);
    });

    objects.push("<< /Type /Catalog /Pages 2 0 R >>");
    objects.push(
      `<< /Type /Pages /Kids [${pageObjectNumbers.map((num) => `${num} 0 R`).join(" ")}] /Count ${this.pages.length} >>`,
    );
    objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

    this.pages.forEach((items, index) => {
      const contentNumber = firstPageObject + index * 2 + 1;
      objects.push(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.width} ${this.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNumber} 0 R >>`,
      );
      const stream = renderPage(items, this.height);
      objects.push(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    });

    let pdf = "%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n";
    const offsets: number[] = [];
    objects.forEach((body, index) => {
      offsets.push(Buffer.byteLength(pdf, "latin1"));
      pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xrefOffset = Buffer.byteLength(pdf, "latin1");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const offset of offsets) {
      pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info << /Title (${escapeText(title)}) /Producer (CivicLayer synthetic drawing generator) >> >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    return Buffer.from(pdf, "latin1");
  }
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7e]/g, "?");
}

function renderPage(items: Item[], pageHeight: number): string {
  const ops: string[] = ["0.5 w", "0 0 0 RG", "0 0 0 rg"];
  for (const item of items) {
    if (item.kind === "text") {
      const [r, g, b] = item.color ?? [0, 0, 0];
      const font = item.bold ? "/F2" : "/F1";
      const y = pageHeight - item.y;
      ops.push(
        `BT ${r} ${g} ${b} rg ${font} ${item.size ?? 9} Tf 1 0 0 1 ${item.x.toFixed(2)} ${y.toFixed(2)} Tm (${escapeText(item.text)}) Tj ET`,
      );
    } else if (item.kind === "line") {
      const [r, g, b] = item.color ?? [0, 0, 0];
      ops.push(
        `q ${r} ${g} ${b} RG ${(item.width ?? 1).toFixed(2)} w ${item.dash ? "[3 3] 0 d" : "[] 0 d"} ${item.x1.toFixed(2)} ${(pageHeight - item.y1).toFixed(2)} m ${item.x2.toFixed(2)} ${(pageHeight - item.y2).toFixed(2)} l S Q`,
      );
    } else {
      const [r, g, b] = item.color ?? [0.1, 0.1, 0.1];
      const y = pageHeight - item.y - item.height;
      ops.push(
        `q ${r} ${g} ${b} ${item.fill ? "rg" : "RG"} ${(item.lineWidth ?? 1).toFixed(2)} w ${item.x.toFixed(2)} ${y.toFixed(2)} ${item.width.toFixed(2)} ${item.height.toFixed(2)} re ${item.fill ? "f" : "S"} Q`,
      );
    }
  }
  return ops.join("\n");
}
