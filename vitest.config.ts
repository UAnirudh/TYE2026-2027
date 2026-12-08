import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** `@/*` resolves to `apps/web/*` in the Next app; tests need the same mapping. */
const webRoot = fileURLToPath(new URL("./apps/web", import.meta.url));

export default defineConfig({
  resolve: {
    alias: { "@": webRoot },
  },
  // The Next tsconfig sets "jsx": "preserve", so esbuild would otherwise fall
  // back to React.createElement and fail in components that do not import React.
  esbuild: { jsx: "automatic" },
  test: {
    include: ["apps/**/*.test.{ts,tsx}", "packages/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "tests/e2e/**", "test-results/**"],
  },
});
