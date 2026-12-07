import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Camera,
  ClipboardCheck,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  UserCheck,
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

export const metadata = {
  title: "Inspections",
  description:
    "A lightweight inspections module for scheduling, assignment, checklists, results, and reinspection — connected to the permit record.",
};

const RESULTS = [
  { result: "Passed", tone: "success", note: "Work matches the approved scope at the time of inspection." },
  { result: "Failed", tone: "danger", note: "A code or plan requirement is not met; corrections are required." },
  { result: "Partially completed", tone: "warning", note: "Part of the scope was ready; the rest was not inspected." },
  { result: "Additional information required", tone: "info", note: "The inspector needs documents or a recheck." },
  { result: "Cancelled", tone: "neutral", note: "No result recorded; the request may be rescheduled." },
];

export default function InspectionsPage() {
  return (
    <>
      <PageHero
        eyebrow="Solutions · Inspections"
        title="Close the loop between the permit and the field."
        description="Inspections are where a permit stops being paperwork. CivicLayer keeps requests, assignments, checklists, results, and reinspections attached to the same permit record and audit trail — without pretending an algorithm can determine that a building is safe."
        meta={<StatusPill kind="partial">Included in the demonstration — field-mobile features are roadmap</StatusPill>}
      />

      <section className="py-16 sm:py-20">
        <Container>
          <SectionHeading
            eyebrow="Workflow"
            title="Scheduling, assignment, result — with a person accountable."
            description="The module is deliberately lightweight. It does not replace a full field-inspection platform, and it does not let AI finalise a result."
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FeatureCard icon={<CalendarClock className="h-4 w-4" aria-hidden />} title="Requests and scheduling">
              Applicants request an inspection from an issued permit. Staff schedule a date, assign an inspector, and see
              upcoming visits on the dashboard.
            </FeatureCard>
            <FeatureCard icon={<UserCheck className="h-4 w-4" aria-hidden />} title="Assignment and permissions">
              Only inspectors and authorised staff can record an official result. Role checks are enforced on the server, not
              by hiding a button.
            </FeatureCard>
            <FeatureCard icon={<ClipboardCheck className="h-4 w-4" aria-hidden />} title="Checklists">
              Configurable checklist items are stored with the result, so a pass is more than a status change.
            </FeatureCard>
            <FeatureCard icon={<RefreshCw className="h-4 w-4" aria-hidden />} title="Reinspection">
              A failed inspection can spawn a reinspection linked to the original. History is preserved rather than
              overwritten.
            </FeatureCard>
            <FeatureCard icon={<MapPin className="h-4 w-4" aria-hidden />} title="Property context">
              Address, parcel, and permit scope travel with the inspection. GIS geometry is optional and clearly attributed.
            </FeatureCard>
            <FeatureCard icon={<ShieldAlert className="h-4 w-4" aria-hidden />} title="AI boundaries">
              AI may organise notes or draft a summary. It may not decide that construction is safe, pass an inspection, or
              close a permit.
            </FeatureCard>
          </div>
        </Container>
      </section>

      <section className="border-y border-line bg-surface py-16 sm:py-20">
        <Container>
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-start">
            <div>
              <SectionHeading eyebrow="Results" title="A shared vocabulary, recorded with notes." />
              <div className="mt-6 overflow-hidden rounded-card border border-line">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead className="border-b border-line bg-surface-2/60 text-2xs uppercase tracking-wide text-ink-subtle">
                    <tr>
                      <th scope="col" className="px-4 py-2.5 font-medium">Result</th>
                      <th scope="col" className="px-4 py-2.5 font-medium">Meaning</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line/70">
                    {RESULTS.map((row) => (
                      <tr key={row.result}>
                        <td className="whitespace-nowrap px-4 py-2.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-2xs font-medium ${
                              row.tone === "success"
                                ? "border-success/20 bg-success-soft text-success"
                                : row.tone === "danger"
                                  ? "border-danger/20 bg-danger-soft text-danger"
                                  : row.tone === "warning"
                                    ? "border-warning/20 bg-warning-soft text-warning"
                                    : row.tone === "info"
                                      ? "border-info/20 bg-info-soft text-info"
                                      : "border-line bg-surface-2 text-ink-muted"
                            }`}
                          >
                            {row.result}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs leading-relaxed text-ink-muted">{row.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-2xs text-ink-subtle">
                Results are stored with the recording user, timestamp, checklist, and notes. Photos are not implemented in
                this build.
              </p>
            </div>

            <div>
              <SectionHeading eyebrow="Current state" title="What works today, and what does not." />
              <div className="mt-6 space-y-3">
                <div className="rounded-card border border-line bg-app p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold text-ink">In the demonstration</p>
                    <StatusPill kind="implemented">Implemented</StatusPill>
                  </div>
                  <div className="mt-3">
                    <CheckList
                      items={[
                        "Inspection requests tied to issued permits",
                        "Scheduling, inspector assignment, and status",
                        "Checklist storage with the recorded result",
                        "Result history and reinspection linkage",
                        "Staff and applicant views with audit events",
                      ]}
                    />
                  </div>
                </div>
                <div className="rounded-card border border-line bg-app p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[13px] font-semibold text-ink">Not implemented</p>
                    <StatusPill kind="roadmap">Roadmap</StatusPill>
                  </div>
                  <ul className="mt-3 space-y-2 text-[13px] text-ink-muted">
                    <li className="flex items-start gap-2"><Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Offline-first inspector app and queued sync</li>
                    <li className="flex items-start gap-2"><Camera className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Photo evidence capture, storage, and redaction</li>
                    <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Route optimisation and live location</li>
                    <li className="flex items-start gap-2"><CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Two-way calendar sync</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16 sm:py-20">
        <Container>
          <div className="rounded-card border border-line bg-surface p-6 shadow-card sm:p-8">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="max-w-2xl">
                <p className="text-2xs font-semibold uppercase tracking-[0.16em] text-ink-subtle">Connected records</p>
                <h2 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink">One permit, one history.</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                  Inspection results appear in the permit timeline, the applicant portal, and the audit log. A passed final
                  inspection is a precondition for completing the permit in the demonstration lifecycle.
                </p>
              </div>
              <Link href="/demo" className={buttonVariants({ variant: "primary" })}>
                Request a demo <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </Container>
      </section>

      <CallToAction
        title="See how inspections fit the permit lifecycle."
        description="The Cedarbrook demonstration includes scheduled, completed, and failed inspections attached to synthetic permits and document sets."
        primary={{ href: "/demo", label: "Request a demo" }}
        secondary={{ href: "/solutions/permitting", label: "Explore permitting" }}
      />
    </>
  );
}
