import Link from "next/link";
import { buttonVariants } from "@civiclayer/ui";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <p className="text-2xs font-semibold uppercase tracking-[0.2em] text-ink-subtle">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em]">We could not find that page</h1>
      <p className="mt-2 text-sm text-ink-muted">
        The link may be out of date, or you may not have access to this record. If you followed a link from an email,
        sign in and try again.
      </p>
      <div className="mt-5 flex gap-2">
        <Link href="/" className={buttonVariants({ variant: "primary" })}>
          Back to CivicLayer
        </Link>
        <Link href="/login" className={buttonVariants({ variant: "secondary" })}>
          Sign in
        </Link>
      </div>
    </div>
  );
}
