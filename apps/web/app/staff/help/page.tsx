import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Keyboard, LifeBuoy, ScrollText } from "lucide-react";
import { Badge, Card, CardContent, CardHeader, CardTitle, Kbd, PageHeader } from "@civiclayer/ui";
import { requireStaff } from "@/lib/auth";
import { DemoNotice } from "@/components/admin/shared";

export const metadata: Metadata = { title: "Help centre" };
export const dynamic = "force-dynamic";

const FAQS: { question: string; answer: React.ReactNode }[] = [
  {
    question: "Can the AI approve, deny, or issue a permit?",
    answer: (
      <>
        No. The review pipeline produces recommendations only. Every disposition is recorded by a signed-in person, and
        the legal decision transitions require an authorised role. There is no code path from the AI provider to the
        approval endpoint.
      </>
    ),
  },
  {
    question: "How is a finding tied to evidence?",
    answer: (
      <>
        A finding stores the regulation section, the document version, page number, an exact excerpt, and normalised
        bounding-box coordinates when the PDF has a text layer. If the coordinates cannot be verified, the UI shows no
        highlight rather than inventing one. Open a permit&apos;s review workbench to follow a finding into the drawing.
      </>
    ),
  },
  {
    question: "What happens with scanned or unreadable pages?",
    answer: (
      <>
        Extraction records the failure and marks the page as lacking a text layer. The pipeline abstains from checks that
        require that content instead of guessing. OCR is not implemented in this build; it is listed as a limitation.
      </>
    ),
  },
  {
    question: "Why did the assistant refuse to answer?",
    answer: (
      <>
        The assistant only answers from approved, effective regulation sections in your municipality. When retrieval finds
        no supporting passage it says it cannot determine the answer. That abstention is intentional — a confident
        citation that does not exist would be worse than no answer.
      </>
    ),
  },
  {
    question: "Do uploaded documents leave this computer?",
    answer: (
      <>
        In the default local mode, no. The deterministic provider makes no network calls. External OpenAI-compatible
        providers require both an environment configuration and explicit tenant authorisation, and the document-processing
        gate refuses to forward document text otherwise.
      </>
    ),
  },
  {
    question: "How do I reset the demonstration data?",
    answer: (
      <>
        From the repository root, run <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px]">bun run db:reset</code>{" "}
        and reseed with <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px]">bun run db:seed</code>. This
        deletes the local demonstration database and stored documents; never run it against a system holding real records.
      </>
    ),
  },
];

export default async function HelpPage() {
  await requireStaff();
  return (
    <div className="space-y-5">
      <PageHeader
        title="Help centre"
        description="How the workspace behaves, what the AI may and may not do, and where the evidence lives."
        actions={<Badge tone="neutral">Demonstration build</Badge>}
      />

      <DemoNotice>
        This is a fictional demonstration tenant. There is no live support desk, and nothing on this page is legal advice
        or a substitute for your jurisdiction&apos;s adopted procedures.
      </DemoNotice>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Explore the product</CardTitle>
            <BookOpen className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Link href="/staff/permits" className="block text-brand hover:underline">
              Permit queue and review workbench
            </Link>
            <Link href="/staff/knowledge" className="block text-brand hover:underline">
              Regulation knowledge base
            </Link>
            <Link href="/staff/evaluations" className="block text-brand hover:underline">
              Evaluation centre
            </Link>
            <Link href="/staff/workflows" className="block text-brand hover:underline">
              Workflow builder
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Oversight</CardTitle>
            <ScrollText className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Link href="/staff/audit" className="block text-brand hover:underline">
              Verify the audit hash chain
            </Link>
            <Link href="/staff/settings" className="block text-brand hover:underline">
              Roles, retention, and AI policy
            </Link>
            <Link href="/staff/analytics" className="block text-brand hover:underline">
              Operational analytics
            </Link>
            <span className="block text-ink-subtle">Ask the assistant with ⌘J or Ctrl+J.</span>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Keyboard</CardTitle>
            <Keyboard className="h-4 w-4 text-ink-subtle" aria-hidden />
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-ink-muted">
            <p className="flex items-center justify-between gap-2">
              Command palette <span className="flex gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
            </p>
            <p className="flex items-center justify-between gap-2">
              Quick search <Kbd>/</Kbd>
            </p>
            <p className="flex items-center justify-between gap-2">
              Assistant drawer <span className="flex gap-1"><Kbd>⌘</Kbd><Kbd>J</Kbd></span>
            </p>
            <p className="flex items-center justify-between gap-2">
              Close overlay <Kbd>Esc</Kbd>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Common questions</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">Behaviour you can verify in the running application.</p>
          </div>
          <LifeBuoy className="h-4 w-4 text-ink-subtle" aria-hidden />
        </CardHeader>
        <CardContent className="space-y-2">
          {FAQS.map((faq) => (
            <details key={faq.question} className="group rounded-lg border border-line">
              <summary className="cursor-pointer list-none px-3.5 py-2.5 text-sm font-medium text-ink hover:bg-surface-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 [&::-webkit-details-marker]:hidden">
                {faq.question}
              </summary>
              <div className="border-t border-line px-3.5 py-3 text-xs leading-relaxed text-ink-muted">{faq.answer}</div>
            </details>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Known limitations</CardTitle>
            <p className="mt-0.5 text-xs text-ink-muted">
              The repository documents these in more detail under <code className="font-mono text-[11px]">docs/</code>.
            </p>
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
          <p>• SQLite is used for the runnable demo; the Postgres/pgvector deployment path is not exercised.</p>
          <p>• Background jobs run in-process. A crash can delay work; jobs are durable and retried.</p>
          <p>• OCR, vision review, and structural engineering analysis are out of scope.</p>
          <p>• S3, Socrata, and ArcGIS adapters have not been tested against live services.</p>
          <p>• No formal accessibility certification or security certification is claimed.</p>
          <p>• The demonstration data is synthetic and must never be used as legal guidance.</p>
        </CardContent>
      </Card>
    </div>
  );
}
