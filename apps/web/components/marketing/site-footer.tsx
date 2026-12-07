import Link from "next/link";
import { CivicLayerMark } from "./logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/product", label: "Platform overview" },
      { href: "/solutions/permitting", label: "Permitting" },
      { href: "/solutions/inspections", label: "Inspections" },
      { href: "/solutions/licensing", label: "Licensing (roadmap)" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/security", label: "Security & trust" },
      { href: "/contact", label: "Contact" },
      { href: "/demo", label: "Request a demo" },
    ],
  },
  {
    title: "Access",
    links: [
      { href: "/login", label: "Staff sign in" },
      { href: "/portal/dashboard", label: "Applicant portal" },
      { href: "/signup", label: "Create an applicant account" },
      { href: "/staff/dashboard", label: "Cedarbrook demo workspace" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5">
              <CivicLayerMark />
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">CivicLayer</span>
            </Link>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-ink-muted">
              Government, without the bottlenecks. CivicLayer is the intelligence and workflow layer for modern
              municipalities, starting with building permits.
            </p>
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-warning/20 bg-warning-soft px-2 py-1 text-2xs font-medium text-warning">
              Demonstration environment
            </p>
          </div>
          {COLUMNS.map((column) => (
            <div key={column.title}>
              <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-ink-subtle">{column.title}</p>
              <ul className="mt-3 space-y-2">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="text-xs text-ink-muted transition-colors hover:text-ink">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-5 text-2xs text-ink-subtle md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} CivicLayer. “CivicLayer” is a working name and has not been trademark-verified.
            Cedarbrook is a fictional municipality used for demonstration only.
          </p>
          <p className="md:text-right">
            No customer logos, certifications, or live municipal integrations are claimed on this site.
          </p>
        </div>
      </div>
    </footer>
  );
}
