import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Database,
  FileLock2,
  Fingerprint,
  KeyRound,
  Lock,
  ScrollText,
  ShieldCheck,
  ShieldQuestion,
  Trash2,
  Users,
} from "lucide-react";
import { CallToAction, Container, FeatureCard, PageHero, SectionHeading, StatusPill } from "@/components/marketing/page-parts";

export const metadata = {
  title: "Security & trust",
  description:
    "How CivicLayer approaches tenant isolation, authentication, document privacy, audit integrity, responsible AI, and accessibility — and what is not yet in place.",
};

const CONTROLS: { control: string; how: string; status: "Implemented" | "Partial" | "Roadmap"; kind: "implemented" | "partial" | "roadmap" }[] = [
  {
    control: "Authentication",
    how: "Email and password with scrypt hashing and per-user salts. Session tokens are random, stored hashed, and sent in an HTTP-only, SameSite=Lax cookie.",
    status: "Implemented",
    kind: "implemented",
  },
  {
    control: "Tenant isolation",
    how: "Tenant-owned rows carry a municipality ID. The active tenant and role come from the membership row, never from a request parameter. Access helpers check membership and record ownership.",
    status: "Implemented",
    kind: "implemented",
  },
  {
    control: "Role-based access",
    how: "An explicit role-to-permission matrix covers platform operators, administrators, managers, technicians, reviewers, inspectors, applicants, and auditors. Auditors are read-only.",
    status: "Implemented",
    kind: "implemented",
  },
  {
    control: "Audit integrity",
    how: "Each audit event is hash-chained to the previous event for that tenant. Verification recomputes the chain and reports the first broken link.",
    status: "Implemented",
    kind: "implemented",
  },
  {
    control: "Document storage",
    how: "Files live in private storage behind short-lived signed URLs, with immutable versions and SHA-256 checksums. The local driver is verified; the S3 driver is implemented but untested against a live bucket.",
    status: "Partial",
    kind: "partial",
  },
  {
    control: "Encryption in transit",
    how: "Production transport security depends on the deployment platform’s TLS termination. Local development runs over loopback HTTP.",
    status: "Partial",
    kind: "partial",
  },
  {
    control: "Encryption at rest",
    how: "Disk and object-store encryption are deployment responsibilities. The local demonstration database and files are not encrypted at rest.",
    status: "Roadmap",
    kind: "roadmap",
  },
  {
    control: "AI data handling",
    how: "The default provider is local and deterministic; no document leaves the machine. A hosted provider requires an explicit tenant authorisation flag and is not enabled by default. Tenant data is never used for training.",
    status: "Implemented",
    kind: "implemented",
  },
  {
    control: "Prompt-injection resistance",
    how: "Uploaded documents are treated as untrusted data. Known instruction patterns are detected and surfaced to staff; system and security instructions are never taken from document text.",
    status: "Partial",
    kind: "partial",
  },
  {
    control: "Malware scanning",
    how: "Uploads validate extension, MIME type, file signature, and size. An anti-virus scanning service is an infrastructure dependency and is not implemented.",
    status: "Roadmap",
    kind: "roadmap",
  },
  {
    control: "Rate limiting",
    how: "Database-backed per-IP limits on authentication, assistant, search, and export routes. In-process and per-deployment; not a substitute for an edge WAF.",
    status: "Partial",
    kind: "partial",
  },
  {
    control: "Retention and legal hold",
    how: "Retention years and legal-hold flags are stored per tenant. Automated deletion, hold enforcement, and export packaging are not implemented.",
    status: "Roadmap",
    kind: "roadmap",
  },
  {
    control: "Certifications",
    how: "CivicLayer does not hold SOC 2, FedRAMP, StateRAMP, ISO 27001, or any other certification, and does not claim one.",
    status: "Roadmap",
    kind: "roadmap",
  },
];

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security & trust"
        title="Public records deserve private-by-default engineering."
        description="CivicLayer is designed for documents that may contain personal information, plan details, and legal decisions. This page describes the controls that exist in the code, the ones that depend on deployment, and the ones that are not built yet."
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-2xs font-medium text-[#F3C27A]">
              <ShieldQuestion className="h-3.5 w-3.5" aria-hidden /> No certifications claimed
            </span>
            <span className="text-2xs text-white/45">Demonstration build · known limitations listed below</span>
          </div>
        }
      />

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
            <SectionHeading
              eyebrow="Principles"
              title="Security is a property of the workflow, not a page."
              description="The most important control in a permitting system is not a padlock icon. It is knowing who may see a record, who may change it, and what evidence exists for the change afterwards."
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <FeatureCard icon={<Users className="h-4 w-4" aria-hidden />} title="Least privilege">
                Applicants see their own records. Reviewers see their municipality. Auditors read. Platform operators cannot
                open tenant documents without an explicit, time-limited support grant — and that grant flow is not enabled in
                this build.
              </FeatureCard>
              <FeatureCard icon={<ScrollText className="h-4 w-4" aria-hidden />} title="Append-only history">
                Status changes, finding dispositions, corrections, and support access are audit events. The hash chain makes
                silent edits detectable.
              </FeatureCard>
              <FeatureCard icon={<FileLock2 className="h-4 w-4" aria-hidden />} title="Documents are private">
                No public bucket, no permanent URL, no raw document text in application logs. Signed URLs expire.
              </FeatureCard>
              <FeatureCard icon={<Bot className="h-4 w-4" aria-hidden />} title="AI is not an authority">
                Models do not receive database credentials, cannot execute shell commands, and cannot invoke a state
                transition that requires a human role.
              </FeatureCard>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Control status"
            title="What is implemented, partial, and not yet built."
            description="This table is intentionally unflattering. A security page that lists only aspirations is worse than no page at all."
          />
          <div className="mt-8 overflow-x-auto rounded-card border border-line">
            <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
              <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                <tr>
                  <th scope="col" className="w-[180px] px-4 py-2.5 font-medium">Control</th>
                  <th scope="col" className="px-4 py-2.5 font-medium">How it works</th>
                  <th scope="col" className="w-[130px] px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {CONTROLS.map((row) => (
                  <tr key={row.control}>
                    <td className="px-4 py-3 align-top font-medium text-ink">{row.control}</td>
                    <td className="px-4 py-3 align-top text-xs leading-relaxed text-ink-muted">{row.how}</td>
                    <td className="px-4 py-3 align-top">
                      <StatusPill kind={row.kind}>{row.status}</StatusPill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-2xs leading-relaxed text-ink-subtle">
            Automated checks and code review can find some classes of defect. Passing them does not make an application
            secure. A production deployment would require independent penetration testing, infrastructure hardening, a
            backup and recovery exercise, and a documented incident-response process.
          </p>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <SectionHeading
                eyebrow="Responsible AI"
                title="Boundaries that are enforced in code."
                description="AI in government is not just a model-quality problem. It is an authority problem. CivicLayer’s design keeps the model in an advisory role and makes that boundary a runtime check, not a policy statement."
              />
              <ul className="mt-6 space-y-3">
                {[
                  { icon: Lock, text: "AI cannot approve, deny, issue, revoke, or close a permit. Those transitions require an authorised human role." },
                  { icon: Fingerprint, text: "Findings are recommendations until a reviewer confirms, modifies, dismisses, or requests information." },
                  { icon: Database, text: "External model providers require explicit tenant authorisation; local deterministic inference is the default." },
                  { icon: Trash2, text: "Tenant documents are not used for model training. Retention and deletion are configuration, not an afterthought." },
                  { icon: ShieldCheck, text: "Citations must resolve to an adopted regulation section; evidence must exist in the cited document version." },
                ].map((item) => (
                  <li key={item.text} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand">
                      <item.icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    <p className="text-[13px] leading-relaxed text-ink-muted">{item.text}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <SectionHeading
                eyebrow="Accessibility"
                title="WCAG 2.2 AA is the target. Manual review is still required."
                description="Accessibility is a legal and ethical requirement for public services. The interface aims at WCAG 2.2 AA, but this build has not been through an independent accessibility audit."
              />
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {[
                  { title: "Keyboard first", body: "Visible focus, skip link, Escape to close overlays, and no keyboard traps in the staff shell." },
                  { title: "Semantic structure", body: "Landmarks, heading order, table headers, form labels, and error associations." },
                  { title: "Not colour alone", body: "Statuses include text and icons; severity never relies on a single hue." },
                  { title: "Text alternatives", body: "Charts and drawings have text summaries. Essential information is available without the canvas." },
                  { title: "Reduced motion", body: "Transitions are disabled when the operating system requests reduced motion." },
                  { title: "Responsive text", body: "No horizontal page scrolling at 360px; tables scroll inside their own container." },
                ].map((item) => (
                  <div key={item.title} className="rounded-card border border-line bg-surface p-4">
                    <p className="text-[13px] font-semibold text-ink">{item.title}</p>
                    <p className="mt-1 text-2xs leading-relaxed text-ink-muted">{item.body}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-2xs text-ink-subtle">
                Known gaps: the PDF workbench is inherently visual; an accessible, text-based evidence list is provided, but
                drawing annotation remains a manual-review area.
              </p>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-14">
        <Container>
          <div className="grid gap-6 md:grid-cols-[1.3fr_1fr] md:items-start">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">Reporting a security issue</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                This demonstration has no production users, no monitored security inbox, and no formal vulnerability
                disclosure programme. Do not send real municipal documents, personal information, or credentials through any
                form on this site. A production deployment would publish a disclosure policy, a security contact, and a
                response target before handling tenant data.
              </p>
            </div>
            <div className="rounded-card border border-line bg-surface-2/60 p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <KeyRound className="h-3.5 w-3.5" aria-hidden /> For a real pilot
              </p>
              <ul className="mt-2 space-y-1.5 text-2xs leading-relaxed text-ink-muted">
                <li>• Independent penetration test and threat model</li>
                <li>• Backup, restore, and incident-response exercises</li>
                <li>• Data-processing agreement and AI provider review</li>
                <li>• Accessibility audit with assistive-technology users</li>
                <li>• Records-retention and public-records review</li>
              </ul>
              <Link href="/demo" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                Discuss a pilot <ArrowRight className="h-3 w-3" aria-hidden />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <CallToAction
        title="Security questions are welcome before a pilot."
        description="We would rather answer hard questions about tenant isolation, retention, and AI data handling before a municipal pilot than after one."
        primary={{ href: "/contact", label: "Contact us" }}
        secondary={{ href: "/product", label: "See the architecture" }}
      />
    </>
  );
}
