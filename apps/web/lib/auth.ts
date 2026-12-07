import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  can,
  createOpaqueToken,
  hashToken,
  verifyPassword,
  type Permission,
  type Role,
} from "@civiclayer/auth";
import { all, nowIso, one, run, uid } from "@civiclayer/database";
import { appendAuditEvent } from "@civiclayer/database";
import { bootstrap } from "./bootstrap";

export interface SessionContext {
  sessionId: string;
  user: {
    id: string;
    email: string;
    name: string;
    isPlatformOperator: boolean;
  };
  role: Role;
  orgId: string;
  orgName: string;
  orgSlug: string;
  municipalityId: string | null;
  municipalityName: string | null;
  municipalitySlug: string | null;
  municipalityState: string | null;
  municipalityIsDemo: boolean;
  departmentId: string | null;
  title: string | null;
  expiresAt: string;
}

interface SessionRow {
  session_id: string;
  user_id: string;
  email: string;
  name: string;
  is_platform_operator: number;
  expires_at: string;
  role: string | null;
  org_id: string | null;
  org_name: string | null;
  org_slug: string | null;
  municipality_id: string | null;
  municipality_name: string | null;
  municipality_slug: string | null;
  municipality_state: string | null;
  municipality_is_demo: number | null;
  department_id: string | null;
  title: string | null;
}

function toContext(row: SessionRow): SessionContext {
  const isPlatform = Boolean(row.is_platform_operator);
  return {
    sessionId: row.session_id,
    user: {
      id: row.user_id,
      email: row.email,
      name: row.name,
      isPlatformOperator: isPlatform,
    },
    role: (row.role as Role) ?? (isPlatform ? "platform_operator" : "applicant"),
    orgId: row.org_id ?? "",
    orgName: row.org_name ?? "",
    orgSlug: row.org_slug ?? "",
    municipalityId: row.municipality_id,
    municipalityName: row.municipality_name,
    municipalitySlug: row.municipality_slug,
    municipalityState: row.municipality_state,
    municipalityIsDemo: Boolean(row.municipality_is_demo),
    departmentId: row.department_id,
    title: row.title,
    expiresAt: row.expires_at,
  };
}

/**
 * Resolve the current session from the HTTP-only cookie.
 *
 * The tenant and role come from the membership row, never from the cookie or a
 * request parameter, so a tampered cookie cannot change tenants.
 */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  await bootstrap();
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const tokenHash = hashToken(token);
  const row = one<SessionRow>(
    `SELECT s.id AS session_id, u.id AS user_id, u.email, u.name, u.is_platform_operator, s.expires_at,
            m.role, m.org_id, o.name AS org_name, o.slug AS org_slug,
            m.municipality_id, mu.name AS municipality_name, mu.slug AS municipality_slug, mu.state AS municipality_state,
            mu.is_demo AS municipality_is_demo,
            m.department_id, m.title
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     LEFT JOIN memberships m ON m.user_id = u.id AND m.org_id = s.active_org_id AND m.status = 'active'
     LEFT JOIN organizations o ON o.id = m.org_id
     LEFT JOIN municipalities mu ON mu.id = m.municipality_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND s.revoked_at IS NULL AND u.disabled_at IS NULL`,
    [tokenHash, nowIso()],
  );
  if (!row) return null;
  return toContext(row);
});

export async function requireSession(nextPath?: string): Promise<SessionContext> {
  const session = await getSession();
  if (!session) {
    const target = nextPath ? `?next=${encodeURIComponent(nextPath)}` : "";
    redirect(`/login${target}`);
  }
  return session;
}

export async function requireStaff(): Promise<SessionContext> {
  const session = await requireSession("/staff/dashboard");
  if (session.role === "applicant") redirect("/portal/dashboard");
  if (session.role === "platform_operator") redirect("/platform");
  return session;
}

export async function requireApplicant(): Promise<SessionContext> {
  const session = await requireSession("/portal/dashboard");
  if (session.role !== "applicant" && session.role !== "municipality_admin") {
    redirect("/staff/dashboard");
  }
  return session;
}

