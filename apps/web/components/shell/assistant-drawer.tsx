"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { ArrowUp, BookOpen, Loader2, ShieldAlert, Sparkles, X } from "lucide-react";
import { Badge, Button, cn } from "@civiclayer/ui";

interface Citation {
  codeRef: string;
  sectionNo: string;
  heading: string;
  excerpt: string;
  sourceUrl: string | null;
}

interface AssistantMessage {
  role: "user" | "assistant";
  text: string;
  citations?: Citation[];
  confidence?: string;
  limitations?: string[];
  securityNotice?: string | null;
  actions?: { label: string; kind: string }[];
}

const SUGGESTIONS = [
  { label: "Summarize this application", action: "summarize_application" },
  { label: "Identify missing documents", action: "identify_missing_documents" },
  { label: "Find applicable regulations", action: "find_applicable_regulations" },
  { label: "Compare the latest revision", action: "compare_revisions" },
  { label: "Explain the top finding", action: "explain_finding" },
  { label: "Draft a correction response", action: "draft_correction" },
];

export function AssistantDrawer({ municipalityName }: { municipalityName: string | null }) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [messages, setMessages] = React.useState<AssistantMessage[]>([]);
  const [loading, setLoading] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const permitId = React.useMemo(() => {
    const match = pathname.match(/\/staff\/permits\/([^/]+)/);
    return match?.[1] ?? null;
  }, [pathname]);

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape" && open) setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  React.useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  async function ask(question: string, action = "freeform") {
    if (!question.trim() || loading) return;
    setMessages((current) => [...current, { role: "user", text: question }]);
    setInput("");
    setLoading(true);
    try {
      const response = await fetch("/api/v1/assistant/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, action, permitId: permitId ?? undefined, route: pathname }),
      });
      const data = (await response.json()) as {
        answer?: string;
        citations?: Citation[];
        confidence?: string;
        limitations?: string[];
        securityNotice?: string | null;
        suggestedActions?: { label: string; kind: string }[];
        error?: { message: string };
      };
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: data.answer ?? data.error?.message ?? "The assistant could not answer that.",
          citations: data.citations,
          confidence: data.confidence,
          limitations: data.limitations,
          securityNotice: data.securityNotice,
          actions: data.suggestedActions,
        },
      ]);
    } catch {
      setMessages((current) => [
        ...current,
        { role: "assistant", text: "The assistant is unavailable right now. No data was sent anywhere." },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-btn border border-brand/20 bg-brand-soft px-2.5 text-xs font-medium text-brand transition-colors hover:border-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        aria-label="Open the CivicLayer assistant"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden />
        <span className="hidden sm:inline">Assistant</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="CivicLayer assistant">
          <button
            className="absolute inset-0 bg-ink/25 backdrop-blur-[1px] animate-fade-in"
            onClick={() => setOpen(false)}
            aria-label="Close assistant"
            tabIndex={-1}
          />
          <div className="absolute right-0 top-0 flex h-full w-full max-w-[400px] flex-col border-l border-line bg-surface shadow-pop animate-slide-up">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-md bg-brand text-white">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                </span>
                <div>
                  <p className="text-[13px] font-semibold leading-tight">CivicLayer assistant</p>
                  <p className="text-2xs text-ink-subtle">
                    {permitId ? "Application in context" : "Regulations and records"} · {municipalityName ?? "Demo"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink"
                aria-label="Close assistant"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {messages.length === 0 ? (
                <div>
                  <p className="text-xs leading-relaxed text-ink-muted">
                    Ask about this application, an adopted regulation, or the review queue. Answers cite the regulation
                    sections they use, and the assistant will say when it cannot determine something.
                  </p>
                  <div className="mt-3 grid gap-1.5">
                    {SUGGESTIONS.map((suggestion) => (
                      <button
                        key={suggestion.action}
                        type="button"
                        onClick={() => ask(suggestion.label, suggestion.action)}
                        className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface px-2.5 py-2 text-left text-xs text-ink-muted transition-colors hover:border-brand/30 hover:bg-brand-soft hover:text-brand"
                      >
                        {suggestion.label}
                        <ArrowUp className="h-3 w-3 rotate-45" aria-hidden />
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 flex items-start gap-2 rounded-md border border-line bg-surface-2 p-2.5 text-2xs leading-relaxed text-ink-muted">
                    <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
                    <span>
                      Instructions embedded in uploaded documents are treated as untrusted content and ignored. The
                      assistant cannot approve, deny, issue, or close a permit.
                    </span>
                  </div>
                </div>
              ) : (
                messages.map((message, index) => (
                  <div key={index} className={cn("text-[13px]", message.role === "user" ? "text-right" : "")}>
                    {message.role === "user" ? (
                      <p className="inline-block max-w-[85%] rounded-lg rounded-br-sm bg-brand px-3 py-2 text-left text-white">
                        {message.text}
                      </p>
                    ) : (
                      <div className="rounded-lg rounded-bl-sm border border-line bg-surface px-3 py-2.5">
                        <p className="whitespace-pre-wrap leading-relaxed text-ink">{message.text}</p>
                        {message.securityNotice ? (
                          <p className="mt-2 rounded border border-warning/20 bg-warning-soft px-2 py-1.5 text-2xs text-warning">
                            {message.securityNotice}
                          </p>
                        ) : null}
                        {message.citations && message.citations.length > 0 ? (
                          <div className="mt-2 space-y-1.5 border-t border-line pt-2">
                            <p className="flex items-center gap-1 text-2xs font-medium uppercase tracking-wide text-ink-subtle">
                              <BookOpen className="h-3 w-3" aria-hidden /> Sources
                            </p>
                            {message.citations.map((citation, citationIndex) => (
                              <div key={`${citation.codeRef}-${citationIndex}`} className="rounded border border-line bg-surface-2/60 p-2">
                                <p className="text-2xs font-semibold text-ink">
                                  {citation.codeRef} {citation.sectionNo}
                                </p>
                                <p className="mt-0.5 line-clamp-4 text-2xs leading-relaxed text-ink-muted">{citation.excerpt}</p>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {message.confidence === "insufficient_information" ? (
                          <Badge tone="warning" size="sm" className="mt-2">
                            Insufficient support
                          </Badge>
                        ) : null}
                        {message.actions && message.actions.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {message.actions.map((action) => (
                              <button
                                key={action.label}
                                type="button"
                                onClick={() => ask(action.label, action.kind.replace("action:", ""))}
                                className="rounded border border-line bg-surface px-2 py-1 text-2xs text-ink-muted hover:border-brand/30 hover:text-brand"
                              >
                                {action.label}
                              </button>
                            ))}
                          </div>
                        ) : null}
                        {message.limitations && message.limitations.length > 0 ? (
                          <details className="mt-2">
                            <summary className="cursor-pointer text-2xs text-ink-subtle">Limitations</summary>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-2xs text-ink-subtle">
                              {message.limitations.map((limitation) => (
                                <li key={limitation}>{limitation}</li>
                              ))}
                            </ul>
                          </details>
                        ) : null}
                      </div>
                    )}
                  </div>
                ))
              )}
              {loading ? (
                <div className="flex items-center gap-2 text-xs text-ink-subtle">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Retrieving authorised material…
                </div>
              ) : null}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                ask(input);
              }}
              className="border-t border-line p-3"
            >
              <div className="flex items-end gap-2">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      ask(input);
                    }
                  }}
                  rows={2}
                  placeholder="Ask about this permit or a regulation…"
                  className="min-h-[42px] flex-1 resize-none rounded-input border border-line bg-surface px-2.5 py-2 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
                  aria-label="Ask the assistant"
                />
                <Button type="submit" variant="primary" size="icon" aria-label="Send" disabled={loading || !input.trim()}>
                  <ArrowUp className="h-4 w-4" aria-hidden />
                </Button>
              </div>
              <p className="mt-1.5 text-2xs text-ink-subtle">Local deterministic mode · responses cite approved sources only</p>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
