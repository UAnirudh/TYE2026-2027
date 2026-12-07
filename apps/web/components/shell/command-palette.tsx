"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bell,
  Building2,
  FileText,
  Inbox,
  LayoutDashboard,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, Kbd, cn } from "@civiclayer/ui";

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  href: string;
  group: string;
  icon: LucideIcon;
}

const PAGES: PaletteItem[] = [
  { id: "p-dashboard", label: "Overview", href: "/staff/dashboard", group: "Pages", icon: LayoutDashboard },
  { id: "p-permits", label: "Permits", href: "/staff/permits", group: "Pages", icon: FileText },
  { id: "p-review", label: "AI review queue", href: "/staff/review", group: "Pages", icon: Sparkles },
  { id: "p-inspections", label: "Inspections", href: "/staff/inspections", group: "Pages", icon: Building2 },
  { id: "p-inbox", label: "Inbox", href: "/staff/inbox", group: "Pages", icon: Inbox },
  { id: "p-knowledge", label: "Knowledge base", href: "/staff/knowledge", group: "Pages", icon: Search },
  { id: "p-analytics", label: "Analytics", href: "/staff/analytics", group: "Pages", icon: LayoutDashboard },
  { id: "p-workflows", label: "Workflow builder", href: "/staff/workflows", group: "Pages", icon: Sparkles },
  { id: "p-evaluations", label: "Evaluation center", href: "/staff/evaluations", group: "Pages", icon: Bell },
  { id: "p-portal", label: "Applicant portal", href: "/portal/dashboard", group: "Pages", icon: FileText },
];

export function CommandPalette({ trigger = "header" }: { trigger?: "header" | "hidden" }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [remote, setRemote] = React.useState<PaletteItem[]>([]);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "/" && !open) {
        const target = event.target as HTMLElement;
        if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  React.useEffect(() => {
    if (!open) {
      setQuery("");
      setRemote([]);
      setActiveIndex(0);
    } else {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (term.length < 2) {
      setRemote([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/v1/search?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (response.ok) {
          const data = (await response.json()) as {
            permits?: { id: string; number: string; address: string; status: string }[];
            regulations?: { id: string; title: string; codeRef: string }[];
          };
          setRemote([
            ...(data.permits ?? []).map<PaletteItem>((permit) => ({
              id: `permit-${permit.id}`,
              label: `${permit.number} — ${permit.address}`,
              hint: permit.status.replace(/_/g, " ").toLowerCase(),
              href: `/staff/permits/${permit.id}`,
              group: "Applications",
              icon: FileText,
            })),
            ...(data.regulations ?? []).map<PaletteItem>((regulation) => ({
              id: `reg-${regulation.id}`,
              label: `${regulation.codeRef} — ${regulation.title}`,
              href: `/staff/knowledge?q=${encodeURIComponent(regulation.codeRef)}`,
              group: "Regulations",
              icon: Search,
            })),
          ]);
        }
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 180);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, open]);

  const filteredPages = PAGES.filter((page) => page.label.toLowerCase().includes(query.trim().toLowerCase()));
  const results = [...filteredPages, ...remote];
  const groups = [...new Set(results.map((item) => item.group))];

  function go(item: PaletteItem) {
    setOpen(false);
    router.push(item.href);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(results.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (event.key === "Enter" && results[activeIndex]) {
      event.preventDefault();
      go(results[activeIndex]);
    }
  }

  return (
    <>
      {trigger === "header" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex h-8 items-center gap-2 rounded-btn border border-line bg-surface-2/70 px-2.5 text-xs text-ink-subtle transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:w-64"
          aria-label="Search applications and pages"
        >
          <Search className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden flex-1 text-left sm:inline">Search or jump to…</span>
          <Kbd>⌘K</Kbd>
        </button>
      ) : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-[18%] max-w-xl translate-y-0 p-0" aria-describedby={undefined}>
          <DialogTitle className="sr-only">Command palette</DialogTitle>
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search className="h-4 w-4 text-ink-subtle" aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search permits, regulations, or pages…"
              className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-ink-subtle"
              aria-label="Search permits, regulations, or pages"
            />
            {loading ? <span className="text-2xs text-ink-subtle">Searching…</span> : null}
          </div>
          <div className="max-h-[360px] overflow-y-auto p-2">
            {results.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-ink-subtle">
                {query.length < 2 ? "Type to search, or pick a page." : "No matches. Try a permit number or address."}
              </p>
            ) : (
              groups.map((group) => (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2 py-1 text-2xs font-semibold uppercase tracking-wide text-ink-subtle">{group}</p>
                  <ul>
                    {results
                      .filter((item) => item.group === group)
                      .map((item) => {
                        const index = results.indexOf(item);
                        const Icon = item.icon;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => go(item)}
                              className={cn(
                                "flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-[13px]",
                                index === activeIndex ? "bg-brand-soft text-brand" : "text-ink-muted hover:bg-surface-2",
                              )}
                            >
                              <Icon className="h-4 w-4 shrink-0" aria-hidden />
                              <span className="min-w-0 flex-1 truncate">{item.label}</span>
                              {item.hint ? <span className="text-2xs text-ink-subtle">{item.hint}</span> : null}
                              <ArrowRight className="h-3.5 w-3.5 opacity-40" aria-hidden />
                            </button>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center justify-between border-t border-line px-3 py-2 text-2xs text-ink-subtle">
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> to move
              <Kbd>↵</Kbd> to open
            </span>
            <span><Kbd>Esc</Kbd> to close</span>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
