import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  ClipboardCheck,
  FileSearch,
  FileStack,
  Inbox,
  MessagesSquare,
  RefreshCw,
  Scale,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Stamp,
} from "lucide-react";
import { buttonVariants } from "@civiclayer/ui";
import {
  CallToAction,
  CheckList,
  Container,
  FeatureCard,
  PageHero,
  SectionHeading,
  StatusPill,
} from "@/components/marketing/page-parts";

export const metadata = {
  title: "Permitting",
  description:
    "CivicLayer’s permitting workflow: intake, document intelligence, deterministic rules, evidence-linked review, corrections and resubmission, issuance, and inspection.",
};

const LIFECYCLE = [
  { status: "Submitted", note: "Applicant declaration recorded" },
  { status: "Intake review", note: "Checklist and fee validation" },
  { status: "Incomplete", note: "Specific missing items" },
  { status: "Accepted", note: "Routed to departments" },
  { status: "Department review", note: "Zoning, building, fire" },
  { status: "Corrections required", note: "Reviewer-approved notice" },
  { status: "Resubmitted", note: "New versions + response" },
  { status: "Final review", note: "All findings dispositioned" },
  { status: "Approved", note: "Authorised official only" },
  { status: "Issued", note: "Legal decision recorded" },
  { status: "Inspections", note: "Scheduled field checks" },
  { status: "Completed", note: "Passed inspection" },
];

