import Link from "next/link";
import { ArrowRight, BookOpen, Building2, Compass, FileCheck2, Scale, Users } from "lucide-react";
import { buttonVariants } from "@civiclayer/ui";
import { CallToAction, CheckList, Container, FeatureCard, PageHero, SectionHeading } from "@/components/marketing/page-parts";

export const metadata = {
  title: "About",
  description:
    "Why CivicLayer exists, the principles behind it, and an honest account of what this demonstration is and is not.",
};

const PRINCIPLES = [
  {
    icon: FileCheck2,
    title: "Evidence before eloquence",
    body: "A finding that cannot point to a page, an excerpt, and an adopted section is not useful to a reviewer. We would rather abstain than write a confident paragraph with nothing behind it.",
  },
  {
    icon: Users,
    title: "Human authority is the product",
    body: "Automation should remove administrative drag, not legal judgement. Every decision that affects a person’s project stays with an accountable official.",
  },
  {
    icon: Scale,
    title: "Local rules are the hard part",
    body: "Municipal requirements are specific, amended, and sometimes contradictory. A generic model that knows “the building code” is not enough. The regulation layer has to be local, versioned, and reviewable.",
  },
  {
    icon: Compass,
    title: "Boring where it matters",
    body: "Predictable workflows, explicit states, durable jobs, append-only audit history. Government software should be legible to the people who inherit it.",
  },
  {
    icon: Building2,
    title: "Meet the system of record",
    body: "Replacing a city’s permitting system is a multi-year procurement. An intelligence layer that works alongside existing systems is a more realistic first step — and a more honest one.",
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title="A working hypothesis about how city hall gets faster."
        description="CivicLayer is an early-stage concept and a working demonstration, not a company with customers or certifications. We are testing one idea: that permitting can be accelerated without weakening the accountability of the decision."
      />

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start">
            <SectionHeading
              eyebrow="Why permitting"
              title="The bottleneck is not the form. It is the review."
              description="Most cities have moved applications online. The queue behind the form is still human: plans are read page by page, requirements are looked up by hand, corrections are written from scratch, and the same questions recur."
            />
            <div className="space-y-4 text-[14px] leading-relaxed text-ink-muted">
              <p>
                Y Combinator’s “AI for City Hall” request for startups highlighted building permits, licensing, public
                records, inspections, and 311 as an area where software could reduce administrative load. It also cited an
                estimate that cutting permit approval times could unlock significant municipal tax revenue. We treat that
                figure as a hypothesis from YC, not as verified market research.
              </p>
              <p>
                Public pilots in Bellevue and Seattle suggest that municipalities are willing to test AI-assisted review, and
                that early results can be meaningful. They also show the bar: accuracy has to be demonstrated, not asserted,
                and staff have to be able to check the machine’s work.
              </p>
              <p>
                That is the gap CivicLayer is aimed at. Not a chatbot that answers questions about the code, but a review layer
                that turns a submitted plan set into traceable, reviewer-ready work — and then gets out of the way of the
                decision.
              </p>
            </div>
          </div>

          <div className="mt-10 grid gap-3 rounded-card border border-line bg-surface-2/60 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Demonstration municipality", value: "Cedarbrook, WA" },
              { label: "Synthetic permits seeded", value: "126" },
              { label: "Synthetic document packages", value: "10" },
              { label: "Fictional regulations", value: "24" },
            ].map((fact) => (
              <div key={fact.label} className="rounded-md border border-line bg-surface px-3 py-2.5">
                <p className="text-2xs text-ink-subtle">{fact.label}</p>
                <p className="mt-1 text-sm font-semibold text-ink tnum">{fact.value}</p>
              </div>
            ))}
          </div>
          <p className="mt-2 text-2xs text-ink-subtle">
            Counts reflect the seeded demonstration database. Cedarbrook is fictional; its code, addresses, drawings, staff,
            and applicants are synthetic.
          </p>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Principles"
            title="What we optimise for."
            description="These are design commitments we can point to in the code, not values on a wall."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {PRINCIPLES.map((principle) => (
              <FeatureCard key={principle.title} icon={<principle.icon className="h-4 w-4" aria-hidden />} title={principle.title}>
                {principle.body}
              </FeatureCard>
            ))}
            <div className="rounded-card border border-dashed border-line-strong bg-app p-5">
              <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">What we are not</p>
              <ul className="mt-2 space-y-1.5 text-2xs leading-relaxed text-ink-muted">
                <li>• A replacement for a city’s system of record</li>
                <li>• An autonomous permitting authority</li>
                <li>• A certified or audited production service</li>
                <li>• A deployed municipal pilot</li>
              </ul>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <SectionHeading
                eyebrow="The demonstration"
                title="A whole municipality you can inspect."
                description="To make the review workflow testable, the build includes a fictional municipality with realistic structure: departments, permit types, applicants, documents, regulations, findings, corrections, inspections, and workflow definitions."
              />
              <div className="mt-5">
                <CheckList
                  items={[
                    "Reproducible seed script with deterministic content and clearly labelled synthetic data.",
                    "Synthetic architectural PDFs generated by the repository, including revision sets.",
                    "Fictional code sections with effective dates and adoption status.",
                    "Demo accounts for each role, with a shared demonstration password.",
                    "A safe reset command that deletes only the local demonstration database and storage.",
                  ]}
                />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/demo" className={buttonVariants({ variant: "primary" })}>
                  Explore the demo
                </Link>
                <Link href="/product" className={buttonVariants({ variant: "secondary" })}>
                  Capability status
                </Link>
              </div>
            </div>

            <div>
              <SectionHeading eyebrow="Research" title="Sources we build on." />
              <div className="mt-5 space-y-2">
                {[
                  {
                    title: "Y Combinator — Requests for Startups: AI for City Hall",
                    href: "https://www.ycombinator.com/rfs",
                    note: "Problem framing and economic hypothesis. YC’s revenue estimate is not independently verified here.",
                  },
                  {
                    title: "City of Seattle — How to get a permit",
                    href: "https://www.seattle.gov/construction-and-inspections/permits/how-do-you-get-a-permit",
                    note: "Reference workflow for intake, plan review, corrections, issuance, and inspection.",
                  },
                  {
                    title: "City of Bellevue — Govstream.ai innovation partnership",
                    href: "https://bellevuewa.gov/city-government/departments/ITD/innovation-programs/innovation-partnerships/innovation-partnership-govstreamai",
                    note: "City-reported pilot outcomes, used as context — not as CivicLayer results.",
                  },
                  {
                    title: "Seattle Innovation Hub — CivCheck proof-of-value",
                    href: "https://innovation-hub.seattle.gov/2026/06/17/ai-construction-permitting-seattle-civcheck-study/",
                    note: "City-reported accuracy figures from a separate product.",
                  },
                  {
                    title: "W3C — Web Content Accessibility Guidelines 2.2",
                    href: "https://www.w3.org/TR/WCAG22/",
                    note: "Accessibility target for public and staff interfaces.",
                  },
                  {
                    title: "NIST — AI Risk Management Framework",
                    href: "https://www.nist.gov/itl/ai-risk-management-framework",
                    note: "A framework for measurement, human oversight, and documented limitations.",
                  },
                ].map((source) => (
                  <a
                    key={source.href}
                    href={source.href}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-card border border-line bg-surface p-3.5 transition-colors hover:border-line-strong hover:bg-surface-2/50"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-[13px] font-medium text-ink">{source.title}</span>
                      <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-subtle" aria-hidden />
                    </span>
                    <span className="mt-1 block text-2xs leading-relaxed text-ink-muted">{source.note}</span>
                  </a>
                ))}
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-2xs text-ink-subtle">
                <BookOpen className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                Research documents in the repository record retrieval dates and limitations for each claim.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-14">
        <Container>
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { phase: "Now", title: "Intelligent permitting demonstration", body: "End-to-end lifecycle on synthetic data: intake, document review, rules, findings, corrections, issuance, inspections, analytics." },
              { phase: "Next", title: "Design-partner validation", body: "Measure reviewer time, false negatives, citation accuracy, correction rounds, and cost per review with authorised historical applications." },
              { phase: "Later", title: "Broader municipal operations", body: "Licensing, code enforcement, public records, and 311 — designed as extensions, not promised features." },
            ].map((item) => (
              <div key={item.phase}>
                <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-brand">{item.phase}</p>
                <h3 className="mt-1.5 text-[15px] font-semibold text-ink">{item.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <CallToAction
        title="If you run permitting, we would like to learn from you."
        description="The most useful conversation is not a feature request. It is a walkthrough of where your reviewers lose time and where you would not trust automation."
        primary={{ href: "/contact", label: "Start a conversation" }}
        secondary={{ href: "/demo", label: "See the demonstration" }}
      />
    </>
  );
}
