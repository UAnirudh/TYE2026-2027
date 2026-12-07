import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";

export const metadata: Metadata = {
  title: "Product limitations",
  description: "What CivicLayer does not do, what is demonstration-only, and which capabilities require external validation.",
};

const LIMITATIONS = [
  {
    title: "AI does not decide permits",
    body: "CivicLayer never approves, denies, issues, closes, or resolves a finding on its own. Every official action is performed by an authorised staff member and recorded in the audit trail. AI output is advisory, evidence-linked where possible, and may abstain.",
  },
  {
    title: "Not an engineering review",
    body: "The review pipeline does not perform structural, fire-protection, electrical, energy-code, or life-safety engineering review. It confirms document presence, stated values, and administrative consistency against illustrative regulations. Professional review is always required.",
  },
  {
    title: "Measurements are read, not measured",
    body: "Dimensions are taken from extracted text and declared application values. CivicLayer does not scale drawings or verify geometry from raster images. When a measurement cannot be extracted, the system asks for human verification instead of estimating.",
  },
  {
    title: "Demonstration data and regulations are fictional",
    body: "The Cedarbrook dataset, addresses, applicants, and regulations are fictional. They are designed to exercise the workflow, not to represent any real municipal code. Do not upload real personal information or real government records.",
  },
  {
    title: "No certifications or authorizations",
    body: "CivicLayer holds no SOC 2, FedRAMP, StateRAMP, ISO 27001, or accessibility certification, and is not an approved government records system. Security and accessibility statements describe design intent and known gaps, not audited attestations.",
  },
  {
    title: "Integrations are simulated unless configured",
    body: "S3-compatible storage works locally with a filesystem adapter. Accela, OpenGov, ArcGIS, Socrata, Microsoft 365, SharePoint, Google Workspace, SMTP, and payment adapters are either unverified or not implemented. The integration catalogue labels each connection status.",
  },
  {
    title: "Local AI provider",
    body: "The default provider is deterministic and extractive. An OpenAI-compatible provider exists but has not been verified against a live external model. Lexical hashed embeddings are not neural semantic embeddings.",
  },
  {
    title: "OCR and scanned drawings",
    body: "Native PDF text and vector text positions are supported. Full OCR for scanned plan sets is not implemented. Pages without a text layer are flagged as insufficient information rather than guessed.",
  },
  {
    title: "Business licensing and public records",
    body: "These service modules are on the roadmap and are not available in this build. The only completed additional municipal service module is 311 non-emergency requests.",
  },
  {
    title: "Forecasting, scenario planning and ROI",
    body: "These analytics capabilities are not implemented. No forecast, simulated saving, or return-on-investment figure is presented as a measured outcome.",
  },
  {
    title: "Accessibility",
    body: "The interface targets WCAG 2.2 AA practices with semantic markup, focus states, and keyboard support, but has not received an independent accessibility audit or assistive-technology certification. Spanish localization is not complete.",
  },
  {
    title: "Production operations",
    body: "The demonstration runs a single SQLite database with an in-process job queue. There is no multi-region deployment, managed backup service, SIEM integration, or 24/7 support commitment. Municipal production use requires infrastructure review, security assessment, and a signed agreement.",
  },
];

export default function LimitationsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-brand">Trust center</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">Product limitations</h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
        Government software must be honest about what it can and cannot do. This page lists known limitations, demonstration-only
        behaviour, and capabilities that require external validation before a municipality relies on them.
      </p>

      <div className="mt-8 space-y-3">
        {LIMITATIONS.map((limitation) => (
          <section key={limitation.title} className="rounded-card border border-line bg-surface p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />
              {limitation.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">{limitation.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-8 rounded-card border border-brand/20 bg-brand-soft/40 p-4 text-sm">
        <p className="font-medium text-ink">Evaluating CivicLayer for a pilot?</p>
        <p className="mt-1 text-ink-muted">
          We will provide a written capability matrix that separates demonstration-ready, pilot-ready, and production-validated
          functionality, together with security and data-handling documentation.
        </p>
        <Link href="/demo" className="mt-2 inline-flex items-center gap-1 text-brand hover:underline">
          Request a demonstration <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <p className="mt-6 text-2xs text-ink-subtle">
        Last reviewed for the Phase 2 demonstration build. This page is not a legal agreement or a certification.
      </p>
    </div>
  );
}
