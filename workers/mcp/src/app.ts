import { Hono } from "hono";
import { cors } from "hono/cors";
import { handleMcpPost } from "./mcp/handler.ts";
import { CORE_MCP_TOOLS, MCP_SCHEMA_HASH, MCP_SERVER_VERSION } from "./mcp/tools.ts";
import { adminRoutes } from "./routes/admin.ts";
import { oauthRoutes } from "./routes/oauth.ts";
import { isValidSecret } from "./security/split-key.ts";
import type { Env } from "./types.ts";

function isAllowedOrigin(origin: string, allowedCsv?: string): boolean {
  if (!origin || origin === "null") return false;
  try {
    if (new URL(origin).origin !== origin) return false;
  } catch {
    return false;
  }
  const configured = (allowedCsv ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return configured.includes(origin);
}

export function createMcpApp() {
  const app = new Hono<{ Bindings: Env }>();

  app.onError((_, c) => c.json({ error: "INTERNAL_ERROR" }, 500));

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Cache-Control", "no-store");
    c.header("Referrer-Policy", "no-referrer");
    c.header("X-Frame-Options", "DENY");
  });

  // CORS for browser-facing consent & owner admin endpoints
  app.use(
    "*",
    cors({
      origin: (origin, c) => (isAllowedOrigin(origin, c.env.ALLOWED_ORIGINS) ? origin : ""),
      allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
      allowHeaders: [
        "Content-Type",
        "Authorization",
        "MCP-Protocol-Version",
        "Mcp-Session-Id",
        "X-LaifOS-Vault-Id",
        "X-LaifOS-Owner-Proof",
      ],
      exposeHeaders: ["MCP-Protocol-Version", "X-MCP-Schema-Hash", "WWW-Authenticate"],
      maxAge: 86400,
    }),
  );

  // Configuration guard (fail closed if secrets are not provisioned)
  app.use("*", async (c, next) => {
    if (c.req.path === "/health") return next();
    if (
      !c.env.MCP_OWNER_VAULT_ID?.trim() ||
      !isValidSecret(c.env.MCP_KEK_SECRET) ||
      !isValidSecret(c.env.SERVER_ENC_KEY) ||
      !c.env.PWA_ORIGIN?.trim()
    ) {
      return c.json({ error: "MCP_NOT_CONFIGURED" }, 503);
    }
    return next();
  });

  app.get("/health", (c) =>
    c.json({
      ok: true,
      service: "laifos-mcp",
      version: MCP_SERVER_VERSION,
      schemaHash: MCP_SCHEMA_HASH,
      toolCount: CORE_MCP_TOOLS.length,
    }),
  );

  // OAuth 2.1 + RFC 9728 / RFC 8414 / RFC 7591
  app.route("/", oauthRoutes);

  // Owner-only management (status + audit log + Kill Switch)
  app.route("/admin", adminRoutes);

  // Streamable HTTP MCP endpoint
  app.post("/mcp", handleMcpPost);
  app.get("/mcp", (c) => c.text("Method Not Allowed (use POST Streamable HTTP).", 405));
  app.delete("/mcp", (c) => c.body(null, 204));

  app.notFound((c) => c.json({ error: "NOT_FOUND" }, 404));
  return app;
}
