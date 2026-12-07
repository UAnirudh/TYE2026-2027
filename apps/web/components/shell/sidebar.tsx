"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, ChevronsLeft, ChevronsRight, HelpCircle, Plus } from "lucide-react";
import { Badge, cn } from "@civiclayer/ui";
import { NavIcon } from "./icons";
import type { NavGroup, NavItem } from "./nav";

interface SidebarProps {
  groups?: NavGroup[];
  items?: NavItem[];
  variant: "staff" | "portal";
  municipalityName?: string | null;
  municipalityState?: string | null;
  isDemo?: boolean;
  counts?: { findings?: number; inbox?: number };
  onNavigate?: () => void;
}

export function Sidebar({ groups, items, variant, municipalityName, municipalityState, isDemo, counts, onNavigate }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("cl:sidebar") === "collapsed");
    } catch {
      /* ignore */
    }
  }, []);

  function toggle() {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem("cl:sidebar", next ? "collapsed" : "expanded");
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const isActive = (href: string) => pathname === href || (href !== "/staff/dashboard" && pathname.startsWith(`${href}/`));

  const renderItem = (item: NavItem) => {
    const active = isActive(item.href);
    const badgeValue = item.badge === "findings" ? counts?.findings : item.badge === "inbox" ? counts?.inbox : 0;
    return (
      <li key={item.href}>
        <Link
          href={item.href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          title={collapsed ? item.label : undefined}
          className={cn(
            "group flex h-9 items-center gap-2.5 rounded-btn px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
            active ? "bg-brand-soft text-brand" : "text-ink-muted hover:bg-surface-2 hover:text-ink",
            collapsed && "justify-center px-0",
          )}
        >
          <NavIcon name={item.icon} className={cn("h-[17px] w-[17px] shrink-0", active ? "text-brand" : "text-ink-subtle group-hover:text-ink")} />
          {!collapsed ? <span className="truncate">{item.label}</span> : null}
          {!collapsed && badgeValue ? (
            <span className="ml-auto rounded-full bg-surface-3 px-1.5 py-0.5 text-2xs font-semibold text-ink-muted">
              {badgeValue > 99 ? "99+" : badgeValue}
            </span>
          ) : null}
        </Link>
      </li>
    );
  };

  return (
    <aside
      className={cn(
        "flex h-full flex-col border-r border-line bg-surface transition-[width] duration-200",
        collapsed ? "w-16" : "w-[248px]",
      )}
      aria-label="Primary navigation"
    >
      <div className={cn("flex h-[60px] items-center border-b border-line px-3", collapsed ? "justify-center" : "justify-between")}>
        <Link href={variant === "staff" ? "/staff/dashboard" : "/portal/dashboard"} className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white shadow-card">
            <Building2 className="h-4 w-4" aria-hidden />
          </span>
          {!collapsed ? (
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">CivicLayer</span>
          ) : null}
        </Link>
        {!collapsed ? (
          <button
            type="button"
            onClick={toggle}
            className="rounded p-1.5 text-ink-subtle hover:bg-surface-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            aria-label="Collapse sidebar"
          >
            <ChevronsLeft className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>

      {variant === "staff" && !collapsed ? (
        <div className="border-b border-line px-3 py-3">
          <button
            type="button"
            className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-left transition-colors hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
            aria-label="Current municipality"
          >
            <span className="flex items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-ink">{municipalityName ?? "No municipality"}</span>
                <span className="mt-0.5 flex items-center gap-1 text-2xs text-ink-subtle">
                  {municipalityState ?? "—"}
                  {isDemo ? <Badge tone="warning" size="sm">Demo data</Badge> : null}
                </span>
              </span>
            </span>
          </button>
        </div>
      ) : null}

      <nav className="scrollbar-thin flex-1 overflow-y-auto px-2 py-3">
        {groups
          ? groups.map((group) => (
              <div key={group.label} className="mb-4 last:mb-0">
                {!collapsed ? (
                  <p className="px-2.5 pb-1.5 text-2xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">{group.label}</p>
                ) : (
                  <div className="mx-auto mb-2 h-px w-6 bg-line" aria-hidden />
                )}
                <ul className="space-y-0.5">{group.items.map(renderItem)}</ul>
              </div>
            ))
          : null}
        {items ? <ul className="space-y-0.5">{items.map(renderItem)}</ul> : null}
      </nav>

      <div className="border-t border-line p-2">
        {variant === "portal" && !collapsed ? (
          <Link
            href="/portal/apply"
            className="mb-2 flex h-9 items-center justify-center gap-2 rounded-btn bg-brand px-3 text-[13px] font-medium text-white hover:bg-brand-hover"
          >
            <Plus className="h-4 w-4" aria-hidden /> Start an application
          </Link>
        ) : null}
        <Link
          href={variant === "staff" ? "/staff/help" : "/portal/help"}
          onClick={onNavigate}
          className={cn(
            "flex h-9 items-center gap-2.5 rounded-btn px-2.5 text-[13px] text-ink-muted hover:bg-surface-2 hover:text-ink",
            collapsed && "justify-center px-0",
          )}
          title="Help centre"
        >
          <HelpCircle className="h-[17px] w-[17px] text-ink-subtle" aria-hidden />
          {!collapsed ? <span>Help centre</span> : null}
        </Link>
        {collapsed ? (
          <button
            type="button"
            onClick={toggle}
            className="mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded text-ink-subtle hover:bg-surface-2 hover:text-ink"
            aria-label="Expand sidebar"
          >
            <ChevronsRight className="h-4 w-4" aria-hidden />
          </button>
        ) : null}
      </div>
    </aside>
  );
}
