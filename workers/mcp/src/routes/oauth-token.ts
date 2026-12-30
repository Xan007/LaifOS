import type { Hono } from "hono";
import { hashOpaqueId, issueSplitToken, parseSplitToken, verifyPkceS256 } from "../security/split-key.ts";
import { isOwnerVault } from "../security/vault-auth.ts";
import type { Env, McpCodeRow, McpGrantRow } from "../types.ts";
import { resolveScopes } from "./scopes.ts";

const ACCESS_TTL_SEC = 3600;
const REFRESH_TTL_SEC = 90 * 24 * 3600;

export function registerOAuthTokenRoutes(oauthRoutes: Hono<{ Bindings: Env }>): void {
  oauthRoutes.post("/oauth/token", async (c) => {
    const contentType = c.req.header("content-type") ?? "";
    const form: Record<string, string> = {};
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const bodyText = await c.req.text();
      const sp = new URLSearchParams(bodyText);
      for (const [k, v] of sp.entries()) form[k] = v;
    } else if (contentType.includes("application/json")) {
      const parsed = await c.req.json().catch(() => null);
      if (parsed && typeof parsed === "object") {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === "string") form[k] = v;
        }
      }
    } else {
      return c.json({ error: "invalid_request" }, 400);
    }

    const grantType = form.grant_type;
    const now = new Date();
    const nowIso = now.toISOString();

    const basicAuth = c.req.header("Authorization");
    if (basicAuth?.startsWith("Basic ") && !form.client_id) {
      try {
        const decoded = atob(basicAuth.slice(6).trim());
        const colonIdx = decoded.indexOf(":");
        if (colonIdx > 0) {
          form.client_id = decodeURIComponent(decoded.slice(0, colonIdx));
          form.client_secret = decodeURIComponent(decoded.slice(colonIdx + 1));
        }
      } catch {
        // Ignore malformed Basic header
      }
    }

    if (grantType === "authorization_code") {
      const rawCode = form.code ?? "";
      const codeVerifier = form.code_verifier ?? "";
      const redirectUri = form.redirect_uri ?? "";
      const clientId = form.client_id ?? "";

      const split = parseSplitToken("code", rawCode);
      if (!split || !codeVerifier || !redirectUri) {
        return c.json(
          { error: "invalid_grant", error_description: "Malformed authorization code or PKCE verifier." },
          400,
        );
      }

      const codeHash = await hashOpaqueId(split.tokenId);
      const codeRow = await c.env.DB.prepare("SELECT * FROM mcp_oauth_codes WHERE code_id_hash = ?")
        .bind(codeHash)
        .first<McpCodeRow>();

      if (!codeRow || codeRow.consumed_at !== null || codeRow.expires_at <= nowIso) {
        return c.json({ error: "invalid_grant", error_description: "Authorization code invalid or expired." }, 400);
      }
      if (clientId && codeRow.client_id !== clientId) {
        return c.json({ error: "invalid_grant", error_description: "client_id mismatch." }, 400);
      }
      if (codeRow.redirect_uri !== redirectUri) {
        return c.json({ error: "invalid_grant", error_description: "redirect_uri mismatch." }, 400);
      }
      if (!(await verifyPkceS256(codeVerifier, codeRow.code_challenge))) {
        return c.json({ error: "invalid_grant", error_description: "PKCE verification failed." }, 400);
      }

      const access = await issueSplitToken("access", split.grantSecret);
      const refresh = await issueSplitToken("refresh", split.grantSecret);
      const accessExpiresAt = new Date(now.getTime() + ACCESS_TTL_SEC * 1000).toISOString();
      const refreshExpiresAt = new Date(now.getTime() + REFRESH_TTL_SEC * 1000).toISOString();

      const results = await c.env.DB.batch([
        c.env.DB.prepare(
          "UPDATE mcp_oauth_codes SET consumed_at = ? WHERE code_id_hash = ? AND consumed_at IS NULL",
        ).bind(nowIso, codeHash),
        c.env.DB.prepare(
          "UPDATE mcp_oauth_grants SET access_token_hash = ?, access_expires_at = ?, refresh_token_hash = ?, refresh_expires_at = ?, last_used_at = ? WHERE grant_id = ? AND revoked_at IS NULL AND access_token_hash IS NULL",
        ).bind(access.idHash, accessExpiresAt, refresh.idHash, refreshExpiresAt, nowIso, codeRow.grant_id),
      ]);

      if (results[0]?.meta.changes !== 1 || results[1]?.meta.changes !== 1) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      return c.json({
        access_token: access.token,
        token_type: "Bearer",
        expires_in: ACCESS_TTL_SEC,
        refresh_token: refresh.token,
        scope: codeRow.scope,
      });
    }

    if (grantType === "refresh_token") {
      const rawRefresh = form.refresh_token ?? "";
      const split = parseSplitToken("refresh", rawRefresh);
      if (!split) return c.json({ error: "invalid_grant" }, 400);

      const refreshHash = await hashOpaqueId(split.tokenId);
      const grant = await c.env.DB.prepare(
        "SELECT * FROM mcp_oauth_grants WHERE refresh_token_hash = ? AND revoked_at IS NULL AND refresh_expires_at > ?",
      )
        .bind(refreshHash, nowIso)
        .first<McpGrantRow>();

      if (!grant || !isOwnerVault(c.env, grant.vault_id) || (form.client_id && form.client_id !== grant.client_id)) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      const access = await issueSplitToken("access", split.grantSecret);
      const refresh = await issueSplitToken("refresh", split.grantSecret);
      const accessExpiresAt = new Date(now.getTime() + ACCESS_TTL_SEC * 1000).toISOString();
      const refreshExpiresAt = new Date(now.getTime() + REFRESH_TTL_SEC * 1000).toISOString();

      const effectiveScope = form.scope ? resolveScopes(grant.scope, form.scope) : grant.scope;
      if (!effectiveScope) return c.json({ error: "invalid_scope" }, 400);
      const updated = await c.env.DB.prepare(
        "UPDATE mcp_oauth_grants SET scope = ?, access_token_hash = ?, access_expires_at = ?, refresh_token_hash = ?, refresh_expires_at = ?, last_used_at = ? WHERE grant_id = ? AND refresh_token_hash = ? AND revoked_at IS NULL",
      )
        .bind(effectiveScope, access.idHash, accessExpiresAt, refresh.idHash, refreshExpiresAt, nowIso, grant.grant_id, refreshHash)
        .run();

      if (updated.meta.changes !== 1) {
        return c.json({ error: "invalid_grant" }, 400);
      }

      return c.json({
        access_token: access.token,
        token_type: "Bearer",
        expires_in: ACCESS_TTL_SEC,
        refresh_token: refresh.token,
        scope: effectiveScope,
      });
    }

    return c.json({ error: "unsupported_grant_type" }, 400);
  });
}
