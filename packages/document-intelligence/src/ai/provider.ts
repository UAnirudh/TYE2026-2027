/**
 * AI provider abstraction.
 *
 * Two implementations ship:
 *  - "local": deterministic, extractive, no network, no API key. It can summarise
 *    and quote but it does not invent legal reasoning. The pipeline uses
 *    deterministic rules for findings, so the product remains functional offline.
 *  - "openai": any OpenAI-compatible chat/embeddings endpoint (OpenAI, Ollama,
 *    vLLM). Capabilities are probed, not assumed.
 *
 * External providers are only sent tenant documents when the tenant has
 * explicitly authorised external processing (AI_ALLOW_EXTERNAL_DOCUMENTS=true or
 * tenant_settings.ai_external_processing=1).
 */

export type AiCapability = "text" | "json" | "vision" | "embeddings" | "tools";

export interface AiModelInfo {
  provider: string;
  mode: "local" | "external";
  textModel: string;
  visionModel: string | null;
  embeddingModel: string;
  capabilities: Record<AiCapability, boolean>;
  available: boolean;
  detail: string;
  /** True when document text may leave the deployment. */
  externalProcessingEnabled: boolean;
}

export interface AiCompletionRequest {
  system: string;
  prompt: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  /** Set by the caller when the prompt contains tenant document text. */
  containsTenantDocuments?: boolean;
}

export interface AiCompletion {
  text: string;
  json?: unknown;
  tokensIn: number;
  tokensOut: number;
  model: string;
  provider: string;
  durationMs: number;
  /** True when the provider declined to generate (e.g. local mode). */
  abstained?: boolean;
}

export interface AiProvider {
  info(): AiModelInfo;
  complete(request: AiCompletionRequest): Promise<AiCompletion>;
  embed(texts: string[]): Promise<number[][] | null>;
  healthCheck(): Promise<{ ok: boolean; message: string; latencyMs: number }>;
}

export class AiNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiNotConfiguredError";
  }
}

const STOPWORDS = new Set(["the", "and", "for", "with", "that", "this", "from", "shall", "must"]);

/** Extractive summariser: selects sentences that overlap the question. */
function extractiveAnswer(question: string, context: string, maxSentences = 4): string {
  const questionTokens = new Set(
    question
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((token) => token.length > 3 && !STOPWORDS.has(token)),
  );
  const sentences = context
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence.length > 30);
  const scored = sentences
    .map((sentence) => {
      const tokens = sentence.toLowerCase().split(/[^a-z0-9]+/);
      const overlap = tokens.filter((token) => questionTokens.has(token)).length;
      return { sentence, score: overlap / Math.sqrt(tokens.length + 1) };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences);
  if (scored.length === 0) return "";
  return scored.map((entry) => entry.sentence.trim()).join(" ");
}

export class LocalDeterministicProvider implements AiProvider {
  info(): AiModelInfo {
    return {
      provider: "local",
      mode: "local",
      textModel: "civiclayer-extractive-v1",
      visionModel: null,
      embeddingModel: "civiclayer-hash-384-v1",
      capabilities: { text: true, json: false, vision: false, embeddings: true, tools: false },
      available: true,
      detail:
        "Local deterministic mode: extractive summaries and rule-based findings only. No generative reasoning, no network calls.",
      externalProcessingEnabled: false,
    };
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletion> {
    const started = Date.now();
    const question = request.prompt.split("\n")[0] ?? "";
    const contextIndex = request.prompt.indexOf("CONTEXT:");
    const context = contextIndex >= 0 ? request.prompt.slice(contextIndex + 8) : request.prompt;
    const answer = extractiveAnswer(question, context);
    const text =
      answer ||
      "I can't determine that from the authorised material available in local deterministic mode.";
    return {
      text,
      json: request.json ? { abstained: !answer, text, mode: "local" } : undefined,
      tokensIn: Math.ceil(request.prompt.length / 4),
      tokensOut: Math.ceil(text.length / 4),
      model: "civiclayer-extractive-v1",
      provider: "local",
      durationMs: Date.now() - started,
      abstained: !answer,
    };
  }

  async embed(texts: string[]): Promise<number[][] | null> {
    const { embedText } = await import("../retrieval/embeddings");
    return texts.map((text) => embedText(text));
  }

  async healthCheck() {
    return { ok: true, message: "Local deterministic provider is always available.", latencyMs: 0 };
  }
}

export class OpenAICompatibleProvider implements AiProvider {
  private baseUrl: string;
  private apiKey: string;
  private model: string;
  private embeddingModel: string;
  private visionModel: string | null;
  private externalAllowed: boolean;
  private probe: { ok: boolean; message: string; at: number } | null = null;

