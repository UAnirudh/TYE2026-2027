/**
 * Local embeddings.
 *
 * This is a hashed lexical embedding, not a neural model. It gives useful
 * semantic-ish recall for short regulatory passages without downloading weights
 * or sending text to a third party. The model name is stored alongside every
 * vector so retrieval results can be traced, and the UI never implies more
 * capability than this provides.
 */
export const LOCAL_EMBEDDING_MODEL = "civiclayer-hash-384-v1";
export const LOCAL_EMBEDDING_DIM = 384;

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "for", "on", "by", "with", "is", "are",
  "be", "as", "at", "that", "this", "it", "from", "shall", "must", "may", "any", "all",
  "such", "which", "under", "not", "no", "if", "when", "than", "then", "there", "their",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, " ")
    .split(" ")
    .map((token) => token.replace(/^\.+|\.+$/g, ""))
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function hashToken(token: string, seed = 0): number {
  let hash = 2166136261 ^ seed;
  for (let i = 0; i < token.length; i += 1) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

export function embedText(text: string): number[] {
  const vector = new Array<number>(LOCAL_EMBEDDING_DIM).fill(0);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vector;
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);

  for (const [token, count] of counts) {
    const weight = 1 + Math.log(count);
    const primary = hashToken(token) % LOCAL_EMBEDDING_DIM;
    const secondary = hashToken(token, 17) % LOCAL_EMBEDDING_DIM;
    vector[primary] += weight;
    vector[secondary] += weight * 0.5;
    // Character trigrams give partial matching for morphological variants.
    for (let i = 0; i + 2 < token.length; i += 1) {
      const gram = token.slice(i, i + 3);
      vector[hashToken(gram, 31) % LOCAL_EMBEDDING_DIM] += weight * 0.25;
    }
  }

  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => Number((value / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
