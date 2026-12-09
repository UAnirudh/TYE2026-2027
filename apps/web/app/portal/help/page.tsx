import type { Metadata } from "next";
import Link from "next/link";
import { FileUp, LifeBuoy, MessageSquare, ShieldCheck } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@civiclayer/ui";
import { requireApplicant } from "@/lib/auth";

export const metadata: Metadata = { title: "Help centre" };
export const dynamic = "force-dynamic";

const FAQS: { question: string; answer: React.ReactNode }[] = [
  {
    question: "How do I answer a correction notice?",
    answer: (
      <>
        Open the application, select <strong>Corrections</strong>, and read each cited item. Upload the revised document on
        the <strong>Documents</strong> step, then send your response. A response does not approve the application; it
        returns the file to the reviewer.
      </>
    ),
  },
  {
    question: "Why can I not upload my plan?",
    answer: (
      <>
        Uploads accept PDF, PNG, and JPEG files up to 20 MB. A document that is too large, has the wrong type, or fails a
        safety check is rejected before it is stored. Check the format and size, then try again, or contact the permit
        office if the problem continues.
      </>
    ),
  },
  {
    question: "Does the assistant decide my application?",
    answer: (
      <>
        No. The assistant and the review checks produce information for a person. Only an authorised municipal staff member
        can record a decision, and every decision keeps the reason and the supporting record.
      </>
    ),
  },
  {
    question: "What does “needs verification” mean?",
    answer: (
      <>
        It means a value or a document condition was read automatically but a person has not checked it. The value may be
        wrong. Review the cited page and correct the application if the information is not accurate.
      </>
    ),
  },
  {
    question: "Where can I see the status of my application?",
    answer: (
      <>
        The application page shows its current status, the steps completed, scheduled inspections, and any open
        corrections. The status shown there is the official record for this demonstration tenant.
      </>
    ),
  },
];

export default async function PortalHelpPage() {
  await requireApplicant();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader
        title="Help centre"
        description="How to submit, correct, and follow an application in this demonstration portal."
        actions={<Badge tone="neutral">Demonstration build</Badge>}
      />

      <div className="rounded-card border border-warning/25 bg-warning-soft/40 p-3 text-xs leading-relaxed text-ink">
        <p className="font-medium">This is a fictional demonstration tenant.</p>
        <p className="mt-0.5 text-ink-muted">
          There is no live support desk, and nothing here is legal advice. Do not upload real personal information or
          private records.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Documents</CardTitle>
            <FileUp className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Link href="/portal/applications" className="block text-brand hover:underline">
              Upload a revised plan
            </Link>
            <p className="text-ink-muted">Use the Documents step of the application. Each upload is a new, kept version.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Messages</CardTitle>
            <MessageSquare className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Link href="/portal/messages" className="block text-brand hover:underline">
              Open the message centre
            </Link>
            <p className="text-ink-muted">Correction notices and staff messages appear here and on the application.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Oversight</CardTitle>
            <ShieldCheck className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Link href="/docs/limitations" className="block text-brand hover:underline">
              Known limitations
            </Link>
            <p className="text-ink-muted">What the automatic checks can and cannot do in this build.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Common questions</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Behaviour you can check in this portal.</p>
          </div>
          <LifeBuoy className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <CardContent className="space-y-2">
          {FAQS.map((faq) => (
            <details key={faq.question} className="rounded-lg border border-line">
              <summary className="cursor-pointer list-none px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-surface-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 [&::-webkit-details-marker]:hidden">
                {faq.question}
              </summary>
              <div className="border-t border-line px-3.5 py-3 text-xs leading-relaxed text-ink-muted">{faq.answer}</div>
            </details>
          ))}
        </CardContent>
      </Card>

      <p className="text-2xs leading-relaxed text-ink-subtle">
        This help page is part of the synthetic CivicLayer demonstration. It does not describe a real municipality&apos;s
        procedures or service levels.
      </p>
    </div>
  );
}
