import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every state-changing route handler must reject cross-origin requests. The
 * check lives in the handler rather than in shared middleware because the
 * handlers are the only place that knows a request mutates state, and a missed
 * handler is invisible at runtime until an attacker finds it. This test walks
 * the route tree instead of a hand-maintained list, so a new mutating endpoint
 * fails the suite until it calls `assertSameOrigin`.
 */
const API_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../app/api");
const MUTATING_EXPORT = /export const (POST|PATCH|PUT|DELETE)\b/;

function routeFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return routeFiles(absolute);
    return entry.name === "route.ts" ? [absolute] : [];
  });
}

const routes = routeFiles(API_ROOT);

describe("API mutation security", () => {
  it("enumerates the route tree", () => {
    // A broken walk must fail loudly rather than pass with zero files.
    expect(routes.length).toBeGreaterThanOrEqual(30);
  });

  it("checks the origin of every mutating handler", () => {
    const mutating = routes.filter((file) => MUTATING_EXPORT.test(readFileSync(file, "utf8")));
    expect(mutating.length).toBeGreaterThanOrEqual(25);
    const missing = mutating
      .filter((file) => !readFileSync(file, "utf8").includes("assertSameOrigin("))
      .map((file) => path.relative(process.cwd(), file));
    expect(missing).toEqual([]);
  });
});
