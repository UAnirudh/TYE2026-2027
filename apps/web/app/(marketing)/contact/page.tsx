import Link from "next/link";
import { BookOpen, Building2, FlaskConical, Mail, ShieldAlert } from "lucide-react";
import { Container, PageHero, SectionHeading } from "@/components/marketing/page-parts";
import { LeadForm } from "@/components/marketing/lead-form";

export const metadata = {
  title: "Contact",
  description: "Talk to the CivicLayer team about permitting workflows, the demonstration, or a research conversation.",
};

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact"
        title="Start with the workflow, not the pitch."
        description="We are interested in how your reviewers spend their time, where corrections pile up, and what you would never trust a model to decide. The contact form is a preview in this build; no message is sent or stored."
      />

      <section className="py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
            <div>
              <SectionHeading
                eyebrow="Send a message"
                title="What would be useful to know?"
                description="Share as much or as little as you like. Please do not include real personal information, application documents, or credentials."
              />
              <div className="mt-6">
                <LeadForm kind="contact" />
              </div>
            </div>

            <div className="space-y-4">
              <div className="rounded-card border border-line bg-surface p-5">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <Building2 className="h-4 w-4 text-brand" aria-hidden /> A useful first conversation
                </p>
                <ul className="mt-3 space-y-2 text-2xs leading-relaxed text-ink-muted">
                  <li>• Which permit types consume the most review time</li>
                  <li>• How many correction rounds a typical application needs</li>
                  <li>• Which systems hold intake, documents, and inspection records</li>
                  <li>• What evidence staff need before they will trust a finding</li>
                  <li>• Which decisions must never be automated</li>
                </ul>
              </div>

              <div className="rounded-card border border-line bg-surface p-5">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <Mail className="h-4 w-4 text-brand" aria-hidden /> Email
                </p>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  A live deployment would publish a monitored address here. This demonstration does not operate a mailbox;
                  messages sent to an illustrative address would not be received.
                </p>
                <p className="mt-2 rounded-md bg-surface-2 px-2.5 py-2 font-mono text-2xs text-ink-subtle">
                  hello@civiclayer.example <span className="font-sans">(illustrative only)</span>
                </p>
              </div>

              <div className="rounded-card border border-warning/20 bg-warning-soft p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <ShieldAlert className="h-4 w-4" aria-hidden /> Sensitive information
                </p>
                <p className="mt-1.5 text-2xs leading-relaxed text-ink-muted">
                  Do not send security reports, personal data, or municipal documents through this form. There is no formal
                  vulnerability disclosure programme in this build. See the{" "}
                  <Link href="/security" className="font-medium text-brand hover:underline">
                    security page
                  </Link>{" "}
                  for what a production programme would require.
                </p>
              </div>

              <div className="rounded-card border border-line bg-surface-2/60 p-4">
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                  <FlaskConical className="h-4 w-4 text-brand" aria-hidden /> Prefer to explore?
                </p>
                <p className="mt-1.5 text-2xs leading-relaxed text-ink-muted">
                  Use the demonstration accounts to walk the full lifecycle without talking to anyone.
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  <Link href="/demo" className="font-medium text-brand hover:underline">
                    Demo instructions
                  </Link>
                  <Link href="/login" className="font-medium text-brand hover:underline">
                    Sign in
                  </Link>
                  <Link href="/product" className="inline-flex items-center gap-1 font-medium text-brand hover:underline">
                    <BookOpen className="h-3 w-3" aria-hidden /> Capability status
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
