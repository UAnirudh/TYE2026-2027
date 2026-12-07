import Link from "next/link";
import { cn } from "@civiclayer/ui";

/**
 * CivicLayer mark: three stacked civic layers, drawn as geometry rather than a
 * borrowed icon. Intentionally plain so it reads at 24px.
 */
export function CivicLayerMark({ className, tone = "brand" }: { className?: string; tone?: "brand" | "light" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]",
        tone === "brand" ? "bg-brand text-white shadow-card" : "bg-white/10 text-white ring-1 ring-white/20",
        className,
      )}
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 9.2 12 4l8 5.2-8 5.2-8-5.2Z" strokeLinejoin="round" />
        <path d="m4 13.6 8 5.2 8-5.2" strokeLinejoin="round" opacity="0.75" />
        <path d="m4 17.4 8 5.2 8-5.2" strokeLinejoin="round" opacity="0.4" />
      </svg>
    </span>
  );
}

export function CivicLayerWordmark({ tone = "brand", href = "/" }: { tone?: "brand" | "light"; href?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
        tone === "light" && "focus-visible:ring-white/50",
      )}
    >
      <CivicLayerMark tone={tone} />
      <span className={cn("text-[15px] font-semibold tracking-[-0.01em]", tone === "brand" ? "text-ink" : "text-white")}>
        CivicLayer
      </span>
    </Link>
  );
}
