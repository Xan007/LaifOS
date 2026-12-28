/** Stateless CORS proxy for OpenAI-compatible AI endpoints (e.g. NVIDIA NIM). Zero storage, zero logging. */

import { Hono } from "hono";
import { z } from "zod";
import { InMemoryRateLimiter } from "../security/rate-limit.ts";
import type { AppVariables, Env } from "../types.ts";

const proxySchema = z.object({
  url: z.string().trim().min(10).max(512),
  method: z.enum(["GET", "POST"]).default("POST"),
  apiKey: z.string().trim().max(512).regex(/^[^\r\n]*$/).optional(),
  body: z.record(z.unknown()).optional(),
});

export const aiProxyLimiter = new InMemoryRateLimiter(60_000, 60);

function getClientIp(req: Request): string {
  const cf = req.headers.get("CF-Connecting-IP")?.trim();
  if (cf) return cf;
  const fwd = req.headers.get("X-Forwarded-For")?.split(",")[0]?.trim();
  if (fwd) return fwd;
  return "local";
}

// Only operators may expand this list. A client cannot choose an arbitrary upstream.
function validateTargetUrl(raw: string, method: "GET" | "POST", extraBases = ""): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) return null;
    const path = method === "GET" ? "/models" : "/chat/completions";
    const bases = extraBases.split(",").map(base => base.trim().replace(/\/+$/, "")).filter(Boolean);
    const standard = parsed.host === "integrate.api.nvidia.com" && parsed.pathname === "/v1" + path;
    if (!standard && !bases.some(base => parsed.href === base + path)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const aiProxyRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

aiProxyRoutes.post("/proxy", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = proxySchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "INVALID_INPUT", message: "Solicitud de proxy IA no válida." }, { status: 400 });
  }

  const target = validateTargetUrl(parsed.data.url, parsed.data.method, c.env?.AI_PROXY_BASES);
  if (!target) {
    return Response.json(
      { error: "INVALID_TARGET", message: "El Worker no admite esta ruta. Revisa el proveedor o elige conexión directa." },
      { status: 400 },
    );
  }

  const check = aiProxyLimiter.check(getClientIp(c.req.raw));
  if (!check.allowed) {
    return Response.json(
      { error: "RATE_LIMITED", message: "Demasiadas solicitudes seguidas. Espera unos segundos." },
      { status: 429, headers: { "Retry-After": String(check.retryAfterSec) } },
    );
  }

  const headers: Record<string, string> = { Accept: "application/json, text/event-stream" };
  if (parsed.data.apiKey) headers.Authorization = `Bearer ${parsed.data.apiKey}`;
  if (parsed.data.method === "POST") headers["Content-Type"] = "application/json";

  const deadline = AbortSignal.timeout(parsed.data.method === "GET" ? 12_000 : 90_000);
  const signal = AbortSignal.any([c.req.raw.signal, deadline]);

  let upstream: Response;
  try {
    upstream = await fetch(target.toString(), {
      method: parsed.data.method,
      redirect: "manual",
      cache: "no-store",
      headers,
      ...(parsed.data.method === "POST" ? { body: JSON.stringify(parsed.data.body ?? {}) } : {}),
      signal,
    });
  } catch {
    if (deadline.aborted) return Response.json({ error: "UPSTREAM_TIMEOUT", message: "El proveedor tardó demasiado." }, { status: 504 });
    return Response.json({ error: "UPSTREAM_UNREACHABLE", message: "No se pudo conectar con el proveedor de IA." }, { status: 502 });
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    await upstream.body?.cancel();
    return Response.json({ error: "UPSTREAM_REDIRECT", message: "El proveedor devolvió una redirección inesperada." }, { status: 502 });
  }

  const retryAfter = upstream.headers.get("Retry-After");
  if (!upstream.ok) {
    await upstream.body?.cancel();
    return Response.json({ error: "PROVIDER_ERROR", message: "El proveedor rechazó la solicitud." }, {
      status: upstream.status,
      headers: retryAfter && /^\d{1,6}$/.test(retryAfter) ? { "Retry-After": retryAfter } : {},
    });
  }
  const type = upstream.headers.get("Content-Type")?.split(";")[0]?.trim().toLowerCase();
  if (!upstream.body || (type !== "application/json" && type !== "text/event-stream")) {
    await upstream.body?.cancel();
    return Response.json({ error: "INVALID_RESPONSE", message: "Respuesta de IA no válida." }, { status: 502 });
  }
  return new Response(upstream.body, {
    status: upstream.status,
    headers: { "Content-Type": type, "X-Accel-Buffering": "no" },
  });
});
