export interface RegulationSectionInput {
  regulationId: string;
  codeRef: string;
  title: string;
  sectionId: string;
  sectionNo: string;
  heading: string;
  text: string;
  authorityLevel: string;
  sourceUrl: string | null;
  effectiveFrom: string | null;
  version: number;
  status: string;
}

export interface TextChunk {
  heading: string;
  text: string;
  tokenCount: number;
}

const MAX_CHARS = 1100;
const OVERLAP_CHARS = 120;

/** Split on paragraph boundaries, then sentences, preserving section headings. */
export function chunkSection(section: RegulationSectionInput): TextChunk[] {
  const paragraphs = section.text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: TextChunk[] = [];
  let buffer = "";

  const flush = () => {
    const text = buffer.trim();
    if (!text) return;
    chunks.push({
      heading: `${section.codeRef} ${section.sectionNo} — ${section.heading}`.trim(),
      text,
      tokenCount: Math.ceil(text.split(/\s+/).length * 1.35),
    });
    buffer = text.slice(Math.max(0, text.length - OVERLAP_CHARS));
  };

  for (const paragraph of paragraphs) {
    if (buffer.length + paragraph.length + 2 <= MAX_CHARS) {
      buffer = buffer ? `${buffer}\n\n${paragraph}` : paragraph;
      continue;
    }
    if (buffer) flush();
    if (paragraph.length <= MAX_CHARS) {
      buffer = paragraph;
      continue;
    }
    const sentences = paragraph.match(/[^.!?]+[.!?]+|\S+$/g) ?? [paragraph];
    for (const sentence of sentences) {
      if (buffer.length + sentence.length + 1 > MAX_CHARS) flush();
      buffer = buffer ? `${buffer} ${sentence.trim()}` : sentence.trim();
    }
  }
  flush();
  return chunks.filter((chunk) => chunk.text.length > 20);
}
