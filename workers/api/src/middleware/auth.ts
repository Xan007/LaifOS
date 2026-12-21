import { z } from "zod";
import { createMiddleware } from "hono/factory";
import { hashToken } from "../security/server-crypto.ts";
import type { AppVariables, Env, SessionRow, SessionScope } from "../types.ts";

const sessionSchema = z.object({
  session_id: z.string().uuid(),
  vault_id: z.string().uuid(),
  scope: z.enum(["full", "sealed_only"]),
  device_label: z.string(),
  device_id: z.string(),
  expires_at: z.string().datetime(),
});

function extractBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  return match?.[1] ?? null;
}

export function requireAuth(allowedScopes: readonly SessionScope[] = ["full"]) {
  return createMiddleware<{ Bindings: Env; Variables: AppVariables }>(async (c, next) => {
    const token = extractBearerToken(c.req.header("Authorization"));
    if (!token) {
      return c.json({ error: "UNAUTHORIZED", message: "Missing bearer token." }, 401);
    }

    const tokenHash = await hashToken(token);
    const raw = await c.env.DB.prepare(
      "SELECT session_id, vault_id, device_id, device_label, scope, token_hash, expires_at, last_seen_at, created_at FROM sessions WHERE token_hash = ?",
    )
      .bind(tokenHash)
      .first<SessionRow>();

    const row = sessionSchema.safeParse(raw).data;
    if (!row) {
      return c.json({ error: "UNAUTHORIZED", message: "Invalid session token." }, 401);
    }

    if (Date.parse(row.expires_at) <= Date.now()) {
      await c.env.DB.prepare("DELETE FROM sessions WHERE session_id = ? AND vault_id = ?")
        .bind(row.session_id, row.vault_id)
        .run();
      return c.json({ error: "SESSION_EXPIRED", message: "Session has expired." }, 401);
    }

    if (!allowedScopes.includes(row.scope)) {
      return c.json({ error: "FORBIDDEN", message: "Insufficient token scope." }, 403);
    }

    const nowIso = new Date().toISOString();
    await c.env.DB.prepare("UPDATE sessions SET last_seen_at = ? WHERE session_id = ? AND vault_id = ?")
      .bind(nowIso, row.session_id, row.vault_id)
      .run();

    c.set("session", {
      sessionId: row.session_id,
      vaultId: row.vault_id,
      deviceId: row.device_id,
      deviceLabel: row.device_label,
      scope: row.scope,
    });

    await next();
  });
}
