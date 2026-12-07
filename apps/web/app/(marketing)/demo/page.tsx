import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, FlaskConical, Lock, ShieldAlert } from "lucide-react";
import { buttonVariants } from "@civiclayer/ui";
import { Container, PageHero, SectionHeading } from "@/components/marketing/page-parts";
import { LeadForm } from "@/components/marketing/lead-form";

export const metadata = {
  title: "Request a demo",
  description:
    "Walk the CivicLayer demonstration with synthetic Cedarbrook permits, documents, regulations, corrections, and inspections.",
};

const ACCOUNTS = [
  { email: "dana.whitfield@cedarbrook.gov", role: "Municipality administrator", sees: "Everything in Cedarbrook, settings, audit" },
  { email: "marcus.lee@cedarbrook.gov", role: "Department manager", sees: "Department queue, analytics, assignment" },
  { email: "priya.raman@cedarbrook.gov", role: "Plan reviewer", sees: "Assigned permits, review workbench, findings" },
  { email: "tasha.brooks@cedarbrook.gov", role: "Permit technician", sees: "Intake, permit list, assignment" },
  { email: "elena.ortiz@cedarbrook.gov", role: "Inspector", sees: "Inspection queue and results" },
  { email: "ruth.alvarez@cedarbrook.gov", role: "Read-only auditor", sees: "Records, audit log; no mutations" },
  { email: "jordan.reyes@example.com", role: "Applicant", sees: "Own applications, corrections, messages" },
  { email: "alex.chen@civiclayer.example", role: "Platform operator", sees: "Tenant list; no document access without grant" },
];

const INCLUDED = [
  "126 synthetic permits across the full lifecycle",
  "Generated architectural PDFs with extracted text and page boxes",
  "24 fictional regulations with effective dates and section citations",
  "Evidence-linked review findings and reviewer dispositions",
  "Correction notices, applicant responses, and resubmission",
  "Inspection records attached to issued permits",
  "Analytics computed from stored records",
  "Audit history with a verifiable hash chain",
];

export default function DemoPage() {
  return (
    <>
      <PageHero
        eyebrow="Demonstration"
        title="Walk a permit from submission to inspection."
        description="The Cedarbrook demonstration is a complete synthetic municipality. You can sign in as a reviewer, open a real finding with document evidence, send a correction, respond as an applicant, issue a permit, and record an inspection result."
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/login" className={buttonVariants({ variant: "primary" })}>
              Open the demonstration <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-2xs text-white/60">
              <Lock className="h-3 w-3" aria-hidden /> No real data · no live municipal connection
            </span>
          </div>
        }
      />

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="Request a walkthrough"
                title="Tell us what you want to see."
                description="This form is a preview. It validates locally and stops — it does not create a lead, send email, or schedule anything. To explore immediately, use a demonstration account below."
              />
              <div className="mt-6">
                <LeadForm kind="demo" />
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-card border border-line bg-surface p-5 shadow-card">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold text-ink">Self-serve demonstration accounts</p>
                  <span className="rounded-full border border-warning/20 bg-warning-soft px-2 py-0.5 text-2xs font-medium text-warning">Fictional</span>
                </div>
                <p className="mt-1 text-2xs leading-relaxed text-ink-subtle">
                  Shared password{" "}
                  <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-ink">Demo!Passw0rd</code>.
                  These accounts exist only in the local demonstration database.
                </p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-2xs">
                    <thead className="border-b border-line text-ink-subtle">
                      <tr>
                        <th scope="col" className="py-1.5 pr-2 font-medium">Account</th>
                        <th scope="col" className="py-1.5 pr-2 font-medium">Role</th>
                        <th scope="col" className="py-1.5 font-medium">Access</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line/70">
                      {ACCOUNTS.map((account) => (
                        <tr key={account.email}>
                          <td className="py-2 pr-2 align-top font-mono text-[10px] text-ink">{account.email}</td>
                          <td className="py-2 pr-2 align-top text-ink-muted">{account.role}</td>
                          <td className="py-2 align-top text-ink-subtle">{account.sees}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Link href="/login" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                  Go to sign in <ArrowRight className="h-3 w-3" aria-hidden />
                </Link>
              </div>

              <div className="rounded-card border border-line bg-surface p-5">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <FileText className="h-4 w-4 text-brand" aria-hidden /> What the demonstration includes
                </p>
                <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {INCLUDED.map((item) => (
                    <li key={item} className="flex items-start gap-1.5 text-2xs leading-relaxed text-ink-muted">
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-success" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-card border border-warning/20 bg-warning-soft p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <ShieldAlert className="h-4 w-4" aria-hidden /> Before you explore
                </p>
                <ul className="mt-2 space-y-1.5 text-2xs leading-relaxed text-ink-muted">
                  <li>• Do not enter real personal information or confidential documents.</li>
                  <li>• AI runs in local deterministic mode; no document leaves the machine.</li>
                  <li>• Email delivery, payments, and live municipal integrations are not enabled.</li>
                  <li>• The demo may be reset to its seeded state without notice.</li>
                </ul>
              </div>

              <div className="flex items-start gap-2 rounded-card border border-line bg-surface-2/60 p-4">
                <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-ink-subtle" aria-hidden />
                <p className="text-2xs leading-relaxed text-ink-muted">
                  This is not a sales environment. The demonstration exists to test whether the review workflow is useful,
                  legible, and trustworthy before anyone uses it on a real application.
                </p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="border-t border-line bg-surface py-14">
        <Container>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-semibold text-ink">Prefer to read first?</p>
              <p className="mt-0.5 text-xs text-ink-muted">
                The product page lists what is implemented, what is partial, and what is only a roadmap.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/product" className={buttonVariants({ variant: "secondary" })}>
                Capability status
              </Link>
              <Link href="/security" className={buttonVariants({ variant: "secondary" })}>
                Security model
              </Link>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
