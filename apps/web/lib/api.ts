import "server-only";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import type { ZodSchema } from "zod";
import { can, type Permission } from "@civiclayer/auth";
import { rateLimit } from "@civiclayer/database";
import { getSession, type SessionContext } from "./auth";
import { bootstrap } from "./bootstrap";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function json<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json(data, {
    ...init,
    headers: { "cache-control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function errorResponse(error: unknown, requestId: string): NextResponse {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details ?? null }, requestId },
      { status: error.status, headers: { "cache-control": "no-store" } },
    );
  }
  const message = error instanceof Error ? error.message : "Unexpected server error.";
  // Log the stack server-side but never leak internals to the client.
  console.error(`[api:${requestId}]`, error);
  return NextResponse.json(
    { error: { code: "internal_error", message: "Something went wrong on the server. The request was logged." }, requestId },
    { status: 500, headers: { "cache-control": "no-store" } },
  );
}

export async function requestMeta(): Promise<{ ip: string; userAgent: string }> {
  const h = await headers();
  return {
    ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1",
    userAgent: h.get("user-agent")?.slice(0, 300) ?? "unknown",
  };
}

/** Reject mutations that did not originate from this origin. */
export async function assertSameOrigin(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  const host = h.get("host");
  if (!origin) return; // same-origin form posts and non-browser clients
  try {
    const originHost = new URL(origin).host;
    if (host && originHost !== host) {
      throw new ApiError(403, "csrf_failed", "Cross-origin request rejected.");
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(403, "csrf_failed", "Invalid origin header.");
  }
}

export async function apiSession(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) throw new ApiError(401, "unauthenticated", "Sign in to continue.");
  return session;
}

export async function requireApiPermission(permission: Permission): Promise<SessionContext> {
  const session = await apiSession();
  if (!can(session.role, permission)) {
    throw new ApiError(403, "forbidden", "Your role cannot perform this action.");
  }
  return session;
}

export async function readJson<T>(request: Request, schema: ZodSchema<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be valid JSON.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(422, "validation_failed", "Some fields need attention.", parsed.error.flatten());
  }
  return parsed.data;
}

export async function rateLimitRequest(scope: string, limit: number, windowMs = 60_000): Promise<void> {
  const { ip } = await requestMeta();
  const result = rateLimit(`${scope}:${ip}`, limit, windowMs);
  if (!result.allowed) {
    throw new ApiError(429, "rate_limited", "Too many requests. Try again shortly.");
  }
}

/**
 * Wrap a route handler with request IDs, error mapping, and no-store headers.
 * Tenant checks stay explicit inside each handler.
 */
type RouteParams = Record<string, string>;

interface RouteContext {
  params: Promise<RouteParams>;
}

/**
 * Wrap a route handler with request IDs, error mapping, and no-store headers.
 * Tenant checks stay explicit inside each handler.
 */
export function apiHandler(
  handler: (request: Request, context: { requestId: string; params: RouteParams }) => Promise<NextResponse | Response>,
) {
  return async (request: Request, context: RouteContext) => {
    const requestId = crypto.randomUUID();
    const params = (await context.params) ?? {};
    try {
      await bootstrap();
      const response = await handler(request, { requestId, params });
      const headers = new Headers(response.headers);
      headers.set("x-request-id", requestId);
      headers.set("cache-control", headers.get("cache-control") ?? "no-store");
      return new NextResponse(response.body, { status: response.status, headers });
    } catch (error) {
      return errorResponse(error, requestId);
    }
  };
}

/** Simple in-handler pagination helper. */
export function pagination(url: URL): { page: number; pageSize: number; offset: number } {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(url.searchParams.get("pageSize") ?? 25) || 25));
  return { page, pageSize, offset: (page - 1) * pageSize };
}
