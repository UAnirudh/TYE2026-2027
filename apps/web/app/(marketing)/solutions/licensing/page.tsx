import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarClock, ClipboardList, FileSearch, Layers, RefreshCw, ShieldAlert } from "lucide-react";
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
  title: "Licensing (roadmap)",
  description:
    "Business licensing is a planned CivicLayer module. It is not implemented in the current demonstration build.",
};

export default function LicensingPage() {
  return (
    <>
      <PageHero
        eyebrow="Solutions · Licensing"
        title="Business licensing is a roadmap module — not part of this build."
        description="The same infrastructure that reviews building permits can support licence applications, renewals, and expiration tracking. We have designed the extension points, but we have not implemented or tested a licensing product. This page is explicit about that boundary."
        meta={<StatusPill kind="roadmap">Roadmap · not implemented</StatusPill>}
      />

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="Why licensing next"
                title="The same review primitives, a different permit type."
                description="Licence applications share the hard parts of permitting: documents that must be checked, requirements with effective dates, renewal deadlines, and decisions that need a human signature. Reusing the review layer is more credible than building a second silo."
              />
              <div className="mt-6">
                <CheckList
                  items={[
                    "Applications and renewals modelled as versioned records with status history.",
                    "Requirement sets per licence type, with effective dates and local amendments.",
                    "Document checklists and evidence-linked findings, using the existing workbench.",
                    "Expiration tracking with reminders and a renewal queue.",
                    "The same role model, audit chain, and tenant isolation.",
                  ]}
                />
              </div>
              <p className="mt-5 rounded-md border border-warning/20 bg-warning-soft px-3 py-2.5 text-2xs leading-relaxed text-warning">
                <strong className="font-semibold">Status:</strong> no licensing tables, routes, seed data, evaluation cases,
                or tests exist in this repository. The feature flag for licensing is disabled and the navigation is labelled
                as unavailable.
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-5">
              <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">What exists to build on</p>
              <div className="mt-3 space-y-3">
                {[
                  { icon: Layers, title: "Permit type configuration", body: "Codes, required documents, form schemas, SLA days, and fees are already data-driven." },
                  { icon: FileSearch, title: "Document intelligence", body: "Extraction, classification, field evidence, and the review workbench are permit-agnostic at the document level." },
                  { icon: RefreshCw, title: "Workflow engine", body: "A validated node/edge graph with deterministic execution and human approval nodes." },
                  { icon: BadgeCheck, title: "Rules engine", body: "Typed rules with units, applicability, and effective dates — reusable for licence conditions." },
                  { icon: CalendarClock, title: "Jobs and notifications", body: "Durable jobs and in-app notifications for reminders and renewals." },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                      <item.icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <div>
                      <p className="text-[13px] font-medium text-ink">{item.title}</p>
                      <p className="text-2xs leading-relaxed text-ink-subtle">{item.body}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Planned scope"
            title="A realistic first licensing release."
            description="We would not ship renewals, fees, and inspections at once. The first release would focus on new business licence applications and approvals, with renewals as a second step."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FeatureCard icon={<ClipboardList className="h-4 w-4" aria-hidden />} title="New licence application" meta="Planned">
              Guided intake, requirement checklist, document upload, and reviewer queue.
            </FeatureCard>
            <FeatureCard icon={<ShieldAlert className="h-4 w-4" aria-hidden />} title="Requirement rules" meta="Planned">
              Zoning, use, and local conditions evaluated as deterministic rules with citations.
            </FeatureCard>
            <FeatureCard icon={<CalendarClock className="h-4 w-4" aria-hidden />} title="Renewals and expiry" meta="Planned">
              Renewal windows, reminder jobs, expired-licence queue, and status history.
            </FeatureCard>
          </div>
          <p className="mt-5 text-2xs leading-relaxed text-ink-subtle">
            These are product intentions, not claims of capability. Nothing on this page should be read as a delivered
            feature, a certification, or a commitment to a release date.
          </p>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <div className="flex flex-col gap-4 rounded-card border border-line bg-surface-2/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-semibold text-ink">Looking for something that works today?</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                The permitting demonstration is complete enough to walk end to end, with synthetic records.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/solutions/permitting" className={buttonVariants({ variant: "primary" })}>
                Explore permitting <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/demo" className={buttonVariants({ variant: "secondary" })}>
                Request a demo
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <CallToAction
        title="Interested in the licensing roadmap?"
        description="Tell us how your municipality handles business licences today. We are researching the workflow before building it — and we will not present a roadmap item as a product."
        primary={{ href: "/contact", label: "Talk to us" }}
        secondary={{ href: "/product", label: "See what is built" }}
      />
    </>
  );
}
