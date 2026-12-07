import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { homeRouteForRole } from "@civiclayer/contracts";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect(homeRouteForRole(session.role));
  return (
    <Suspense fallback={<div className="h-80 animate-pulse rounded-lg bg-surface-2" />}>
      <LoginForm />
    </Suspense>
  );
}