export function sessionCan(session: SessionContext, permission: Permission): boolean {
  return can(session.role, permission);
}

export async function requirePermission(permission: Permission): Promise<SessionContext> {
  const session = await requireStaff();
  if (!sessionCan(session, permission)) {
    redirect("/staff/dashboard?error=forbidden");
  }
  return session;
}

export async function requirePlatformOperator(): Promise<SessionContext> {
  const session = await requireSession("/platform");
  if (!session.user.isPlatformOperator && session.role !== "platform_operator") {
    redirect("/staff/dashboard");
  }
  return session;
}

/* -------------------------------------------------------------------------- */
/* Session lifecycle                                                           */
/* -------------------------------------------------------------------------- */

export async function authenticate(
  email: string,
  password: string,
): Promise<{ session: SessionContext; token: string; expiresAt: string } | { error: string }> {
  const user = one<{ id: string; email: string; name: string; password_hash: string; disabled_at: string | null }>(
    "SELECT id, email, name, password_hash, disabled_at FROM users WHERE email = ?",
    [email.trim().toLowerCase()],
  );
  if (!user || user.disabled_at) {
    // Constant-ish response regardless of whether the address exists.
    return { error: "Email or password is incorrect." };
  }
  if (!verifyPassword(password, user.password_hash)) {
    return { error: "Email or password is incorrect." };
  }

  const membership = one<{ org_id: string; role: string; municipality_id: string | null }>(
    "SELECT org_id, role, municipality_id FROM memberships WHERE user_id = ? AND status = 'active' ORDER BY created_at LIMIT 1",
    [user.id],
  );
  const platform = one<{ is_platform_operator: number }>("SELECT is_platform_operator FROM users WHERE id = ?", [user.id]);
  if (!membership && !platform?.is_platform_operator) {
    return { error: "This account has no active organisation membership." };
  }

  const { token, hash } = createOpaqueToken();
  const sessionId = uid("ses");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  const userAgent = headerList.get("user-agent")?.slice(0, 300) ?? null;

  run(
    `INSERT INTO sessions (id, user_id, token_hash, active_org_id, expires_at, created_at, last_seen_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [sessionId, user.id, hash, membership?.org_id ?? "org_platform", expiresAt, nowIso(), nowIso(), ip, userAgent],
  );
  run("UPDATE users SET last_login_at = ? WHERE id = ?", [nowIso(), user.id]);
  appendAuditEvent({
    municipalityId: membership?.municipality_id ?? null,
    actorUserId: user.id,
    actorRole: membership?.role ?? "platform_operator",
    action: "auth.signed_in",
    entityType: "session",
    entityId: sessionId,
    ip,
    userAgent,
  });

  const context = await getSession();
  // Build the context directly rather than relying on the cookie being visible
  // before the response is sent.
  const session: SessionContext = context ?? {
    sessionId,
    user: { id: user.id, email: user.email, name: user.name, isPlatformOperator: Boolean(platform?.is_platform_operator) },
    role: (membership?.role as Role) ?? "platform_operator",
    orgId: membership?.org_id ?? "org_platform",
    orgName: "",
    orgSlug: "",
    municipalityId: membership?.municipality_id ?? null,
    municipalityName: null,
    municipalitySlug: null,
    municipalityState: null,
    municipalityIsDemo: false,
    departmentId: null,
    title: null,
    expiresAt,
  };
  return { session, token, expiresAt };
}

export async function establishSessionCookie(token: string, expiresAt: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function revokeCurrentSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    run("UPDATE sessions SET revoked_at = ? WHERE token_hash = ?", [nowIso(), hashToken(token)]);
  }
  await clearSessionCookie();
}

export async function listSessionsForUser(userId: string) {
  return all<{ id: string; created_at: string; last_seen_at: string | null; ip: string | null; user_agent: string | null }>(
    "SELECT id, created_at, last_seen_at, ip, user_agent FROM sessions WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY created_at DESC",
    [userId, nowIso()],
  );
}