export default function PermittingPage() {
  return (
    <>
      <PageHero
        eyebrow="Solutions · Permitting"
        title="A permit review that shows its work."
        description="CivicLayer turns submitted plans and adopted requirements into reviewer-ready findings, then carries the correction cycle through to an authorised decision and inspection. The municipality keeps its system of record."
        meta={
          <div className="flex flex-wrap gap-2">
            <Link href="/demo" className={buttonVariants({ variant: "primary" })}>
              Request a demo
            </Link>
            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center rounded-btn border border-white/20 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              Try the Cedarbrook workspace
            </Link>
          </div>
        }
      />

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Lifecycle"
            title="Configurable states, explicit gates, human authority."
            description="The default CivicLayer lifecycle runs from draft to completion. Each transition declares who may perform it, what must be true, and what the audit record contains."
          />
          <ol className="mt-8 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {LIFECYCLE.map((stage, index) => (
              <li key={stage.status} className="rounded-card border border-line bg-surface p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tabular-nums text-ink-subtle">{String(index + 1).padStart(2, "0")}</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-brand/50" aria-hidden />
                </div>
                <p className="mt-2 text-[13px] font-semibold text-ink">{stage.status}</p>
                <p className="mt-0.5 text-2xs leading-relaxed text-ink-subtle">{stage.note}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 grid gap-3 rounded-card border border-line bg-surface-2/60 p-4 sm:grid-cols-3">
            <p className="text-2xs leading-relaxed text-ink-muted">
              <strong className="font-semibold text-ink">No autonomous decisions.</strong> Approval, denial, issuance,
              revocation, and closure require a human role authorised for that specific transition.
            </p>
            <p className="text-2xs leading-relaxed text-ink-muted">
              <strong className="font-semibold text-ink">Preconditions are checked server-side.</strong> Findings must be
              dispositioned and correction items resolved before approval is possible.
            </p>
            <p className="text-2xs leading-relaxed text-ink-muted">
              <strong className="font-semibold text-ink">Every step is audited.</strong> Actor, role, reason, before/after
              status, and a hash-chained event are recorded.
            </p>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="The review workbench"
                title="Three panels. One train of thought."
                description="The left panel lists documents and versions; the centre shows the drawing with evidence regions; the right holds findings, citations, and reviewer controls. Clicking a finding navigates the document, not the other way around."
              />
              <div className="mt-6 space-y-4">
                {[
                  {
                    icon: FileStack,
                    title: "Documents and versions",
                    body: "Immutable versions with checksums, processing status, page thumbnails, categories, and a clear revision history. A new upload never silently replaces the reviewed sheet.",
                  },
                  {
                    icon: ScanLine,
                    title: "Evidence on the drawing",
                    body: "Normalised page coordinates survive zoom, rotation, and fit modes. Findings without verifiable coordinates never display a fabricated box.",
                  },
                  {
                    icon: Scale,
                    title: "Regulation beside the finding",
                    body: "The exact section, heading, adopted version, and effective date. Source URLs open the authoritative material; the excerpt is stored with the finding.",
                  },
                  {
                    icon: BadgeCheck,
                    title: "Disposition with reasoning",
                    body: "Confirm, modify, dismiss, or request more information. The reviewer’s note is stored, and the decision is written to the audit chain.",
                  },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                      <item.icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-[13px] font-semibold text-ink">{item.title}</h3>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-ink-muted">{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-card border border-line bg-app p-3">
              <div className="rounded-md border border-line bg-surface">
                <div className="flex items-center justify-between border-b border-line px-3 py-2">
                  <p className="text-[13px] font-semibold text-ink">BLD-2026-0108 · 27 Juniper Way</p>
                  <span className="rounded-full border border-warning/20 bg-warning-soft px-2 py-0.5 text-2xs font-medium text-warning">
                    Corrections
                  </span>
                </div>
                <div className="grid grid-cols-[80px_1fr_130px] gap-0 text-2xs">
                  <div className="border-r border-line p-2">
                    <p className="font-medium text-ink-subtle">Files</p>
                    <ul className="mt-2 space-y-1.5">
                      {["Site plan", "Floor plan", "Elevation", "Energy"].map((file, index) => (
                        <li key={file} className={index === 0 ? "rounded bg-brand-soft px-1.5 py-1 text-brand" : "px-1.5 py-1 text-ink-muted"}>
                          {file}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="relative min-h-[210px] bg-surface-2/60 p-2">
                    <div className="hairline-grid absolute inset-2 opacity-40" aria-hidden />
                    <div className="relative mx-auto mt-4 h-28 w-full rounded-sm border border-line bg-surface">
                      <div className="absolute left-4 top-4 h-14 w-20 border border-ink/30" aria-hidden />
                      <div className="absolute right-6 top-3 h-16 w-16 border-2 border-brand bg-brand/10" aria-hidden />
                      <span className="absolute right-4 top-0 rounded bg-brand px-1 text-[9px] text-white">4.0′</span>
                      <span className="absolute bottom-2 left-2 text-[9px] text-ink-subtle">Site plan · page 2 · synthetic</span>
                    </div>
                  </div>
                  <div className="border-l border-line p-2">
                    <p className="font-medium text-ink-subtle">Findings</p>
                    <div className="mt-2 rounded border border-line p-1.5">
                      <p className="font-medium text-ink">Side setback</p>
                      <p className="mt-0.5 text-ink-subtle">High · pending</p>
                      <p className="mt-1 text-brand">CDC 12.14.030</p>
                    </div>
                    <div className="mt-1.5 rounded border border-line p-1.5 opacity-70">
                      <p className="font-medium text-ink">Energy edition</p>
                      <p className="mt-0.5 text-ink-subtle">Medium · pending</p>
                    </div>
                    <div className="mt-2 rounded bg-surface-2 px-1.5 py-1 text-ink-subtle">Confirm · Edit · Dismiss</div>
                  </div>
                </div>
              </div>
              <p className="mt-2 text-2xs text-ink-subtle">
                Schematic of the workbench. The working version uses PDF.js and a resizable layout.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Corrections"
            title="One notice, itemised, with a resolution that sticks."
            description="Correction rounds are where permitting time disappears. CivicLayer makes the notice specific, links every item to evidence, and refuses to auto-close an item just because a new file arrived."
          />
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <FeatureCard icon={<Inbox className="h-4 w-4" aria-hidden />} title="Reviewer assembles the notice">
              Select confirmed findings, edit wording, group by department, add a manual item, set a due date. AI never sends a
              notice by itself.
            </FeatureCard>
            <FeatureCard icon={<MessagesSquare className="h-4 w-4" aria-hidden />} title="Applicant responds in context">
              Each item shows the drawing region and cited requirement. The applicant uploads a revision and writes a
              response; both are versioned.
            </FeatureCard>
            <FeatureCard icon={<RefreshCw className="h-4 w-4" aria-hidden />} title="Re-review is scoped">
              Applicable checks re-run against new versions. Previous findings remain until a reviewer resolves them, with a
              documented reason.
            </FeatureCard>
          </div>
          <div className="mt-6 rounded-card border border-line bg-surface p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
              <div>
                <p className="text-sm font-semibold text-ink">No silent resolution, no silent approval.</p>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
                  Uploading a revised document creates a new version and triggers a new review run. It does not remove a
                  confirmed finding, change a status, or issue anything. Those remain separate, authorised human actions.
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <SectionHeading
                eyebrow="Applicant side"
                title="Fewer surprise rejections."
                description="The portal explains requirements before submission and again during corrections, in plain language with the official citation available for anyone who wants it."
              />
              <div className="mt-5">
                <CheckList
                  items={[
                    "Document checklist driven by permit type and project scope, with required versus optional labels.",
                    "Autosaved application; submit is possible even when AI precheck findings remain, unless local policy says otherwise.",
                    "Per-item corrections with evidence, a response field, and revision upload.",
                    "Status history, target dates, and inspection results in one timeline.",
                  ]}
                />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/signup" className={buttonVariants({ variant: "primary" })}>
                  Create an applicant account
                </Link>
                <Link href="/product" className={buttonVariants({ variant: "secondary" })}>
                  Platform overview
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FeatureCard icon={<ClipboardCheck className="h-4 w-4" aria-hidden />} title="Completeness before submit" meta="Implemented">
                Missing fields and documents are listed with the requirement they satisfy.
              </FeatureCard>
              <FeatureCard icon={<FileSearch className="h-4 w-4" aria-hidden />} title="AI precheck, not a gate" meta="Implemented">
                Potential issues are advisory. The applicant can still submit; staff make the decision.
              </FeatureCard>
              <FeatureCard icon={<Sparkles className="h-4 w-4" aria-hidden />} title="Plan-set upload" meta="Implemented">
                PDF, PNG, and JPEG with signature validation, private storage, and processing progress.
              </FeatureCard>
              <FeatureCard icon={<Stamp className="h-4 w-4" aria-hidden />} title="Issuance and inspections" meta="Partial">
                Issued permits can request inspections and record results. Online payments are not implemented.
              </FeatureCard>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface-2/60 px-4 py-3 text-2xs text-ink-muted">
            <StatusPill kind="implemented">Implemented</StatusPill>
            <span>Lifecycle, intake, document review, rules, corrections, reviewer dispositions, audit.</span>
            <StatusPill kind="roadmap">Roadmap</StatusPill>
            <span>Online payments, certified mail, public notice, appeals workflow, automatic fee calculation.</span>
          </div>
        </Container>
      </section>

      <CallToAction
        title="Walk a permit from submission to inspection."
        description="Use the Cedarbrook demonstration to submit an application, review a finding with evidence, issue a correction, respond, issue the permit, and record an inspection result."
      />
    </>
  );
}
