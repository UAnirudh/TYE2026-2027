"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@civiclayer/ui";

export function ApplicationTabs({ permitId, corrections }: { permitId: string; corrections: number }) {
  const pathname = usePathname();
  const base = `/portal/applications/${permitId}`;
  const tabs = [
    { href: base, label: "Overview", exact: true },
    { href: `${base}/documents`, label: "Documents" },
    { href: `${base}/corrections`, label: corrections > 0 ? `Corrections (${corrections})` : "Corrections" },
    { href: `${base}/messages`, label: "Messages" },
    { href: `${base}/inspections`, label: "Inspections" },
  ];
  return (
    <nav aria-label="Application sections" className="scrollbar-none -mb-px flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 py-2 text-xs font-medium transition-colors",
              active ? "border-brand text-brand" : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
