import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Building2,
  ClipboardCheck,
  FileSearch,
  Gauge,
  GitBranch,
  Layers,
  ListChecks,
  Lock,
  RefreshCw,
  Scale,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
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
import { DashboardPreview } from "@/components/marketing/dashboard-preview";

export const metadata = {
  title: "Product",
  description:
    "CivicLayer connects municipal intake, document intelligence, deterministic rules, evidence-linked AI review, corrections, inspections, and analytics in one accountable workspace.",
};

const SURFACES = [
  {
    title: "Municipal staff workspace",
    body: "A dense operational queue, permit workspace, document review workbench, correction drafting, inspections, knowledge base, analytics, and audit history.",
    icon: Building2,
    status: "Implemented",
    kind: "implemented" as const,
    href: "/solutions/permitting",
  },
  {
    title: "Applicant portal",
    body: "Guided application, document checklist, AI precheck, corrections with evidence, messaging, inspections, and a clear status timeline. Mobile-first.",
    icon: Users,
    status: "Implemented",
    kind: "implemented" as const,
    href: "/signup",
  },
  {
    title: "Municipality administration",
    body: "Departments, permit types, forms, regulations, integrations, audit log, retention and AI policy. Some settings are read-only in the demonstration.",
    icon: ListChecks,
    status: "Partial",
    kind: "partial" as const,
    href: "/staff/settings",
  },
  {
    title: "Platform administration",
    body: "Tenant onboarding, service health, feature flags, and audited support access. Support access grants are designed but not enabled in this build.",
    icon: ShieldCheck,
    status: "Partial",
    kind: "partial" as const,
    href: "/platform",
  },
];

const CAPABILITIES: { capability: string; status: "Implemented" | "Partial" | "Roadmap"; note: string }[] = [
  { capability: "Permit lifecycle with role-gated transitions", status: "Implemented", note: "20 triggers; AI has no path to approval, denial, or issuance." },
  { capability: "Document upload, versions, checksums", status: "Implemented", note: "Private local storage; signature and size validation." },
  { capability: "PDF text and bounding-box extraction", status: "Implemented", note: "Own extractor, no OCR. Scanned pages are flagged and the pipeline abstains." },
  { capability: "Deterministic compliance rules", status: "Implemented", note: "16-rule fictional Cedarbrook library with units and applicability." },
  { capability: "Versioned regulation knowledge base", status: "Implemented", note: "Approval workflow, effective dates, section-level citations." },
  { capability: "Hybrid retrieval", status: "Partial", note: "Keyword BM25 plus a non-neural hashed embedding index; not a trained semantic model." },
  { capability: "AI review with evidence gates", status: "Implemented", note: "Local deterministic provider by default; hosted provider adapter exists but is unverified." },
  { capability: "Reviewer dispositions and reasoning", status: "Implemented", note: "Confirm, modify, dismiss, request information; decisions are audited." },
  { capability: "Correction notices and applicant responses", status: "Implemented", note: "Per-item resolution; uploading a file never auto-resolves a finding." },
  { capability: "Inspections", status: "Partial", note: "Scheduling, assignment, checklist, result, reinspection. No offline mobile mode or photo storage yet." },
  { capability: "Analytics and forecasting", status: "Partial", note: "Operational metrics from stored records; forecast is a 3-month moving-average baseline." },
  { capability: "Visual workflow builder", status: "Partial", note: "Validation, publish, test execution, and logs. No scheduled or event-driven triggers yet." },
  { capability: "Integrations", status: "Partial", note: "CSV and local storage verified. Accela, OpenGov, ArcGIS, Socrata, S3 are unverified against live sandboxes." },
  { capability: "Notifications", status: "Partial", note: "In-app notifications work; email is a console adapter, not SMTP delivery." },
  { capability: "OIDC / SAML single sign-on", status: "Roadmap", note: "Password auth and RBAC exist; enterprise SSO is not implemented." },
  { capability: "Business licensing, 311, public records, code enforcement", status: "Roadmap", note: "Extension points and data structures only. Not implemented." },
];

