import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Building2, Clock, Lock, PhoneCall, ShieldCheck } from "lucide-react";
import { ensureServiceRequestsSeeded } from "@/lib/seed/service-requests";
import { ResidentRequestWizard } from "@/components/requests/resident-request-wizard";
import { TrackingForm } from "@/components/requests/tracking-form";
import { AI_DISCLOSURE, EMERGENCY_NOTICE, REQUEST_CATEGORIES } from "@/lib/service-request-catalog";

export const metadata: Metadata = {
  title: "Cedarbrook 311 — report a non-emergency issue",
  description:
    "Report potholes, streetlight outages, graffiti, dumping, and other non-emergency issues to the fictional City of Cedarbrook.",
};

export const dynamic = "force-dynamic";

export default async function ThreeOneOnePage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  ensureServiceRequestsSeeded();
  const params = await searchParams;

  return (
    <div className="min-h-screen bg-app">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
              <Building2 className="h-4 w-4" aria-hidden />
            </span>
            <span>
              <span className="block text-[15px] font-semibold leading-tight tracking-[-0.01em]">CivicLayer</span>
              <span className="block text-2xs text-ink-subtle">Cedarbrook 311</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <a
              href="#track"
              className="hidden rounded-btn px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-2 hover:text-ink sm:inline-flex"
            >
              Check a request
            </a>
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center rounded-btn border border-line px-3 text-sm font-medium text-ink hover:bg-surface-2"
            >
              Staff sign in
            </Link>
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="mb-5 rounded-lg border border-warning/25 bg-warning-soft px-4 py-3 text-sm text-warning" role="note">
          <p className="flex items-start gap-2 font-medium">
            <PhoneCall className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              This is not an emergency service. Call 911 if someone is hurt, a crime is in progress, or there is immediate
              danger.
            </span>
          </p>
          <p className="mt-1 pl-6 text-xs leading-relaxed">{EMERGENCY_NOTICE}</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <div>
              <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-brand">Cedarbrook 311</p>
              <h1 className="mt-1 text-[28px] font-semibold leading-tight tracking-[-0.025em] sm:text-[34px]">
                Report a non-emergency issue
              </h1>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-ink-muted sm:text-base">
                Tell us what is wrong and where. You will get a tracking reference, and you can check progress without an
                account. Residents can also call the fictional city offices during business hours.
              </p>
            </div>

            <ResidentRequestWizard />
            <TrackingForm initialReference={params.reference ?? ""} />
          </div>

          <aside className="space-y-4">
            <section className="rounded-card border border-line bg-surface p-4 shadow-card">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Clock className="h-4 w-4 text-ink-subtle" aria-hidden /> What happens next
              </h2>
              <ol className="mt-3 space-y-3 text-xs text-ink-muted">
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-2xs font-semibold text-brand">1</span>
                  <span>You receive a reference immediately. The request is saved for staff review.</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-2xs font-semibold text-brand">2</span>
                  <span>A staff member checks the location, category, and possible duplicates. A person sets the priority.</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-2xs font-semibold text-brand">3</span>
                  <span>The request is routed to the responsible crew. Public status updates appear in your tracking page.</span>
                </li>
                <li className="flex gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-2xs font-semibold text-brand">4</span>
                  <span>When the work is done, staff record a resolution note and close the request.</span>
                </li>
              </ol>
            </section>

            <section className="rounded-card border border-line bg-surface p-4 shadow-card">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-ink-subtle" aria-hidden /> Human decisions
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">{AI_DISCLOSURE}</p>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                Category and routing are suggestions. A staff member can change them. Requests are never closed
                automatically, and AI does not decide whether an issue is the city&apos;s responsibility.
              </p>
            </section>

            <section className="rounded-card border border-line bg-surface p-4 shadow-card">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <Lock className="h-4 w-4 text-ink-subtle" aria-hidden /> Privacy
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                You can report anonymously. If you give contact details, they are used only to track the request and send
                updates. Public tracking requires the reference plus the contact detail you used.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">{REQUEST_CATEGORIES.length} categories are available in this demonstration.</p>
            </section>

            <div className="rounded-card border border-dashed border-line bg-surface-2/60 p-4 text-xs leading-relaxed text-ink-muted">
              <p className="flex items-center gap-1.5 font-medium text-ink">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden /> Demonstration notice
              </p>
              <p className="mt-1">
                Cedarbrook is fictional. Every address and request here is synthetic. Do not submit real personal
                information. Photo upload, maps, and Spanish-language content are not implemented in this demonstration.
              </p>
            </div>
          </aside>
        </div>
      </main>

      <footer className="mt-6 border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-2xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Cedarbrook 311 · a fictional demonstration of the CivicLayer platform.</p>
          <p className="flex items-center gap-3">
            <Link href="/" className="hover:text-ink">About CivicLayer</Link>
            <Link href="/security" className="hover:text-ink">Security</Link>
            <Link href="/login" className="hover:text-ink">Staff sign in</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
