import Link from "next/link";
import { Building2, ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_460px]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0B1730] p-10 text-white lg:flex">
        <div className="surface-grid absolute inset-0 opacity-[0.16]" aria-hidden />
        <div className="relative">
          <Link href="/" className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.01em]">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20">
              <Building2 className="h-4 w-4" aria-hidden />
            </span>
            CivicLayer
          </Link>
        </div>
        <div className="relative max-w-lg">
          <p className="text-2xs font-medium uppercase tracking-[0.18em] text-white/50">The intelligence layer for modern municipalities</p>
          <h2 className="mt-4 text-[34px] font-semibold leading-[1.15] tracking-[-0.03em]">
            Move projects forward.
            <br />
            Not paperwork.
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/70">
            Evidence-linked review, accountable staff workflows, and a clear applicant portal — built so every
            recommendation can be traced to a document and an adopted regulation.
          </p>
          <dl className="mt-10 grid grid-cols-2 gap-4 text-sm">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
              <dt className="text-xs text-white/50">Human authority</dt>
              <dd className="mt-1 font-medium">No autonomous approvals</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
              <dt className="text-xs text-white/50">Evidence first</dt>
              <dd className="mt-1 font-medium">Page, excerpt, and citation</dd>
            </div>
          </dl>
        </div>
        <p className="relative flex items-center gap-2 text-xs text-white/40">
          <ShieldCheck className="h-4 w-4" aria-hidden />
          Demonstration environment. All records and regulations are fictional.
        </p>
      </div>
      <div className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