export default function ProductPage() {
  return (
    <>
      <PageHero
        eyebrow="Product"
        title="One accountable system for the work between an application and a decision."
        description="CivicLayer is not a chatbot bolted onto a permit database. It is a document-and-workflow layer that reads submitted plans, applies adopted requirements, explains what it found, and hands the decision to a person with the evidence attached."
        meta={
          <div className="flex flex-wrap gap-2">
            <Link href="/demo" className={buttonVariants({ variant: "primary" })}>
              Request a demo
            </Link>
            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center rounded-btn border border-white/20 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              Open the demonstration
            </Link>
          </div>
        }
      />

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Four surfaces"
            title="Designed for the people who do the work."
            description="Each surface has a different job, permission model, and density. Staff tools are desktop-first; the applicant experience is mobile-first and plain-language."
          />
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {SURFACES.map((surface) => (
              <div key={surface.title} className="rounded-card border border-line bg-surface p-5 shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <surface.icon className="h-4 w-4" aria-hidden />
                  </span>
                  <StatusPill kind={surface.kind}>{surface.status}</StatusPill>
                </div>
                <h3 className="mt-4 text-[17px] font-semibold tracking-[-0.01em] text-ink">{surface.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{surface.body}</p>
                <Link href={surface.href} className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                  Explore <ArrowRight className="h-3 w-3" aria-hidden />
                </Link>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="The core loop"
                title="A review that can be replayed."
                description="Every run records its inputs, rule versions, retrieved sections, model and prompt version, findings, and the human decisions that followed. That is what makes reliability measurable instead of asserted."
              />
              <div className="mt-6">
                <CheckList
                  items={[
                    "Deterministic checks run first and stay available with no LLM configured.",
                    "Retrieval is filtered by jurisdiction, permit type, scope, and effective date before ranking.",
                    "Findings pass a citation gate and an evidence gate before a reviewer sees them.",
                    "Re-running the same inputs is idempotent; retries do not duplicate findings.",
                    "Every disposition stores a reviewer, a reasoning note, and an audit event.",
                  ]}
                />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/security" className={buttonVariants({ variant: "secondary" })}>
                  Security model
                </Link>
                <Link href="/solutions/permitting" className={buttonVariants({ variant: "secondary" })}>
                  Permitting lifecycle
                </Link>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FeatureCard icon={<ScanLine className="h-4 w-4" aria-hidden />} title="Extract">
                Page text, bounding boxes, classifications, and structured fields with original values, units, and source
                locations.
              </FeatureCard>
              <FeatureCard icon={<Scale className="h-4 w-4" aria-hidden />} title="Apply">
                Deterministic rules for measurable limits; retrieval for the adopted section that applies.
              </FeatureCard>
              <FeatureCard icon={<Sparkles className="h-4 w-4" aria-hidden />} title="Explain">
                Findings state what was expected, what was found, where it came from, and what remains uncertain.
              </FeatureCard>
              <FeatureCard icon={<ClipboardCheck className="h-4 w-4" aria-hidden />} title="Decide">
                A reviewer confirms, edits, or dismisses. A separate authorised action approves, denies, or issues.
              </FeatureCard>
              <FeatureCard icon={<RefreshCw className="h-4 w-4" aria-hidden />} title="Correct">
                Selected findings become one notice with per-item resolution and a documented resubmission.
              </FeatureCard>
              <FeatureCard icon={<Gauge className="h-4 w-4" aria-hidden />} title="Measure">
                Stage durations, overdue work, correction categories, confirmation and dismissal rates, and cost per review.
              </FeatureCard>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Workspace"
            title="The queue, the document, and the requirement in one view."
            description="A static preview is shown below. The working demonstration computes its metrics from seeded records and lets you open a real review workbench."
          />
          <div className="mt-8">
            <DashboardPreview />
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Capability status"
            title="What is actually built — including what is not."
            description="This build is a working demonstration, not a shipped municipal product. The table below distinguishes implemented behaviour from partial and planned capability."
          />
          <div className="mt-8 overflow-x-auto rounded-card border border-line">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-medium">Capability</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">Notes and limitations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {CAPABILITIES.map((row) => (
                  <tr key={row.capability} className="bg-surface">
                    <td className="px-4 py-2.5 font-medium text-ink">{row.capability}</td>
                    <td className="px-4 py-2.5">
                      <StatusPill kind={row.status === "Implemented" ? "implemented" : row.status === "Partial" ? "partial" : "roadmap"}>
                        {row.status}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-2.5 text-xs leading-relaxed text-ink-muted">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr]">
            <div>
              <SectionHeading
                eyebrow="Architecture"
                title="Modular monolith today, extractable services tomorrow."
                description="The demonstration runs as one Next.js application with shared TypeScript packages: contracts, database, auth, rules engine, workflow engine, integrations, document intelligence, and UI."
              />
              <div className="mt-5 space-y-2 text-[13px] leading-relaxed text-ink-muted">
                <p>
                  Document processing and review run as durable database-backed jobs, claimed atomically. The production
                  target is PostgreSQL with pgvector and PostGIS, Redis/BullMQ for jobs, S3-compatible object storage, and a
                  separate Python service for extraction and model orchestration.
                </p>
                <p className="rounded-md border border-warning/20 bg-warning-soft px-3 py-2 text-2xs text-warning">
                  The shipped demonstration uses SQLite and an in-process worker. The Python/FastAPI service, Redis, and
                  Postgres deployment are not implemented in this build; they are documented migration targets.
                </p>
              </div>
            </div>
            <div className="rounded-card border border-line bg-surface p-5">
              <p className="text-2xs font-semibold uppercase tracking-wide text-ink-subtle">Repository shape</p>
              <pre className="mt-3 overflow-x-auto rounded-md bg-surface-2 p-3 text-2xs leading-relaxed text-ink-muted">
{`apps/web            Next.js App Router surfaces + API v1
packages/contracts  statuses, permissions, schemas
packages/database   schema, repository, analytics, jobs
packages/auth       password hashing, sessions, RBAC
packages/rules-engine
packages/workflow-engine
packages/integrations
packages/document-intelligence
packages/ui         design system`}
              </pre>
              <div className="mt-4 grid grid-cols-2 gap-2 text-2xs text-ink-muted">
                <span className="flex items-center gap-1.5"><Workflow className="h-3.5 w-3.5 text-brand" aria-hidden /> Durable jobs</span>
                <span className="flex items-center gap-1.5"><GitBranch className="h-3.5 w-3.5 text-brand" aria-hidden /> Versioned API</span>
                <span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5 text-brand" aria-hidden /> Tenant scoping</span>
                <span className="flex items-center gap-1.5"><Bot className="h-3.5 w-3.5 text-brand" aria-hidden /> Provider-agnostic AI</span>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <CallToAction
        title="See the review workbench with real seeded documents."
        description="The demonstration includes 126 synthetic Cedarbrook permits, extracted drawing pages, a fictional regulation library, review findings, corrections, inspections, and audit history. All data is simulated."
      />
    </>
  );
}
