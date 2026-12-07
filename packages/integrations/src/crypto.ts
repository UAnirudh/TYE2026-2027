import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * Credential encryption at rest.
 *
 * Keys derive from AUTH_SECRET with scrypt. In a production deployment this
 * should be a managed KMS key, not an application secret; that is recorded in
 * docs/security/SECURITY.md as a known limitation.
 */
function key(): Buffer {
  const secret = process.env.AUTH_SECRET ?? "civiclayer-dev-secret";
  return scryptSync(secret, "civiclayer-integration-credentials", 32, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
}

export function encryptCredential(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${enc.toString("base64url")}.${tag.toString("base64url")}`;
}

export function decryptCredential(payload: string): string {
  const [version, ivB64, dataB64, tagB64] = payload.split(".");
  if (version !== "v1" || !ivB64 || !dataB64 || !tagB64) {
    throw new Error("Unsupported credential payload.");
  }
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

/** Mask a credential for display. Values are never sent to the browser. */
export function maskCredential(value: string | null | undefined): string {
  if (!value) return "Not configured";
  if (value.length <= 4) return "••••";
  return `••••${value.slice(-4)}`;
}
