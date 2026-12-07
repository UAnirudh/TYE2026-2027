import type { Metadata } from "next";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";

export const metadata: Metadata = {
  title: {
    default: "CivicLayer — Government, without the bottlenecks.",
    template: "%s · CivicLayer",
  },
  description:
    "CivicLayer is an AI-native municipal operating system for evidence-linked permit review, accountable staff workflows, and a clear applicant portal.",
};

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-app">
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
