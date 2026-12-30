import { resolveScopes } from "./scopes.ts";
import { bytesEqual, fromBase64Url, sha256, wipeBytes } from "@laifos/crypto";
import type { Hono } from "hono";
import { z } from "zod";
import { logMcpAudit } from "../security/audit.ts";
import {
  generateGrantSecret,
  issueSplitToken,
  wrapDelegatedBundle,
  wrapDelegatedDataKey,
} from "../security/split-key.ts";
import {
  isOwnerVault,
  normalizeAccountKey,
  verifyOwnerTotp,
  verifyVaultAuthVerifier,
} from "../security/vault-auth.ts";
import type { Env, McpRequestRow, VaultRow } from "../types.ts";
import { createDropboxAdapter, readDropboxVaultMeta } from "../vault/dropbox-repo.ts";

const CODE_TTL_MS = 5 * 60 * 1000;

const approveSchema = z.union([
  z.object({
    mode: z.literal("dropbox"),
    requestId: z.string().uuid(),
    authVerifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    dataKeyB64: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    dropboxRefreshToken: z.string().min(10).max(2048),
    dropboxClientId: z.string().min(4).max(256),
    scope: z.string().max(200).optional(),
  }),
  z.object({
    mode: z.literal("d1").optional(),
    requestId: z.string().uuid(),
    accountKey: z.string().trim().min(2).max(120),
    authVerifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    dataKeyB64: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    totpCode: z.string().max(16).optional(),
    scope: z.string().max(200).optional(),
  }),
]);

const denySchema = z.object({
  requestId: z.string().uuid(),
});

