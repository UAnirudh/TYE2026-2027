import { all, one, parseJson, run, uid } from "@civiclayer/database";
import { chunkSection, type RegulationSectionInput } from "./chunk";
import { cosineSimilarity, embedText, LOCAL_EMBEDDING_MODEL } from "./embeddings";
import { normalise } from "../pdf/evidence";

export interface KnowledgeCitation {
  chunkId: string;
  regulationId: string;
  sectionId: string;
  codeRef: string;
  sectionNo: string;
  heading: string;
  text: string;
  authorityLevel: string;
  sourceUrl: string | null;
  effectiveFrom: string | null;
  regulationStatus: string;
  version: number;
  score: number;
  keywordRank: number | null;
  vectorRank: number | null;
}

interface ChunkRow {
  id: string;
  heading: string;
  text: string;
  embedding_json: string | null;
  regulation_id: string;
  section_id: string;
  code_ref: string;
  section_no: string;
  source_url: string | null;
  authority_level: string;
  effective_from: string | null;
  status: string;
  version: number;
}

/** Ingest a regulation section: chunk, embed, index for keyword and vector search. */
export function indexRegulationSection(section: RegulationSectionInput): { chunks: number } {
  // Remove the keyword index rows first: after deleting the chunks the subquery
  // would no longer find them and the FTS table would keep orphaned rows.
  run("DELETE FROM knowledge_fts WHERE chunk_id IN (SELECT id FROM knowledge_chunks WHERE section_id = ?)", [
    section.sectionId,
  ]);
  run("DELETE FROM knowledge_chunks WHERE section_id = ?", [section.sectionId]);
  const chunks = chunkSection(section);
  for (const chunk of chunks) {
    const id = uid("chunk");
    const embedding = embedText(`${chunk.heading}\n${chunk.text}`);
    run(
      `INSERT INTO knowledge_chunks (id, municipality_id, source_id, regulation_id, section_id, heading, text, token_count, embedding_json, embedding_model, created_at)
       VALUES (?, (SELECT municipality_id FROM regulations WHERE id = ?), NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        section.regulationId,
        section.regulationId,
        section.sectionId,
        chunk.heading,
        chunk.text,
        chunk.tokenCount,
        JSON.stringify(embedding),
        LOCAL_EMBEDDING_MODEL,
        new Date().toISOString(),
      ],
    );
    run("INSERT INTO knowledge_fts (chunk_id, heading, text) VALUES (?, ?, ?)", [id, chunk.heading, chunk.text]);
  }
  return { chunks: chunks.length };
}

function ftsQuery(question: string): string {
  const tokens = normalise(question)
    .split(" ")
    .filter((token) => token.length > 2)
    .slice(0, 12);
  if (tokens.length === 0) return "";
  return tokens.map((token) => `"${token.replace(/"/g, "")}"`).join(" OR ");
}

export interface SearchOptions {
  municipalityId: string;
  limit?: number;
  includeDraft?: boolean;
  asOf?: string;
  regulationId?: string;
}

/**
 * Hybrid search: BM25 keyword results and vector similarity are fused with
 * reciprocal rank fusion, then filtered by tenant and regulation status.
 */
