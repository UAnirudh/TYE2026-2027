import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { buttonVariants, cn } from "@civiclayer/ui";

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-6xl px-5 sm:px-6 lg:px-8", className)}>{children}</div>;
}

export function Eyebrow({ children, tone = "brand" }: { children: React.ReactNode; tone?: "brand" | "light" }) {
  return (
    <p
      className={cn(
        "text-2xs font-semibold uppercase tracking-[0.18em]",
        tone === "brand" ? "text-brand" : "text-white/55",
      )}
    >
      {children}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  tone = "brand",
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "left" | "center";
  tone?: "brand" | "light";
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center")}>
      {eyebrow ? <Eyebrow tone={tone}>{eyebrow}</Eyebrow> : null}
      <h2
        className={cn(
          "mt-2 text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] sm:text-[34px]",
          tone === "light" ? "text-white" : "text-ink",
        )}
      >
        {title}
      </h2>
      {description ? (
        <p className={cn("mt-3 text-[15px] leading-relaxed", tone === "light" ? "text-white/65" : "text-ink-muted")}>
          {description}
        </p>
      ) : null}
    </div>
  );
}

export function FeatureCard({
  icon,
  title,
  children,
  meta,
  tone = "light",
}: {
  icon?: React.ReactNode;
  title: string;
  children: React.ReactNode;
  meta?: string;
  tone?: "light" | "dark";
}) {
  return (
    <div
      className={cn(
        "rounded-card border p-5",
        tone === "light" ? "border-line bg-surface shadow-card" : "border-white/10 bg-white/[0.04]",
      )}
    >
      {icon ? (
        <span
          className={cn(
            "inline-flex h-8 w-8 items-center justify-center rounded-md",
            tone === "light" ? "bg-brand-soft text-brand" : "bg-white/10 text-white",
          )}
        >
          {icon}
        </span>
      ) : null}
      <h3 className={cn("mt-3 text-[15px] font-semibold tracking-[-0.01em]", tone === "light" ? "text-ink" : "text-white")}>
        {title}
      </h3>
      <div className={cn("mt-1.5 text-[13px] leading-relaxed", tone === "light" ? "text-ink-muted" : "text-white/65")}>
        {children}
      </div>
      {meta ? (
        <p className={cn("mt-3 text-2xs font-medium uppercase tracking-wide", tone === "light" ? "text-ink-subtle" : "text-white/40")}>
          {meta}
        </p>
      ) : null}
    </div>
  );
}

export function CheckList({ items, tone = "light" }: { items: string[]; tone?: "light" | "dark" }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <span
            aria-hidden
            className={cn(
              "mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px]",
              tone === "light" ? "bg-success-soft text-success" : "bg-white/10 text-white",
            )}
          >
            ✓
          </span>
          <span className={cn("text-[13px] leading-relaxed", tone === "light" ? "text-ink-muted" : "text-white/70")}>
            {item}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CallToAction({
  title = "Bring evidence-led review to your permitting team.",
  description = "Explore the working demonstration with Cedarbrook’s synthetic permits, documents, regulations, and review queue. No production data, no live municipal connection.",
  primary = { href: "/demo", label: "Request a demo" },
  secondary = { href: "/product", label: "Explore the platform" },
}: {
  title?: string;
  description?: string;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <section className="border-t border-line bg-[#0B1730] py-14 text-white">
      <Container>
        <div className="relative overflow-hidden rounded-card border border-white/10 px-6 py-10 sm:px-10">
          <div className="surface-grid absolute inset-0 opacity-[0.12]" aria-hidden />
          <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              <Eyebrow tone="light">Demonstration</Eyebrow>
              <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[32px]">{title}</h2>
              <p className="mt-3 text-sm leading-relaxed text-white/65">{description}</p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Link href={primary.href} className={buttonVariants({ variant: "primary", size: "lg" })}>
                {primary.label} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href={secondary.href}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-btn border border-white/20 px-5 text-[15px] font-medium text-white transition-colors hover:bg-white/10"
              >
                {secondary.label}
              </Link>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

export function PageHero({
  eyebrow,
  title,
  description,
  meta,
}: {
  eyebrow: string;
  title: string;
  description: string;
  meta?: React.ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-line bg-[#0B1730] py-14 text-white sm:py-16">
      <div className="surface-grid absolute inset-0 opacity-[0.14]" aria-hidden />
      <Container className="relative">
        <Eyebrow tone="light">{eyebrow}</Eyebrow>
        <h1 className="mt-3 max-w-3xl text-[34px] font-semibold leading-[1.08] tracking-[-0.03em] sm:text-[44px]">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-white/70">{description}</p>
        {meta ? <div className="mt-6">{meta}</div> : null}
      </Container>
    </section>
  );
}

export function StatusPill({ kind, children }: { kind: "implemented" | "roadmap" | "partial"; children: React.ReactNode }) {
  const styles = {
    implemented: "border-success/20 bg-success-soft text-success",
    partial: "border-warning/20 bg-warning-soft text-warning",
    roadmap: "border-line bg-surface-2 text-ink-subtle",
  } as const;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium", styles[kind])}>
      {children}
    </span>
  );
}