export function registerOAuthApprovalRoutes(
  oauthRoutes: Hono<{ Bindings: Env }>,
  getPublicOrigin: (reqUrl: string, env: Env) => string,
): void {
  oauthRoutes.post("/oauth/approve", async (c) => {
    const parsed = approveSchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) {
      return c.json({ error: "INVALID_INPUT", message: "Invalid approval payload." }, 400);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const pending = await c.env.DB.prepare(
      "SELECT r.*, c.client_name FROM mcp_oauth_requests r JOIN mcp_oauth_clients c ON c.client_id = r.client_id WHERE r.request_id = ? AND r.expires_at > ?",
    )
      .bind(parsed.data.requestId, nowIso)
      .first<McpRequestRow & { client_name: string }>();

    if (!pending) {
      return c.json({ error: "REQUEST_EXPIRED", message: "La solicitud de autorización expiró." }, 404);
    }

    const data = parsed.data;
    const grantedScope = resolveScopes(pending.scope, data.scope);
    if (!grantedScope) return c.json({ error: "invalid_scope" }, 400);
    let ownerVaultId: string;
    let wrappedJson: string;
    const grantId = crypto.randomUUID();
    const grantSecret = generateGrantSecret();

    if (data.mode === "dropbox") {
      let remoteMeta;
      try {
        const adapter = await createDropboxAdapter(data.dropboxRefreshToken, data.dropboxClientId);
        remoteMeta = await readDropboxVaultMeta(adapter);
      } catch {
        return c.json(
          {
            error: "DROPBOX_ERROR",
            message: "No se pudo leer vault-meta.json desde Dropbox. Revisa la conexión de Dropbox.",
          },
          400,
        );
      }

      if (!isOwnerVault(c.env, remoteMeta.vaultId)) {
        return c.json(
          {
            error: "OWNER_ONLY",
            message: "El acceso MCP de Gemini está restringido exclusivamente a la bóveda principal del propietario.",
          },
          403,
        );
      }

      const verifierBytes = fromBase64Url(data.authVerifier);
      let candidateHash: Uint8Array;
      try {
        candidateHash = await sha256(verifierBytes);
      } finally {
        wipeBytes(verifierBytes);
      }
      const expectedHash = fromBase64Url(remoteMeta.authVerifierHash);
      if (!bytesEqual(candidateHash, expectedHash)) {
        await logMcpAudit(c.env.DB, {
          vault_id: remoteMeta.vaultId,
          grant_id: null,
          tool_name: "oauth.approve",
          entity_type: null,
          action: "auth",
          status: "denied",
          detail: "INVALID_CREDENTIALS_DROPBOX",
        });
        return c.json({ error: "INVALID_CREDENTIALS", message: "Clave maestra incorrecta." }, 401);
      }

      ownerVaultId = remoteMeta.vaultId;
      wrappedJson = await wrapDelegatedBundle({
        bundle: {
          kind: "dropbox",
          dataKeyB64: data.dataKeyB64,
          dropboxRefreshToken: data.dropboxRefreshToken,
          dropboxClientId: data.dropboxClientId,
        },
        serverKekSecret: c.env.MCP_KEK_SECRET,
        grantSecret,
        grantId,
        vaultId: ownerVaultId,
      });
    } else {
      const accountKey = normalizeAccountKey(data.accountKey);
      const vault = await c.env.DB.prepare(
        "SELECT vault_id, account_key, salt, kdf_params_json, auth_verifier_hash, server_salt, totp_enabled, totp_secret_enc, recovery_codes_hash_json FROM vaults WHERE account_key = ?",
      )
        .bind(accountKey)
        .first<VaultRow>();

      if (!vault || !isOwnerVault(c.env, vault.vault_id)) {
        return c.json(
          {
            error: "OWNER_ONLY",
            message: "El acceso MCP de Gemini está restringido exclusivamente a la bóveda principal del propietario.",
          },
          403,
        );
      }

      const verifierOk = await verifyVaultAuthVerifier(
        data.authVerifier,
        vault.server_salt,
        vault.auth_verifier_hash,
      );
      if (!verifierOk) {
        await logMcpAudit(c.env.DB, {
          vault_id: vault.vault_id,
          grant_id: null,
          tool_name: "oauth.approve",
          entity_type: null,
          action: "auth",
          status: "denied",
          detail: "INVALID_CREDENTIALS",
        });
        return c.json({ error: "INVALID_CREDENTIALS", message: "Clave maestra incorrecta." }, 401);
      }

      const totpOk = await verifyOwnerTotp(c.env, vault, data.totpCode);
      if (!totpOk) {
        return c.json({ error: "TOTP_REQUIRED", message: "Código 2FA requerido o inválido." }, 401);
      }

      ownerVaultId = vault.vault_id;
      const rawDataKey = fromBase64Url(data.dataKeyB64);
      try {
        wrappedJson = await wrapDelegatedDataKey({
          rawDataKey,
          serverKekSecret: c.env.MCP_KEK_SECRET,
          grantSecret,
          grantId,
          vaultId: ownerVaultId,
        });
      } finally {
        wipeBytes(rawDataKey);
      }
    }

    const deletedReq = await c.env.DB.prepare("DELETE FROM mcp_oauth_requests WHERE request_id = ?")
      .bind(pending.request_id)
      .run();
    if (deletedReq.meta.changes !== 1) {
      return c.json({ error: "REQUEST_EXPIRED" }, 409);
    }

    const code = await issueSplitToken("code", grantSecret);
    const codeExpiresAt = new Date(now.getTime() + CODE_TTL_MS).toISOString();


    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO mcp_oauth_grants (grant_id, vault_id, client_id, client_name, scope, resource, wrapped_data_key_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(
        grantId,
        ownerVaultId,
        pending.client_id,
        pending.client_name,
        grantedScope,
        pending.resource,
        wrappedJson,
        nowIso,
      ),
      c.env.DB.prepare(
        "INSERT INTO mcp_oauth_codes (code_id_hash, grant_id, client_id, redirect_uri, code_challenge, code_challenge_method, scope, resource, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(
        code.idHash,
        grantId,
        pending.client_id,
        pending.redirect_uri,
        pending.code_challenge,
        pending.code_challenge_method,
        grantedScope,
        pending.resource,
        codeExpiresAt,
        nowIso,
      ),
    ]);

    await logMcpAudit(c.env.DB, {
      vault_id: ownerVaultId,
      grant_id: grantId,
      tool_name: "oauth.approve",
      entity_type: null,
      action: "auth",
      status: "ok",
      detail: `client=${pending.client_name} mode=${data.mode ?? "d1"}`,
    });

    const redirect = new URL(pending.redirect_uri);
    redirect.searchParams.set("code", code.token);
    redirect.searchParams.set("iss", getPublicOrigin(c.req.url, c.env));
    if (pending.state) redirect.searchParams.set("state", pending.state);

    return c.json({ redirectUrl: redirect.toString() });
  });

  oauthRoutes.post("/oauth/deny", async (c) => {
    const parsed = denySchema.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "INVALID_INPUT" }, 400);

    const pending = await c.env.DB.prepare("SELECT redirect_uri, state FROM mcp_oauth_requests WHERE request_id = ?")
      .bind(parsed.data.requestId)
      .first<Pick<McpRequestRow, "redirect_uri" | "state">>();
    if (!pending) return c.json({ error: "REQUEST_EXPIRED" }, 404);

    await c.env.DB.prepare("DELETE FROM mcp_oauth_requests WHERE request_id = ?")
      .bind(parsed.data.requestId)
      .run();

    const redirect = new URL(pending.redirect_uri);
    redirect.searchParams.set("error", "access_denied");
    redirect.searchParams.set("iss", getPublicOrigin(c.req.url, c.env));
    if (pending.state) redirect.searchParams.set("state", pending.state);
    return c.json({ redirectUrl: redirect.toString() });
  });
}
