import type { Metadata, Viewport } from "next";
import { TooltipProvider } from "@civiclayer/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CivicLayer — Government, without the bottlenecks.",
    template: "%s · CivicLayer",
  },
  description:
    "CivicLayer is the intelligence and workflow layer for municipal permitting: evidence-linked AI review, accountable staff workflows, and a clear applicant portal.",
  applicationName: "CivicLayer",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1D4ED8",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-app text-ink antialiased">
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <TooltipProvider delayDuration={220} skipDelayDuration={300}>
          {children}
        </TooltipProvider>
      </body>
    </html>
  );
}