export function searchKnowledge(question: string, options: SearchOptions): KnowledgeCitation[] {
  const limit = options.limit ?? 6;
  const query = ftsQuery(question);
  const keywordRanks = new Map<string, number>();

  if (query) {
    try {
      const rows = all<{ chunk_id: string; rank: number }>(
        `SELECT chunk_id, bm25(knowledge_fts) AS rank FROM knowledge_fts WHERE knowledge_fts MATCH ? ORDER BY rank LIMIT 40`,
        [query],
      );
      rows.forEach((row, index) => keywordRanks.set(row.chunk_id, index + 1));
    } catch {
      // A malformed MATCH expression should degrade to vector-only search.
    }
  }

  const statusFilter = options.includeDraft
    ? "1 = 1"
    : "r.status = 'approved'";
  const rows = all<ChunkRow>(
    `SELECT c.id, c.heading, c.text, c.embedding_json, c.regulation_id, c.section_id,
            r.code_ref, s.section_no, r.source_url, r.authority_level, r.effective_from, r.status, r.version
     FROM knowledge_chunks c
     JOIN regulations r ON r.id = c.regulation_id
     JOIN regulation_sections s ON s.id = c.section_id
     WHERE r.municipality_id = ? AND ${statusFilter}
       ${options.regulationId ? "AND r.id = ?" : ""}`,
    options.regulationId
      ? [options.municipalityId, options.regulationId]
      : [options.municipalityId],
  );

  const asOf = options.asOf ?? new Date().toISOString().slice(0, 10);
  const eligible = rows.filter((row) => !row.effective_from || row.effective_from <= asOf);
  const queryVector = embedText(question);
  const scored = eligible
    .map((row) => {
      const embedding = parseJson<number[]>(row.embedding_json, []);
      const similarity = embedding.length ? cosineSimilarity(queryVector, embedding) : 0;
      return { row, similarity };
    })
    .sort((a, b) => b.similarity - a.similarity);

  const vectorRanks = new Map<string, number>();
  scored.forEach((entry, index) => {
    if (entry.similarity > 0.02) vectorRanks.set(entry.row.id, index + 1);
  });

  const k = 60;
  const fused = scored
    .map(({ row, similarity }) => {
      const keywordRank = keywordRanks.get(row.id) ?? null;
      const vectorRank = vectorRanks.get(row.id) ?? null;
      const keywordScore = keywordRank ? 1 / (k + keywordRank) : 0;
      const vectorScore = vectorRank ? 1 / (k + vectorRank) : 0;
      const score = keywordScore * 1.15 + vectorScore + similarity * 0.25;
      return { row, score, keywordRank, vectorRank, similarity };
    })
    .filter((entry) => entry.keywordRank !== null || entry.similarity > 0.08)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return fused.map(({ row, score, keywordRank, vectorRank }) => ({
    chunkId: row.id,
    regulationId: row.regulation_id,
    sectionId: row.section_id,
    codeRef: row.code_ref,
    sectionNo: row.section_no,
    heading: row.heading,
    text: row.text,
    authorityLevel: row.authority_level,
    sourceUrl: row.source_url,
    effectiveFrom: row.effective_from,
    regulationStatus: row.status,
    version: row.version,
    score: Number(score.toFixed(4)),
    keywordRank,
    vectorRank,
  }));
}

/** Find the regulation section that governs a requirement key. */
export function sectionForRequirement(municipalityId: string, requirementKey: string): KnowledgeCitation | null {
  const row = one<ChunkRow>(
    `SELECT c.id, c.heading, c.text, c.embedding_json, c.regulation_id, c.section_id,
            r.code_ref, s.section_no, r.source_url, r.authority_level, r.effective_from, r.status, r.version
     FROM compliance_rules cr
     JOIN regulation_sections s ON s.id = cr.regulation_section_id
     JOIN regulations r ON r.id = s.regulation_id
     JOIN knowledge_chunks c ON c.section_id = s.id
     WHERE cr.municipality_id = ? AND cr.key = ? AND cr.enabled = 1
     LIMIT 1`,
    [municipalityId, requirementKey],
  );
  if (!row) return null;
  return {
    chunkId: row.id,
    regulationId: row.regulation_id,
    sectionId: row.section_id,
    codeRef: row.code_ref,
    sectionNo: row.section_no,
    heading: row.heading,
    text: row.text,
    authorityLevel: row.authority_level,
    sourceUrl: row.source_url,
    effectiveFrom: row.effective_from,
    regulationStatus: row.status,
    version: row.version,
    score: 1,
    keywordRank: null,
    vectorRank: null,
  };
}
