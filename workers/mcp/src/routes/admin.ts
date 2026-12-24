import { bytesEqual, fromBase64Url, sha256, wipeBytes } from "@laifos/crypto";
import { Hono, type Context } from "hono";
import { z } from "zod";
import { logMcpAudit } from "../security/audit.ts";
import { authenticateLaifosSession, isOwnerVault } from "../security/vault-auth.ts";
import type { Env, McpAuditRow, McpGrantRow } from "../types.ts";
import { r2CheckpointKey } from "../vault/dropbox-repo.ts";

const revokeSchema = z.object({
  grantId: z.string().uuid().optional(),
});

async function authenticateAdmin(
  c: Context<{ Bindings: Env }>,
): Promise<{ vaultId: string; isOwner: boolean } | null> {
  // Path 1: Normal D1 session Bearer token
  const d1Session = await authenticateLaifosSession(c.env, c.req.header("Authorization"));
  if (d1Session) {
    return { vaultId: d1Session.vaultId, isOwner: d1Session.isOwner };
  }

  // Path 2: Dropbox-only vault proof (vaultId + authVerifier checked against owner secrets)
  const vaultId = c.req.header("X-LaifOS-Vault-Id")?.trim() ?? "";
  const proof = c.req.header("X-LaifOS-Owner-Proof")?.trim() ?? "";
  if (!vaultId || !proof || !/^[A-Za-z0-9_-]{43}$/.test(proof)) return null;

  if (!isOwnerVault(c.env, vaultId)) {
    return { vaultId, isOwner: false };
  }

  const expectedHashB64 = c.env.MCP_OWNER_AUTH_VERIFIER_HASH?.trim();
  if (!expectedHashB64) return null;

  const proofBytes = fromBase64Url(proof);
  try {
    const computed = await sha256(proofBytes);
    const expected = fromBase64Url(expectedHashB64);
    if (!bytesEqual(computed, expected)) return null;
    return { vaultId, isOwner: true };
  } catch {
    return null;
  } finally {
    wipeBytes(proofBytes);
  }
}

export const adminRoutes = new Hono<{ Bindings: Env }>();

adminRoutes.get("/status", async (c) => {
  const session = await authenticateAdmin(c);
  if (!session) return c.json({ error: "UNAUTHORIZED" }, 401);

  if (!session.isOwner) {
    return c.json({ isOwner: false, grants: [], audit: [] });
  }

  const [grantsRes, auditRes] = await Promise.all([
    c.env.DB.prepare(
      "SELECT grant_id, client_id, client_name, scope, created_at, last_used_at, revoked_at FROM mcp_oauth_grants WHERE vault_id = ? ORDER BY created_at DESC LIMIT 20",
    )
      .bind(session.vaultId)
      .all<Pick<McpGrantRow, "grant_id" | "client_id" | "client_name" | "scope" | "created_at" | "last_used_at" | "revoked_at">>(),
    c.env.DB.prepare(
      "SELECT id, grant_id, tool_name, entity_type, action, status, detail, created_at FROM mcp_audit_log WHERE vault_id = ? ORDER BY created_at DESC LIMIT 40",
    )
      .bind(session.vaultId)
      .all<Omit<McpAuditRow, "vault_id">>(),
  ]);

  return c.json({
    isOwner: true,
    mcpUrl: `${(c.env.MCP_PUBLIC_URL?.trim().replace(/\/+$/, "") || new URL(c.req.url).origin)}/mcp`,
    grants: grantsRes.results.map((g) => ({
      grantId: g.grant_id,
      clientName: g.client_name,
      scope: g.scope,
      createdAt: g.created_at,
      lastUsedAt: g.last_used_at,
      active: g.revoked_at === null,
      revokedAt: g.revoked_at,
    })),
    audit: auditRes.results.map((a) => ({
      id: a.id,
      toolName: a.tool_name,
      entityType: a.entity_type,
      action: a.action,
      status: a.status,
      detail: a.detail,
      createdAt: a.created_at,
    })),
  });
});

// Kill Switch — wipes wrapped_data_key_json and revokes access + refresh tokens immediately
adminRoutes.post("/revoke", async (c) => {
  const session = await authenticateAdmin(c);
  if (!session) return c.json({ error: "UNAUTHORIZED" }, 401);
  if (!session.isOwner) return c.json({ error: "OWNER_ONLY" }, 403);

  const parsed = revokeSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: "INVALID_INPUT" }, 400);

  const nowIso = new Date().toISOString();
  let revokedCount = 0;

  if (parsed.data.grantId) {
    const res = await c.env.DB.prepare(
      "UPDATE mcp_oauth_grants SET revoked_at = ?, wrapped_data_key_json = '', access_token_hash = NULL, refresh_token_hash = NULL WHERE grant_id = ? AND vault_id = ? AND revoked_at IS NULL",
    )
      .bind(nowIso, parsed.data.grantId, session.vaultId)
      .run();
    revokedCount = res.meta.changes ?? 0;
  } else {
    const res = await c.env.DB.prepare(
      "UPDATE mcp_oauth_grants SET revoked_at = ?, wrapped_data_key_json = '', access_token_hash = NULL, refresh_token_hash = NULL WHERE vault_id = ? AND revoked_at IS NULL",
    )
      .bind(nowIso, session.vaultId)
      .run();
    revokedCount = res.meta.changes ?? 0;
  }

  await c.env.BLOBS.delete(r2CheckpointKey(session.vaultId)).catch(() => undefined);

  await logMcpAudit(c.env.DB, {
    vault_id: session.vaultId,
    grant_id: parsed.data.grantId ?? null,
    tool_name: "admin.revoke",
    entity_type: null,
    action: "revoke",
    status: "ok",
    detail: parsed.data.grantId ? "single_grant" : `all_grants:${revokedCount}`,
  });

  return c.json({ ok: true, revokedCount });
});
