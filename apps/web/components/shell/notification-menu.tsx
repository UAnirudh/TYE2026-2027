"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "@civiclayer/ui";

export interface ShellNotification {
  id: string;
  title: string;
  body: string;
  link: string | null;
  kind: string;
  read_at: string | null;
  created_at: string;
}

function relative(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

export function NotificationMenu({ initial, unread }: { initial: ShellNotification[]; unread: number }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState(initial);
  const [unreadCount, setUnreadCount] = React.useState(unread);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    function onClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  async function refresh() {
    const response = await fetch("/api/v1/notifications?limit=8");
    if (response.ok) {
      const data = (await response.json()) as { notifications: ShellNotification[]; unread: number };
      setItems(data.notifications);
      setUnreadCount(data.unread);
    }
  }

  async function markAll() {
    await fetch("/api/v1/notifications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
    setUnreadCount(0);
    router.refresh();
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((value) => !value);
          if (!open) void refresh();
        }}
        className="relative flex h-8 w-8 items-center justify-center rounded-btn text-ink-muted transition-colors hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
      >
        <Bell className="h-4 w-4" aria-hidden />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-brand px-1 text-[9px] font-semibold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-10 z-40 w-[330px] rounded-card border border-line bg-surface shadow-pop">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-xs font-semibold">Notifications</p>
            <button
              type="button"
              onClick={markAll}
              className="inline-flex items-center gap-1 text-2xs text-ink-muted hover:text-brand"
            >
              <CheckCheck className="h-3 w-3" aria-hidden /> Mark all read
            </button>
          </div>
          <div className="max-h-[340px] overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-3 py-8 text-center text-xs text-ink-subtle">No notifications yet.</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {items.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.link ?? "#"}
                      onClick={() => setOpen(false)}
                      className={cn(
                        "block px-3 py-2.5 transition-colors hover:bg-surface-2",
                        !item.read_at && "bg-brand-soft/40",
                      )}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-ink">{item.title}</span>
                        <span className="shrink-0 text-2xs text-ink-subtle">{relative(item.created_at)}</span>
                      </span>
                      <span className="mt-0.5 block text-2xs leading-relaxed text-ink-muted">{item.body}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
