"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Menu, X } from "lucide-react";
import { buttonVariants, cn, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@civiclayer/ui";
import { CivicLayerWordmark } from "./logo";

const NAV = [
  { href: "/product", label: "Product" },
  { href: "/security", label: "Security" },
  { href: "/about", label: "About" },
];

const SOLUTIONS = [
  { href: "/solutions/permitting", label: "Permitting", description: "Intake, review, corrections, issuance" },
  { href: "/solutions/inspections", label: "Inspections", description: "Scheduling, field results, rechecks" },
  { href: "/solutions/licensing", label: "Licensing", description: "Roadmap — not yet implemented" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-app/90 backdrop-blur-md">
      <div className="mx-auto flex h-[64px] w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-6 lg:px-8">
        <CivicLayerWordmark />

        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          <Link
            href="/product"
            aria-current={isActive("/product") ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
              isActive("/product") ? "text-ink" : "text-ink-muted hover:text-ink",
            )}
          >
            Product
          </Link>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-3 py-2 text-[13px] font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
                  pathname.startsWith("/solutions") && "text-ink",
                )}
              >
                Solutions
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-[300px] p-1.5">
              {SOLUTIONS.map((solution) => (
                <DropdownMenuItem key={solution.href} asChild className="items-start px-2.5 py-2">
                  <Link href={solution.href}>
                    <span className="block">
                      <span className="block text-[13px] font-medium text-ink">{solution.label}</span>
                      <span className="mt-0.5 block text-2xs text-ink-subtle">{solution.description}</span>
                    </span>
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {NAV.slice(1).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-2 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
                isActive(item.href) ? "text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link href="/login" className="rounded-md px-3 py-2 text-[13px] font-medium text-ink-muted hover:text-ink">
            Sign in
          </Link>
          <Link href="/demo" className={buttonVariants({ variant: "primary", size: "sm" })}>
            Request a demo
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-btn border border-line bg-surface text-ink-muted md:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
        </button>
      </div>

      {open ? (
        <div id="mobile-nav" className="border-t border-line bg-surface md:hidden">
          <nav aria-label="Mobile" className="mx-auto max-w-6xl space-y-1 px-5 py-4">
            <Link href="/product" className="block rounded-md px-3 py-2.5 text-sm font-medium text-ink hover:bg-surface-2">
              Product
            </Link>
            <p className="px-3 pb-1 pt-2 text-2xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">Solutions</p>
            {SOLUTIONS.map((solution) => (
              <Link
                key={solution.href}
                href={solution.href}
                className="block rounded-md px-3 py-2 text-sm text-ink-muted hover:bg-surface-2 hover:text-ink"
              >
                {solution.label}
              </Link>
            ))}
            <Link href="/security" className="block rounded-md px-3 py-2.5 text-sm font-medium text-ink hover:bg-surface-2">
              Security
            </Link>
            <Link href="/about" className="block rounded-md px-3 py-2.5 text-sm font-medium text-ink hover:bg-surface-2">
              About
            </Link>
            <div className="mt-3 flex gap-2 border-t border-line pt-3">
              <Link href="/login" className={buttonVariants({ variant: "secondary" })}>
                Sign in
              </Link>
              <Link href="/demo" className={buttonVariants({ variant: "primary" })}>
                Request a demo
              </Link>
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
