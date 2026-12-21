import { readBounded } from "../security/body.ts";
import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.ts";
import { AI_HOST_ALLOWLIST, MEDIA_HOST_ALLOWLIST, validateRelayTargetUrl } from "../security/ssrf.ts";
import type { AppVariables, Env } from "../types.ts";

const relayRequestSchema = z.object({
  url: z.string().url().max(2048),
  method: z.enum(["GET", "POST"]).default("POST"),
  headers: z.record(z.string(), z.string()).optional(),
  body: z.string().optional(),
});

const ALLOWED_FORWARD_HEADERS = new Set([
  "accept",
  "authorization",
  "content-type",
  "x-api-key",
  "anthropic-version",
  "anthropic-dangerous-direct-browser-access",
  "x-goog-api-key",
]);

async function handleRelay(
  rawBody: unknown,
  bearer: string | undefined,
  allowlist: ReadonlySet<string>,
): Promise<Response> {
  const parsed = relayRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json({ error: "INVALID_INPUT", message: "Invalid relay payload." }, { status: 400 });
  }

  const check = validateRelayTargetUrl(parsed.data.url, allowlist);
  if (!check.ok) {
    return Response.json({ error: "SSRF_BLOCKED", message: check.error }, { status: 403 });
  }

  const outgoingHeaders = new Headers();
  const token = bearer?.replace(/^Bearer\s+/i, "").trim();
  if (token && (parsed.data.url.includes(token) || parsed.data.body?.includes(token)))
    return Response.json({ error: "INVALID_INPUT" }, { status: 400 });
  if (parsed.data.headers) {
    for (const [key, value] of Object.entries(parsed.data.headers)) {
      if (token && value.includes(token)) return Response.json({ error: "INVALID_HEADER" }, { status: 400 });
      if (ALLOWED_FORWARD_HEADERS.has(key.toLowerCase())) {
        outgoingHeaders.set(key, value);
      }
    }
  }

  const init: RequestInit = {
    redirect: "manual",
    method: parsed.data.method,
    headers: outgoingHeaders,
  };
  if (parsed.data.method !== "GET" && parsed.data.body !== undefined) {
    init.body = parsed.data.body;
  }

  // Forward strictly in memory. Never log headers, URLs containing API keys, or bodies.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const upstream = await fetch(check.url, { ...init, signal: controller.signal });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      const status = upstream.status === 429 ? 429 : upstream.status >= 400 && upstream.status < 500 ? 400 : 502;
      return Response.json({ error: "UPSTREAM_ERROR" }, { status });
    }
    const bytes = await readBounded(upstream, 4 * 1024 ** 2);
    if (!bytes) return Response.json({ error: "UPSTREAM_TOO_LARGE" }, { status: 502 });
    return Response.json(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return Response.json({ error: "UPSTREAM_ERROR" }, { status: controller.signal.aborted ? 504 : 502 });
  } finally {
    clearTimeout(timer);
  }
}

export const relayRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

relayRoutes.use("*", requireAuth(["full"]));

relayRoutes.post("/ai", async (c) => {
  const raw = await c.req.json().catch(() => null);
  return handleRelay(raw, c.req.header("Authorization"), AI_HOST_ALLOWLIST);
});

relayRoutes.post("/media", async (c) => {
  const raw = await c.req.json().catch(() => null);
  return handleRelay(raw, c.req.header("Authorization"), MEDIA_HOST_ALLOWLIST);
});
