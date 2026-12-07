import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { homeRouteForRole } from "@civiclayer/contracts";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage() {
  const session = await getSession();
  if (session) redirect(homeRouteForRole(session.role));
  return <SignupForm />;
}
