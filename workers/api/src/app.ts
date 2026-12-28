import {shopping} from './shopping-inbox.ts'
import { googleOAuth } from "./routes/google-oauth.ts";
import { readBounded } from "./security/body.ts";
import { validServerKey } from "./security/server-crypto.ts";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { aiProxyRoutes } from "./routes/ai-proxy.ts";
import { authRoutes } from "./routes/auth.ts";
import { blobRoutes } from "./routes/blobs.ts";
import { pushRoutes } from "./routes/push.ts";
import { relayRoutes } from "./routes/relay.ts";
import { syncRoutes } from "./routes/sync.ts";
import { totpRoutes } from "./routes/totp.ts";
import { voiceRoutes } from "./routes/voice.ts";
import type { AppVariables, Env } from "./types.ts";

function isAllowedOrigin(origin: string, allowedCsv?: string): boolean {
  if (!origin || origin === "null") return false;
  try {
    if (new URL(origin).origin !== origin && origin !== 'tauri://localhost') return false;
  } catch {
    return false;
  }
  const configured = (allowedCsv ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return configured.includes(origin);
}

function isPublicMarketRead(path: string, method: string): boolean {
  if (method !== "GET" && method !== "OPTIONS") return false;
  return (
    path === "/api/market/promos" ||
    path === "/api/market/exito/search" ||
    path === "/api/market/nutrition" ||
    path === "/api/market/off/search" ||
    path === "/api/market/off/products" ||
    /^\/api\/market\/off\/product\/\d{8,14}$/.test(path)
  );
}

function isProviderProxy(path: string, method: string): boolean {
  if (method !== "POST" && method !== "OPTIONS") return false;
  return path === "/api/v1/voice/fish" || path === "/api/v1/ai/proxy";
}

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

  app.onError((_, c) => c.json({ error: "INTERNAL_ERROR" }, 500));
  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Cache-Control", isProviderProxy(c.req.path, c.req.method) ? "no-store, no-transform" : "no-store");
    c.header("Referrer-Policy", "no-referrer");
    c.header("X-Frame-Options", "DENY");
  });

  // Fixed destination. No arbitrary redirects, token exchange or vault access here.
  app.get("/api/v1/oauth/android/callback", c => {
    const params=new URL(c.req.url).searchParams;
    const state=params.getAll("state");
    const code=params.getAll("code");
    if(state.length!==1 || !/^[a-zA-Z0-9_-]{16,128}$/.test(state[0]) ||
       (!params.has("error") && (code.length!==1 || !code[0] || code[0].length>8192)))
      return c.text("Retorno no válido.",400);
    const target=new URL("laifos://oauth/callback");
    target.searchParams.set("state",state[0]);
    if(params.has("error"))target.searchParams.set("error","denied");
    else target.searchParams.set("code",code[0]);
    return c.redirect(target.href,302);
  });

  app.use(
    "*",
    cors({
      origin: (origin, c) => {
        if (isPublicMarketRead(c.req.path, c.req.method)) return origin || "*";
        return isAllowedOrigin(origin, c.env?.ALLOWED_ORIGINS) ? origin : "";
      },
      allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-LaifOS-Admin-Key"],
      exposeHeaders: ["Retry-After"],
      maxAge: 86400,
    }),
  );

  app.use("*", async (c, next) => {
    const publicRead =
      isPublicMarketRead(c.req.path, c.req.method) ||
      isProviderProxy(c.req.path, c.req.method);
    if (!publicRead && !c.req.path.startsWith("/api/v1/oauth/google/") && (
      !validServerKey(c.env.SERVER_ENC_KEY) ||
      !c.env.ALLOWED_ORIGINS?.trim() ||
      !["true", "false"].includes(c.env.SINGLE_USER_MODE ?? "")
    )) {
      return c.json({ error: "INVALID_CONFIGURATION" }, 503);
    }
    const origin = c.req.header("Origin");
    if (origin && !isPublicMarketRead(c.req.path, c.req.method) && !isAllowedOrigin(origin, c.env?.ALLOWED_ORIGINS)) return c.json({ error: "ORIGIN_DENIED" }, 403);
    if (c.req.raw.body) {
      const path = c.req.path;
      const limit = path.startsWith("/api/v1/blobs/")
        ? 5 * 1024 ** 2
        : path.endsWith("/sync/push")
          ? 4 * 1024 ** 2
          : path.includes("/relay/")
            ? 1024 ** 2
            : path.endsWith("/sealed")
              ? 262144
              : path === "/api/v1/ai/proxy"
                ? 1024 ** 2
                : 16384;
      const bytes = await readBounded(c.req.raw, limit);
      if (!bytes) return c.json({ error: "PAYLOAD_TOO_LARGE" }, 413);
      // Hono calls .then() on cached bodies even though its public type describes resolved values.
      const cache: { arrayBuffer?: ArrayBuffer | Promise<ArrayBuffer> } = c.req.bodyCache;
      cache.arrayBuffer = Promise.resolve(bytes.buffer);
    }
    await next();
  });

  app.on("GET", ["/health", "/api/v1/health"], (c) => c.json({ ok: true, service: "laifos-api" }));

  app.route("/api/v1/oauth/google", googleOAuth);
  app.route("/api/v1/auth", authRoutes);
  app.route("/api/v1/auth/totp", totpRoutes);
  app.route("/api/v1", syncRoutes);
  app.route("/api/v1/blobs", blobRoutes);
  app.route("/api/push", pushRoutes);
  app.route("/api/v1/push", pushRoutes);
  app.route("/api/v1/relay", relayRoutes);
  app.route("/api/v1/voice", voiceRoutes);
  app.route("/api/v1/ai", aiProxyRoutes);

  app.route("/api",shopping);
  app.notFound((c) => c.json({ error: "NOT_FOUND", message: "Route not found." }, 404));

  return app;
}
