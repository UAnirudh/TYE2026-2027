import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Build from a workspace checkout where a parent folder may also contain a
  // lockfile; tracing must stay anchored to this repository.
  outputFileTracingRoot: path.join(__dirname, "..", ".."),
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    "@civiclayer/auth",
    "@civiclayer/contracts",
    "@civiclayer/database",
    "@civiclayer/document-intelligence",
    "@civiclayer/integrations",
    "@civiclayer/rules-engine",
    "@civiclayer/ui",
    "@civiclayer/workflow-engine",
  ],
  serverExternalPackages: ["pdfjs-dist"],
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "no-store, max-age=0" }],
      },
    ];
  },
};

export default nextConfig;
