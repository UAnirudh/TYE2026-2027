import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  FileSearch,
  FileStack,
  Gauge,
  GitBranch,
  Landmark,
  Layers,
  Lock,
  MessageSquareWarning,
  RefreshCw,
  Scale,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Workflow,
} from "lucide-react";
import { buttonVariants } from "@civiclayer/ui";
import { CallToAction, CheckList, Container, Eyebrow, FeatureCard, SectionHeading } from "@/components/marketing/page-parts";
import { DashboardPreview, FindingPreview } from "@/components/marketing/dashboard-preview";

export const metadata = {
  title: "CivicLayer — Move projects forward. Not paperwork.",
  description:
    "CivicLayer helps municipalities review applications, resolve compliance issues, and deliver public services faster through accountable AI.",
};

const STEPS = [
  {
    title: "Intake with a real checklist",
    body: "Applicants see the documents and fields the municipality actually requires, configured per permit type, with autosave and a completeness check before submission.",
    icon: ClipboardCheck,
  },
  {
    title: "Document intelligence, not guesswork",
    body: "PDFs are parsed into pages, text boxes, and extracted fields. Every measurement keeps its page, excerpt, and bounding box so it can be checked.",
    icon: ScanLine,
  },
  {
    title: "Rules and retrieval together",
    body: "Deterministic rules evaluate what can be computed safely. Retrieval finds the adopted regulation section that applies, with effective dates and versions.",
    icon: Scale,
  },
  {
    title: "A person makes the decision",
    body: "Findings arrive as recommendations. Reviewers confirm, edit, or dismiss each one. Approval, denial, and issuance always require an authorised human action.",
    icon: BadgeCheck,
  },
];

const PROBLEMS = [
  {
    title: "Fragmented systems",
    body: "Intake, plan review, fees, and inspections live in different tools. Staff re-key the same project facts and applicants repeat themselves.",
    icon: Layers,
  },
  {
    title: "Correction cycles that loop",
    body: "Incomplete submittals and unclear comments turn one review into three. Each round adds days and another queue entry.",
    icon: RefreshCw,
  },
  {
    title: "Regulations that drift",
    body: "Amendments, effective dates, and local exceptions are hard to track. A citation that was right last year may not be right today.",
    icon: Scale,
  },
  {
    title: "Invisible workload",
    body: "Managers cannot see where files are stuck, who is overloaded, or which requirements generate the most corrections.",
    icon: Gauge,
  },
];

