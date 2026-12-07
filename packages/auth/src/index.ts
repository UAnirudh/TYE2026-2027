import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { ROLE_PERMISSIONS, type Permission, type Role } from "@civiclayer/contracts";

export const SESSION_COOKIE = "cl_session";
export const SESSION_TTL_SECONDS = Number(process.env.SESSION_TTL_HOURS ?? 168) * 3600;

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

/** scrypt with a per-password salt. Format: scrypt$N$r$p$salt$key (base64url). */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const key = scryptSync(password.normalize("NFKC"), salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  });
  return [
    "scrypt",
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    key.toString("base64url"),
  ].join("$");
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, n, r, p, saltB64, keyB64] = stored.split("$");
    if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
    const salt = Buffer.from(saltB64, "base64url");
    const expected = Buffer.from(keyB64, "base64url");
    const actual = scryptSync(password.normalize("NFKC"), salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: 64 * 1024 * 1024,
    });
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function createOpaqueToken(bytes = 32): { token: string; hash: string } {
  const token = randomBytes(bytes).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export function can(role: string, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as Role];
  return Boolean(perms?.includes(permission));
}

export function assertCan(role: string, permission: Permission): void {
  if (!can(role, permission)) {
    const error = new Error(`Your role (${role}) cannot perform this action.`);
    (error as Error & { status?: number }).status = 403;
    throw error;
  }
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  orgId: string;
  municipalityId: string | null;
  departmentId: string | null;
  isPlatformOperator: boolean;
  sessionId: string;
}

export function hasRole(user: Pick<SessionUser, "role">, ...roles: Role[]): boolean {
  return roles.includes(user.role);
}

export function isStaffRole(role: string): boolean {
  return role !== "applicant" && role !== "platform_operator";
}

export type { Permission, Role };
export { ROLE_PERMISSIONS };
