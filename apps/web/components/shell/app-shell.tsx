"use client";

import * as React from "react";
import { X } from "lucide-react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import type { ShellNotification } from "./notification-menu";
import type { NavGroup, NavItem } from "./nav";

export interface ShellSession {
  name: string;
  email: string;
  role: string;
  title: string | null;
  municipalityName: string | null;
  municipalityState: string | null;
  isDemo: boolean;
}

interface AppShellProps {
  session: ShellSession;
  variant: "staff" | "portal";
  groups?: NavGroup[];
  items?: NavItem[];
  notifications: ShellNotification[];
  unread: number;
  counts?: { findings?: number; inbox?: number };
  children: React.ReactNode;
  banner?: React.ReactNode;
}

export function AppShell({ session, variant, groups, items, notifications, unread, counts, children, banner }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [session.name]);

  return (
    <div className="flex min-h-screen">
      <div className="sticky top-0 hidden h-screen shrink-0 lg:block">
        <Sidebar
          groups={groups}
          items={items}
          variant={variant}
          municipalityName={session.municipalityName}
          municipalityState={session.municipalityState}
          isDemo={session.isDemo}
          counts={counts}
        />
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          />
          <div className="absolute left-0 top-0 h-full animate-slide-up">
            <Sidebar
              groups={groups}
              items={items}
              variant={variant}
              municipalityName={session.municipalityName}
              municipalityState={session.municipalityState}
              isDemo={session.isDemo}
              counts={counts}
              onNavigate={() => setMobileOpen(false)}
            />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded p-1 text-ink-subtle"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          name={session.name}
          email={session.email}
          role={session.role}
          title={session.title}
          municipalityName={session.municipalityName}
          notifications={notifications}
          unread={unread}
          onOpenNav={() => setMobileOpen(true)}
          variant={variant}
        />
        {banner}
        <main id="main" className="mx-auto w-full max-w-[1560px] flex-1 px-4 py-5 sm:px-6 lg:px-8">
          {children}
        </main>
        <footer className="mx-auto flex w-full max-w-[1560px] flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-2xs text-ink-subtle sm:px-6 lg:px-8">
          <span>
            {session.municipalityName ?? "This municipality"} is a fictional demonstration tenant. All permits,
            documents, and regulations on this instance are synthetic data.
          </span>
          <span className="flex items-center gap-3">
            <a href="/security" className="hover:text-ink">Security</a>
            <a href="/docs/limitations" className="hover:text-ink">Known limitations</a>
            <span>v0.1.0</span>
          </span>
        </footer>
      </div>
    </div>
  );
}
