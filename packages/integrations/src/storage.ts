import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export interface StoragePutResult {
  key: string;
  size: number;
  checksum: string;
}

export interface StorageAdapter {
  readonly driver: string;
  put(key: string, data: Uint8Array, contentType: string): Promise<StoragePutResult>;
  get(key: string): Promise<{ data: Buffer; contentType: string }>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Local path for adapters that can serve directly; null for remote stores. */
  localPath(key: string): string | null;
}

export class StorageError extends Error {
  constructor(
    message: string,
    readonly code: "not_found" | "invalid_key" | "not_configured" | "io_error",
  ) {
    super(message);
    this.name = "StorageError";
  }
}

function assertSafeKey(key: string): string {
  const normalised = key.replace(/\\/g, "/");
  if (
    normalised.includes("..") ||
    normalised.startsWith("/") ||
    normalised.includes("\0") ||
    !/^[a-zA-Z0-9._\-/]+$/.test(normalised)
  ) {
    throw new StorageError("Invalid storage key.", "invalid_key");
  }
  return normalised;
}

function resolveRoot(): string {
  const configured = process.env.STORAGE_LOCAL_DIR ?? "./data/storage";
  if (path.isAbsolute(configured)) return configured;
  // Resolve against the repo root (two levels up from apps/web when running Next).
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    if (fs.existsSync(path.join(dir, "apps", "web"))) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(dir, configured);
}

export class LocalStorageAdapter implements StorageAdapter {
  readonly driver = "local";
  private root: string;

  constructor(root = resolveRoot()) {
    this.root = root;
  }

  private full(key: string): string {
    const safe = assertSafeKey(key);
    const full = path.join(this.root, safe);
    if (!full.startsWith(path.resolve(this.root))) {
      throw new StorageError("Invalid storage key.", "invalid_key");
    }
    return full;
  }

  async put(key: string, data: Uint8Array, _contentType: string): Promise<StoragePutResult> {
    const full = this.full(key);
    await fs.promises.mkdir(path.dirname(full), { recursive: true });
    await fs.promises.writeFile(full, data);
    return {
      key,
      size: data.byteLength,
      checksum: createHash("sha256").update(data).digest("hex"),
    };
  }

  async get(key: string): Promise<{ data: Buffer; contentType: string }> {
    const full = this.full(key);
    if (!fs.existsSync(full)) throw new StorageError("Document not found.", "not_found");
    return { data: await fs.promises.readFile(full), contentType: "application/octet-stream" };
  }

  async delete(key: string): Promise<void> {
    const full = this.full(key);
    if (fs.existsSync(full)) await fs.promises.unlink(full);
  }

  async exists(key: string): Promise<boolean> {
    return fs.existsSync(this.full(key));
  }

  localPath(key: string): string | null {
    return this.full(key);
  }
}

/**
 * S3-compatible adapter using Signature V4. Implemented but not exercised
 * against a live endpoint in this environment; see docs/IMPLEMENTATION_STATUS.md.
 */
export class S3StorageAdapter implements StorageAdapter {
  readonly driver = "s3";
  private endpoint: string;
  private bucket: string;
  private accessKey: string;
  private secretKey: string;
  private region: string;

  constructor() {
    const endpoint = process.env.S3_ENDPOINT;
    const bucket = process.env.S3_BUCKET;
    const accessKey = process.env.S3_ACCESS_KEY_ID;
    const secretKey = process.env.S3_SECRET_ACCESS_KEY;
    if (!endpoint || !bucket || !accessKey || !secretKey) {
      throw new StorageError(
        "S3 storage requires S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.",
        "not_configured",
      );
    }
    this.endpoint = endpoint.replace(/\/$/, "");
    this.bucket = bucket;
    this.accessKey = accessKey;
    this.secretKey = secretKey;
    this.region = process.env.S3_REGION ?? "us-east-1";
  }

  private sign(method: string, key: string, payload: Uint8Array, contentType: string) {
    const url = new URL(`${this.endpoint}/${this.bucket}/${assertSafeKey(key)}`);
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = createHashHex(payload);
    const canonicalHeaders = `content-type:${contentType}\nhost:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
    const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
    const canonicalRequest = [
      method,
      url.pathname,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");
    const scope = `${dateStamp}/${this.region}/s3/aws4_request`;
    const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, createHashHex(canonicalRequest)].join("\n");
    const kDate = hmac(`AWS4${this.secretKey}`, dateStamp);
    const kRegion = hmac(kDate, this.region);
    const kService = hmac(kRegion, "s3");
    const kSigning = hmac(kService, "aws4_request");
    const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
    return {
      url,
      headers: {
        "content-type": contentType,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: `AWS4-HMAC-SHA256 Credential=${this.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  async put(key: string, data: Uint8Array, contentType: string): Promise<StoragePutResult> {
    const { url, headers } = this.sign("PUT", key, data, contentType);
    // Node's fetch accepts Buffer/TypedArray at runtime; the DOM lib types are narrower.
    const response = await fetch(url, { method: "PUT", headers, body: data as unknown as BodyInit });
    if (!response.ok) throw new StorageError(`S3 upload failed (${response.status}).`, "io_error");
    return { key, size: data.byteLength, checksum: createHashHex(data) };
  }

  async get(key: string): Promise<{ data: Buffer; contentType: string }> {
    const { url, headers } = this.sign("GET", key, new Uint8Array(), "application/octet-stream");
    const response = await fetch(url, { method: "GET", headers });
    if (response.status === 404) throw new StorageError("Document not found.", "not_found");
    if (!response.ok) throw new StorageError(`S3 download failed (${response.status}).`, "io_error");
    return {
      data: Buffer.from(await response.arrayBuffer()),
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
    };
  }

  async delete(key: string): Promise<void> {
    const { url, headers } = this.sign("DELETE", key, new Uint8Array(), "application/octet-stream");
    await fetch(url, { method: "DELETE", headers });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.get(key);
      return true;
    } catch {
      return false;
    }
  }

  localPath(): string | null {
    return null;
  }
}

function createHashHex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}

let storage: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (storage) return storage;
  const driver = (process.env.STORAGE_DRIVER ?? "local").toLowerCase();
  storage = driver === "s3" ? new S3StorageAdapter() : new LocalStorageAdapter();
  return storage;
}

/** HMAC-signed, expiring URLs for private files. */
export function signStorageUrl(key: string, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = signPayload(`${key}:${exp}`);
  return `/api/v1/documents/file?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
}

export function verifyStorageSignature(key: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp * 1000 < Date.now()) return false;
  const expected = signPayload(`${key}:${exp}`);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

function signPayload(payload: string): string {
  const secret = process.env.AUTH_SECRET ?? "civiclayer-dev-secret";
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function newStorageKey(municipalityId: string, documentId: string, version: number, ext: string): string {
  return `${municipalityId}/${documentId}/v${version}${ext.startsWith(".") ? ext : `.${ext}`}`;
}