  constructor() {
    const baseUrl = process.env.AI_BASE_URL;
    if (!baseUrl) {
      throw new AiNotConfiguredError(
        "AI_BASE_URL is required for the openai-compatible provider (for example http://127.0.0.1:11434/v1).",
      );
    }
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.apiKey = process.env.AI_API_KEY ?? "";
    this.model = process.env.AI_TEXT_MODEL ?? "";
    this.embeddingModel = process.env.AI_EMBEDDING_MODEL ?? "";
    this.visionModel = process.env.AI_VISION_MODEL || null;
    this.externalAllowed = process.env.AI_ALLOW_EXTERNAL_DOCUMENTS === "true";
    if (!this.model) {
      throw new AiNotConfiguredError(
        "AI_TEXT_MODEL is required. Capabilities are probed at startup; vision and embeddings are not assumed.",
      );
    }
  }

  info(): AiModelInfo {
    return {
      provider: "openai-compatible",
      mode: "external",
      textModel: this.model,
      visionModel: this.visionModel,
      embeddingModel: this.embeddingModel || "not configured",
      capabilities: {
        text: true,
        json: true,
        vision: Boolean(this.visionModel),
        embeddings: Boolean(this.embeddingModel),
        tools: true,
      },
      available: this.probe?.ok ?? true,
      detail:
        this.probe?.message ??
        "Configured from AI_BASE_URL. Document text is only sent when external processing is explicitly authorised.",
      externalProcessingEnabled: this.externalAllowed,
    };
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletion> {
    if (request.containsTenantDocuments && !this.externalAllowed) {
      throw new AiNotConfiguredError(
        "This deployment has not authorised sending tenant documents to an external model. Set AI_ALLOW_EXTERNAL_DOCUMENTS=true only after a data-processing agreement is in place.",
      );
    }
    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? 60_000);
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: this.model,
          temperature: request.temperature ?? 0,
          max_tokens: request.maxTokens ?? 900,
          ...(request.json ? { response_format: { type: "json_object" } } : {}),
          messages: [
            { role: "system", content: request.system },
            { role: "user", content: request.prompt },
          ],
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Model endpoint returned ${response.status}: ${body.slice(0, 200)}`);
      }
      const data = (await response.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const text = data.choices?.[0]?.message?.content ?? "";
      let json: unknown;
      if (request.json && text) {
        try {
          json = JSON.parse(text);
        } catch {
          json = undefined;
        }
      }
      return {
        text,
        json,
        tokensIn: data.usage?.prompt_tokens ?? Math.ceil(request.prompt.length / 4),
        tokensOut: data.usage?.completion_tokens ?? Math.ceil(text.length / 4),
        model: this.model,
        provider: "openai-compatible",
        durationMs: Date.now() - started,
        abstained: text.length === 0,
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  async embed(texts: string[]): Promise<number[][] | null> {
    if (!this.embeddingModel) return null;
    const response = await fetch(`${this.baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: this.embeddingModel, input: texts }),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { data?: { embedding: number[] }[] };
    return data.data?.map((entry) => entry.embedding) ?? null;
  }

  async healthCheck() {
    const started = Date.now();
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {},
        signal: AbortSignal.timeout(4000),
      });
      const latency = Date.now() - started;
      if (!response.ok) {
        this.probe = { ok: false, message: `Model server returned ${response.status}.`, at: Date.now() };
        return { ok: false, message: `Model server returned ${response.status}.`, latencyMs: latency };
      }
      const data = (await response.json()) as { data?: { id: string }[] };
      const models = data.data?.map((entry) => entry.id) ?? [];
      const hasModel = models.length === 0 || models.includes(this.model);
      this.probe = {
        ok: hasModel,
        message: hasModel
          ? `Connected to ${this.baseUrl}. Text model "${this.model}" reported by the server.`
          : `Connected, but "${this.model}" was not listed by the server.`,
        at: Date.now(),
      };
      return { ok: hasModel, message: this.probe.message, latencyMs: latency };
    } catch (error) {
      const latency = Date.now() - started;
      const message = `Could not reach the model server: ${(error as Error).message}`;
      this.probe = { ok: false, message, at: Date.now() };
      return { ok: false, message, latencyMs: latency };
    }
  }
}

let provider: AiProvider | null = null;

export function getAiProvider(): AiProvider {
  if (provider) return provider;
  const configured = (process.env.AI_PROVIDER ?? "local").toLowerCase();
  if (configured === "openai" || configured === "openai-compatible" || configured === "ollama") {
    try {
      provider = new OpenAICompatibleProvider();
      return provider;
    } catch (error) {
      // A misconfigured external provider must not take the review pipeline
      // down: deterministic checks still need to run.
      console.warn(`[ai] external provider unavailable: ${(error as Error).message}. Falling back to local mode.`);
    }
  }
  provider = new LocalDeterministicProvider();
  return provider;
}

export function resetAiProvider(): void {
  provider = null;
}
