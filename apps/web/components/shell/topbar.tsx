"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, LogOut, Menu, Settings, ShieldCheck, UserRound } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@civiclayer/ui";
import { initials } from "@civiclayer/contracts";
import { AssistantDrawer } from "./assistant-drawer";
import { CommandPalette } from "./command-palette";
import { NotificationMenu, type ShellNotification } from "./notification-menu";
import { BREADCRUMB_LABELS, roleLabel } from "./nav";

interface TopbarProps {
  name: string;
  email: string;
  role: string;
  title: string | null;
  municipalityName: string | null;
  notifications: ShellNotification[];
  unread: number;
  onOpenNav: () => void;
  variant: "staff" | "portal";
}

export function Topbar({ name, email, role, title, municipalityName, notifications, unread, onOpenNav, variant }: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);

  const segments = pathname.split("/").filter(Boolean);
  const crumbs = segments
    .map((segment, index) => {
      const isId = /^[a-z]{2,}_[a-z0-9]+$/i.test(segment) || /^[0-9a-f-]{8,}$/i.test(segment);
      const label = isId ? "Application" : (BREADCRUMB_LABELS[segment] ?? segment.replace(/-/g, " "));
      const href = `/${segments.slice(0, index + 1).join("/")}`;
      return { label, href, isId };
    })
    .filter((crumb) => crumb.label !== "Workspace" && crumb.label !== "Portal");

  async function signOut() {
    setSigningOut(true);
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-3 border-b border-line bg-surface/95 px-3 backdrop-blur sm:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenNav}
          className="flex h-8 w-8 items-center justify-center rounded-btn text-ink-muted hover:bg-surface-2 hover:text-ink lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" aria-hidden />
        </button>
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex items-center gap-1 text-xs text-ink-subtle">
            <li>
              <Link href={variant === "staff" ? "/staff/dashboard" : "/portal/dashboard"} className="hover:text-ink">
                {variant === "staff" ? "Workspace" : "Portal"}
              </Link>
            </li>
            {crumbs.map((crumb, index) => (
              <li key={crumb.href} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="h-3 w-3 shrink-0 text-line-strong" aria-hidden />
                {index === crumbs.length - 1 || crumb.isId ? (
                  <span className={index === crumbs.length - 1 ? "truncate font-medium text-ink" : "truncate"}>
                    {crumb.label}
                  </span>
                ) : (
                  <Link href={crumb.href} className="truncate hover:text-ink">
                    {crumb.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <CommandPalette />
        <AssistantDrawer municipalityName={municipalityName} />
        <NotificationMenu initial={notifications} unread={unread} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-0.5 flex items-center gap-2 rounded-full p-0.5 pr-1 transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
              aria-label="Account menu"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-soft text-2xs font-semibold text-brand ring-1 ring-brand/10">
                {initials(name)}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
            <div className="px-2.5 pb-1.5">
              <p className="text-[13px] font-medium text-ink">{name}</p>
              <p className="truncate text-2xs text-ink-subtle">{email}</p>
              <p className="mt-1 inline-flex items-center gap-1 rounded bg-surface-2 px-1.5 py-0.5 text-2xs text-ink-muted">
                <ShieldCheck className="h-3 w-3" aria-hidden /> {roleLabel(role)}
                {title ? ` · ${title}` : ""}
              </p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href={variant === "staff" ? "/staff/settings" : "/portal/profile"}>
                <UserRound className="h-3.5 w-3.5" aria-hidden /> Profile
              </Link>
            </DropdownMenuItem>
            {variant === "staff" ? (
              <DropdownMenuItem asChild>
                <Link href="/staff/settings">
                  <Settings className="h-3.5 w-3.5" aria-hidden /> Settings
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={signOut} disabled={signingOut}>
              <LogOut className="h-3.5 w-3.5" aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