const OUTCOMES = [
  ["Requirement appears satisfied", "Success", "The document supports the requirement; still reviewer-visible."],
  ["Potential noncompliance", "Attention", "A measurable difference with cited evidence and a regulation section."],
  ["Missing information", "Action", "A required field or document is absent. Never inferred to fill a gap."],
  ["Not applicable", "Neutral", "The requirement does not apply to this scope or permit type."],
  ["Unable to determine", "Unverified", "No reliable evidence. The system abstains rather than guessing."],
];

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#0B1730] pb-24 pt-14 text-white sm:pb-28 sm:pt-20">
        <div className="surface-grid absolute inset-0 opacity-[0.15]" aria-hidden />
        <div className="absolute -right-32 top-10 h-80 w-80 rounded-full bg-brand/20 blur-3xl" aria-hidden />
        <Container className="relative">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-2xs font-medium text-white/70">
              <span className="h-1.5 w-1.5 rounded-full bg-[#7DA2FF]" aria-hidden />
              AI-native municipal operations · starting with permitting
            </span>
            <h1 className="mt-5 text-[40px] font-semibold leading-[1.04] tracking-[-0.04em] sm:text-[56px] lg:text-[64px]">
              Move projects forward.
              <br />
              <span className="text-white/55">Not paperwork.</span>
            </h1>
            <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-white/70 sm:text-base">
              CivicLayer helps municipalities review applications, resolve compliance issues, and deliver public services
              faster through accountable AI. Every recommendation links to a document region and an adopted regulation —
              and a person still decides.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/demo" className={buttonVariants({ variant: "primary", size: "lg" })}>
                Request a demo <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link
                href="/product"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-btn border border-white/20 px-5 text-[15px] font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                Explore the platform
              </Link>
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-white/45">
              <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3" aria-hidden /> Human authority by design</span>
              <span className="inline-flex items-center gap-1"><FileSearch className="h-3 w-3" aria-hidden /> Evidence-linked findings</span>
              <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" aria-hidden /> Fictional Cedarbrook demo</span>
            </p>
          </div>
        </Container>
      </section>

      {/* Dashboard preview */}
      <div className="relative mx-auto -mt-16 w-full max-w-6xl px-4 sm:-mt-20 sm:px-6 lg:px-8">
        <DashboardPreview />
      </div>

      {/* Problem */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="The problem"
                title="Permitting is not short of software. It is short of traceable decisions."
                description="Most municipalities already have a system of record. What they lack is a reliable way to turn documents and regulations into work that staff can verify quickly — without replacing the systems they run on."
              />
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/solutions/permitting" className={buttonVariants({ variant: "secondary" })}>
                  How permitting works today <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {PROBLEMS.map((problem) => (
                <FeatureCard key={problem.title} icon={<problem.icon className="h-4 w-4" aria-hidden />} title={problem.title}>
                  {problem.body}
                </FeatureCard>
              ))}
            </div>
          </div>

          <div className="mt-10 rounded-card border border-line bg-surface-2/60 p-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="max-w-xl">
                <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-ink-subtle">Early public-sector evidence</p>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  Two Puget Sound pilots reported promising early results for AI-assisted permitting. These are
                  city-reported findings from other products, not CivicLayer outcomes, and we have not independently
                  verified them.
                </p>
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-3 text-center sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
                {[
                  { value: "3×", label: "more complete first submissions", source: "Bellevue / Govstream.ai" },
                  { value: "96%", label: "required documents identified", source: "Bellevue / Govstream.ai" },
                  { value: "152h", label: "estimated monthly staff time saved", source: "Bellevue / Govstream.ai" },
                  { value: "87%", label: "intake completeness accuracy", source: "Seattle / CivCheck" },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-md border border-line bg-surface px-3 py-2.5">
                    <p className="text-xl font-semibold tracking-[-0.02em] text-ink tnum">{stat.value}</p>
                    <p className="mt-0.5 text-2xs leading-tight text-ink-muted">{stat.label}</p>
                    <p className="mt-1 text-[10px] text-ink-subtle">{stat.source}</p>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-3 text-2xs text-ink-subtle">
              Sources:{" "}
              <a
                href="https://bellevuewa.gov/city-government/departments/ITD/innovation-programs/innovation-partnerships/innovation-partnership-govstreamai"
                className="text-brand hover:underline"
                rel="noreferrer"
                target="_blank"
              >
                City of Bellevue innovation partnership
              </a>{" "}
              and{" "}
              <a
                href="https://innovation-hub.seattle.gov/2026/06/17/ai-construction-permitting-seattle-civcheck-study/"
                className="text-brand hover:underline"
                rel="noreferrer"
                target="_blank"
              >
                Seattle Innovation Hub, June 17, 2026
              </a>
              . Figures are as published by the cities; no independent audit is claimed.
            </p>
          </div>
        </Container>
      </section>

      {/* How it works */}
      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="How CivicLayer works"
            title="Four layers between an application and a decision."
            description="Each layer has a narrow job, an auditable output, and a clear failure mode. When evidence is missing, the system says so instead of filling the gap."
          />
          <ol className="mt-10 grid gap-4 md:grid-cols-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative rounded-card border border-line bg-app p-5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-brand text-white">
                    <step.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums text-ink-subtle">0{index + 1}</span>
                </div>
                <h3 className="mt-4 text-sm font-semibold text-ink">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-start gap-2 text-xs text-ink-subtle">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            Deterministic checks run without a language model. AI assists with retrieval and explanation; it never issues a
            permit or closes a case.
          </p>
        </Container>
      </section>

      {/* Applicant experience */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <SectionHeading
                eyebrow="Applicant experience"
                title="Plain language, a real checklist, and no silent dead ends."
                description="Residents, contractors, and architects should not need to decode municipal jargon to submit a complete application. The portal explains what is required, why, and what happens next."
              />
              <div className="mt-6">
                <CheckList
                  items={[
                    "An autosaving application with a document checklist generated from the permit type, not a generic upload box.",
                    "An AI precheck that lists missing information and potential issues with evidence — and never blocks submission by itself.",
                    "Corrections delivered in the portal, each linked to the drawing region and the cited requirement.",
                    "Status, next steps, and inspection history in one place, with accessible tables and text alternatives.",
                  ]}
                />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/signup" className={buttonVariants({ variant: "primary" })}>
                  Try the applicant flow
                </Link>
                <Link href="/solutions/permitting" className={buttonVariants({ variant: "secondary" })}>
                  See the correction loop
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="absolute -inset-3 rounded-card bg-surface-2/70" aria-hidden />
              <div className="relative rounded-card border border-line bg-surface p-4 shadow-card">
                <div className="flex items-center justify-between border-b border-line pb-3">
                  <div>
                    <p className="text-2xs text-ink-subtle">My application</p>
                    <p className="text-sm font-semibold text-ink">ADU at 27 Juniper Way</p>
                  </div>
                  <span className="rounded-full border border-warning/20 bg-warning-soft px-2 py-0.5 text-2xs font-medium text-warning">
                    Action needed
                  </span>
                </div>
                <ol className="mt-3 space-y-3">
                  {[
                    { label: "Submitted", detail: "Dec 2 · complete checklist", state: "done" },
                    { label: "AI precheck", detail: "2 potential issues found", state: "done" },
                    { label: "Reviewer decision", detail: "Corrections requested Dec 8", state: "current" },
                    { label: "Resubmit and re-review", detail: "Upload revised site plan", state: "next" },
                  ].map((step) => (
                    <li key={step.label} className="flex gap-2.5">
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] ${
                          step.state === "done"
                            ? "bg-success-soft text-success"
                            : step.state === "current"
                              ? "bg-warning-soft text-warning"
                              : "bg-surface-2 text-ink-subtle"
                        }`}
                        aria-hidden
                      >
                        {step.state === "done" ? "✓" : step.state === "current" ? "!" : "·"}
                      </span>
                      <div>
                        <p className="text-xs font-medium text-ink">{step.label}</p>
                        <p className="text-2xs text-ink-subtle">{step.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 rounded-md border border-line bg-surface-2/60 p-3">
                  <p className="flex items-center gap-1.5 text-2xs font-semibold text-ink">
                    <MessageSquareWarning className="h-3.5 w-3.5 text-warning" aria-hidden /> Correction 1 of 3
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">North side setback is 4.0 ft. The adopted standard requires 5 ft.</p>
                  <p className="mt-1.5 text-2xs text-brand">CDC 12.14.030 · site plan page 2</p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="rounded border border-line bg-surface px-2 py-1 text-2xs text-ink-muted">View evidence</span>
                    <span className="rounded bg-brand px-2 py-1 text-2xs font-medium text-white">Upload revision</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Staff workflows / evidence */}
      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="AI-assisted staff workflows"
                title="The review workbench is the product."
                description="A three-panel workspace keeps the document, the finding, and the regulation in view at once. Click a finding and the relevant page and evidence region come forward."
              />
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <FeatureCard icon={<FileSearch className="h-4 w-4" aria-hidden />} title="Evidence, not prose">
                  Page numbers, extracted excerpts, and bounding boxes. Findings without verifiable evidence are rejected or
                  marked unable to determine.
                </FeatureCard>
                <FeatureCard icon={<Scale className="h-4 w-4" aria-hidden />} title="Citation gate">
                  Every cited section must exist, be adopted, and apply to the permit type and effective date.
                </FeatureCard>
                <FeatureCard icon={<Workflow className="h-4 w-4" aria-hidden />} title="Correction drafting">
                  Reviewers select confirmed findings, edit the wording, group by department, and send one clear notice.
                </FeatureCard>
                <FeatureCard icon={<Sparkles className="h-4 w-4" aria-hidden />} title="Configurable agents">
                  Intake, classification, extraction, retrieval, review, and drafting agents have scoped inputs, outputs, and
                  permissions.
                </FeatureCard>
              </div>
            </div>
            <div>
              <FindingPreview />
              <p className="mt-3 text-2xs text-ink-subtle">
                Example rendering from a synthetic Cedarbrook site plan. Coordinates and citations exist only because the
                demonstration document and regulation fixtures support them.
              </p>
            </div>
          </div>
        </Container>
      </section>

      {/* Human oversight */}
      <section className="relative overflow-hidden bg-[#0B1730] py-16 text-white sm:py-20">
        <div className="hairline-grid absolute inset-0 opacity-[0.08]" aria-hidden />
        <Container className="relative">
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-start">
            <div>
              <SectionHeading
                tone="light"
                eyebrow="Evidence and human oversight"
                title="AI recommends. People decide."
                description="A municipal permit is a legal decision. CivicLayer is designed so automation can do administrative work without ever becoming the decision-maker."
              />
              <div className="mt-6">
                <CheckList
                  tone="dark"
                  items={[
                    "No autonomous approval, denial, issuance, revocation, or case closure — enforced by the state machine and role checks.",
                    "Every finding is pending until a reviewer confirms, modifies, dismisses, or requests more information.",
                    "Confirmed findings do not disappear when a new file is uploaded; resolution requires a documented decision.",
                    "The assistant cites approved sources and states when it cannot determine an answer.",
                  ]}
                />
              </div>
            </div>
            <div className="rounded-card border border-white/10 bg-white/[0.04] p-5">
              <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-white/45">Assessment outcomes</p>
              <div className="mt-3 divide-y divide-white/10">
                {OUTCOMES.map(([outcome, tone, detail]) => (
                  <div key={outcome} className="flex items-start justify-between gap-4 py-2.5">
                    <div>
                      <p className="text-[13px] font-medium text-white">{outcome}</p>
                      <p className="mt-0.5 text-2xs leading-relaxed text-white/50">{detail}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[10px] text-white/60">{tone}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 border-t border-white/10 pt-3 text-2xs leading-relaxed text-white/45">
                No uncalibrated confidence score is presented as a probability. Evidence quality and explicit uncertainty
                labels are used instead.
              </p>
            </div>
          </div>
        </Container>
      </section>

      {/* Integration */}
      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
            <div>
              <SectionHeading
                eyebrow="Integration architecture"
                title="An intelligence layer, not a forced migration."
                description="CivicLayer can stand alone for a pilot or sit alongside an existing system of record. Adapters normalise records, documents, and status so the review layer does not depend on one vendor."
              />
              <div className="mt-5">
                <CheckList
                  items={[
                    "Versioned REST API for permits, findings, corrections, knowledge, workflows, analytics, and audits.",
                    "Adapters for CSV, S3-compatible storage, Socrata, ArcGIS, SMTP, Accela, and OpenGov interfaces.",
                    "Idempotent sync jobs, external record IDs, conflict detection, and integration health.",
                    "Credentials encrypted at rest; no production municipal calls without authorisation.",
                  ]}
                />
              </div>
              <p className="mt-4 rounded-md border border-warning/20 bg-warning-soft px-3 py-2 text-2xs leading-relaxed text-warning">
                Accela, OpenGov, ArcGIS, Socrata, and S3 adapters are implemented against documented interfaces but have not
                been tested against a live municipal sandbox in this build. CSV and local storage are verified.
              </p>
            </div>

            <div className="rounded-card border border-line bg-surface p-5 shadow-card">
              <div className="grid grid-cols-[1fr_auto_1.15fr_auto_1fr] items-center gap-2">
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-subtle">Existing systems</p>
                  {["Accela", "OpenGov", "ArcGIS", "Socrata", "S3 / files"].map((item) => (
                    <div key={item} className="rounded-md border border-line bg-surface-2 px-2 py-1.5 text-2xs text-ink-muted">
                      {item}
                    </div>
                  ))}
                </div>
                <div className="flex h-full items-center text-ink-subtle" aria-hidden>
                  <GitBranch className="h-4 w-4" />
                </div>
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-brand">CivicLayer</p>
                  {["Adapter normalisation", "Document intelligence", "Rules + retrieval", "Review & corrections", "Audit chain"].map((item) => (
                    <div key={item} className="rounded-md border border-brand/20 bg-brand-soft px-2 py-1.5 text-2xs font-medium text-brand">
                      {item}
                    </div>
                  ))}
                </div>
                <div className="flex h-full items-center text-ink-subtle" aria-hidden>
                  <GitBranch className="h-4 w-4" />
                </div>
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-subtle">People</p>
                  {["Applicants", "Reviewers", "Inspectors", "Managers", "Auditors"].map((item) => (
                    <div key={item} className="rounded-md border border-line bg-surface px-2 py-1.5 text-2xs text-ink-muted">
                      {item}
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-md bg-surface-2 px-3 py-2 text-2xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5"><Landmark className="h-3.5 w-3.5" aria-hidden /> Municipality stays the system of record</span>
                <span className="font-medium text-ink">API v1</span>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Security */}
      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <SectionHeading
              eyebrow="Security and accessibility"
              title="Built for public records, public trust, and public access."
              description="Government documents are sensitive by default. The architecture starts from tenant isolation, private storage, and an audit trail, then adds accessibility as a product requirement rather than a retrofit."
            />
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: Lock, title: "Tenant isolation", body: "Every tenant-owned row carries a municipality ID. Membership is checked on every request; browser-supplied tenant IDs are never trusted." },
                { icon: ShieldCheck, title: "Audit integrity", body: "Events are hash-chained per tenant. Editing or deleting one breaks verification for everything after it." },
                { icon: FileStack, title: "Private documents", body: "Private object storage, short-lived signed URLs, immutable versions, checksums, and no raw document text in logs." },
                { icon: ScanLine, title: "Upload safety", body: "Extension, MIME, signature, and size validation. Malware scanning is an infrastructure dependency and is not claimed as complete." },
                { icon: BadgeCheck, title: "Responsible AI", body: "Prompt injection in documents is detected and ignored. External model providers require explicit tenant authorisation." },
                { icon: Building2, title: "WCAG 2.2 AA intent", body: "Keyboard paths, visible focus, semantic tables, text alternatives, reduced motion, and no colour-only status." },
              ].map((item) => (
                <div key={item.title} className="rounded-card border border-line bg-app p-4">
                  <item.icon className="h-4 w-4 text-brand" aria-hidden />
                  <h3 className="mt-2 text-[13px] font-semibold text-ink">{item.title}</h3>
                  <p className="mt-1 text-2xs leading-relaxed text-ink-muted">{item.body}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2 rounded-card border border-line bg-surface-2/60 px-4 py-3 text-2xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
            <p>
              CivicLayer does not claim SOC 2, FedRAMP, or any other certification. This is a demonstration build with known
              limitations.
            </p>
            <Link href="/security" className="inline-flex shrink-0 items-center gap-1 font-medium text-brand hover:underline">
              Read the security model <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          </div>
        </Container>
      </section>

      <CallToAction />
    </>
  );
}
