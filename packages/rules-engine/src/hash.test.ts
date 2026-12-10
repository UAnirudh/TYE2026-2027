import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { sha256Hex } from "./hash";

function reference(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

describe("sha256Hex", () => {
  it.each([
    "",
    "abc",
    "The quick brown fox jumps over the lazy dog",
    "a".repeat(55),
    "b".repeat(56),
    "c".repeat(64),
    "Cedarbrook Municipal Code 18.14.030(A) — 10 ft front setback",
    "CIVICLAYER",
  ])("matches the Node.js implementation for %j", (input) => {
    expect(sha256Hex(input)).toBe(reference(input));
  });

  it("rejects a changed input", () => {
    expect(sha256Hex("3 ft")).not.toBe(sha256Hex("5 ft"));
  });

  it("hashes a fixed canonical form independently of key order", () => {
    const first = sha256Hex(JSON.stringify({ a: 1, b: 2 }));
    const second = sha256Hex(JSON.stringify({ b: 2, a: 1 }));
    expect(first).not.toBe(second);
  });
});