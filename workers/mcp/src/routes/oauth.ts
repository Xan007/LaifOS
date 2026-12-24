import {
  DEFAULT_KDF_PARAMS,
  bytesEqual,
  fromBase64Url,
  sha256,
  toBase64Url,
  wipeBytes,
} from "@laifos/crypto";
import { Hono } from "hono";
import { z } from "zod";
import { logMcpAudit } from "../security/audit.ts";
import {
  generateGrantSecret,
  hashOpaqueId,
  isAllowedRedirectUri,
  issueSplitToken,
  parseSplitToken,
  verifyPkceS256,
  wrapDelegatedBundle,
  wrapDelegatedDataKey,
} from "../security/split-key.ts";
import {
  fakeSaltForUnknownAccount,
  isOwnerVault,
  normalizeAccountKey,
  verifyOwnerTotp,
  verifyVaultAuthVerifier,
} from "../security/vault-auth.ts";
import type { Env, McpClientRow, McpCodeRow, McpGrantRow, McpRequestRow, VaultRow } from "../types.ts";
import { createDropboxAdapter, readDropboxVaultMeta } from "../vault/dropbox-repo.ts";

const REQUEST_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const ACCESS_TTL_SEC = 3600; // 1 hour
const REFRESH_TTL_SEC = 90 * 24 * 3600; // 90 days
const MAX_STATE_LEN = 8192; // Gemini sends opaque states >2000 chars

const DEFAULT_SCOPES = "laifos:read laifos:write";

function getPublicOrigin(reqUrl: string, env: Env): string {
  const configured = env.MCP_PUBLIC_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  return new URL(reqUrl).origin;
}

const dcrSchema = z
  .object({
    client_name: z.string().max(200).optional(),
    redirect_uris: z.array(z.string().url().max(2048)).min(1).max(20),
    token_endpoint_auth_method: z.string().max(64).optional(),
  })
  .passthrough();

const ownerParamsSchema = z.object({
  accountKey: z.string().trim().min(2).max(120),
});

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

export function buildWwwAuthenticateHeader(reqUrl: string, env: Env): string {
  const origin = getPublicOrigin(reqUrl, env);
  return `Bearer realm="LaifOS MCP", resource_metadata="${origin}/.well-known/oauth-protected-resource"`;
}

export const oauthRoutes = new Hono<{ Bindings: Env }>();

// RFC 9728 — OAuth Protected Resource Metadata (root and path-scoped)
oauthRoutes.get("/.well-known/oauth-protected-resource", (c) => {
  const origin = getPublicOrigin(c.req.url, c.env);
  return c.json({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ["laifos:read", "laifos:write"],
    bearer_methods_supported: ["header"],
  });
});

oauthRoutes.get("/.well-known/oauth-protected-resource/mcp", (c) => {
  const origin = getPublicOrigin(c.req.url, c.env);
  return c.json({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ["laifos:read", "laifos:write"],
    bearer_methods_supported: ["header"],
  });
});

// RFC 8414 + RFC 9207 — OAuth Authorization Server Metadata
const authServerMetadata = (reqUrl: string, env: Env) => {
  const origin = getPublicOrigin(reqUrl, env);
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: ["laifos:read", "laifos:write"],
    authorization_response_iss_parameter_supported: true,
  };
};

oauthRoutes.get("/.well-known/oauth-authorization-server", (c) =>
  c.json(authServerMetadata(c.req.url, c.env)),
);
oauthRoutes.get("/.well-known/openid-configuration", (c) =>
  c.json(authServerMetadata(c.req.url, c.env)),
);

// RFC 7591 — Dynamic Client Registration (strictly allowlisted to Google Gemini redirect URIs)
oauthRoutes.post("/oauth/register", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = dcrSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_client_metadata", error_description: "Invalid registration payload." }, 400);
  }
  for (const uri of parsed.data.redirect_uris) {
    if (!isAllowedRedirectUri(uri, c.env.MCP_EXTRA_REDIRECT_ORIGINS)) {
      return c.json(
        { error: "invalid_redirect_uri", error_description: "Redirect URI is not an allowed Gemini callback." },
        400,
      );
    }
  }

  const clientName = parsed.data.client_name?.trim() || "Google Gemini";
  const authMethod =
    parsed.data.token_endpoint_auth_method === "client_secret_basic" ||
    parsed.data.token_endpoint_auth_method === "client_secret_post"
      ? parsed.data.token_endpoint_auth_method
      : "none";
  const clientId = `laifos_mcp_${crypto.randomUUID().replace(/-/g, "")}`;
  const clientSecret = authMethod === "none" ? null : generateGrantSecret();
  const clientSecretHash = clientSecret ? await hashOpaqueId(clientSecret) : null;
  const now = new Date().toISOString();

  await c.env.DB.prepare(
    "INSERT INTO mcp_oauth_clients (client_id, client_secret_hash, client_name, redirect_uris_json, created_at) VALUES (?, ?, ?, ?, ?)",
  )
    .bind(clientId, clientSecretHash, clientName, JSON.stringify(parsed.data.redirect_uris), now)
    .run();

  return c.json(
    {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret, client_secret_expires_at: 0 } : {}),
      client_name: clientName,
      redirect_uris: parsed.data.redirect_uris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: authMethod,
    },
    201,
  );
});

// OAuth 2.1 Authorization Endpoint — redirects user browser to LaifOS PWA consent screen
oauthRoutes.get("/oauth/authorize", async (c) => {
  const params = new URL(c.req.url).searchParams;
  const responseType = params.get("response_type");
  const clientId = params.get("client_id")?.trim() ?? "";
  const redirectUri = params.get("redirect_uri")?.trim() ?? "";
  const state = params.get("state");
  const codeChallenge = params.get("code_challenge")?.trim() ?? "";
  const codeChallengeMethod = params.get("code_challenge_method")?.trim() ?? "";
  const scope = params.get("scope")?.trim() || DEFAULT_SCOPES;
  const resource = params.get("resource")?.trim() || null;

  if (responseType !== "code") {
    return c.json({ error: "unsupported_response_type" }, 400);
  }
  if (!clientId || !redirectUri || !codeChallenge || codeChallengeMethod !== "S256") {
    return c.json({ error: "invalid_request", error_description: "Missing required OAuth 2.1 PKCE parameters." }, 400);
  }
  if (state && state.length > MAX_STATE_LEN) {
    return c.json({ error: "invalid_request", error_description: "State exceeds maximum allowed length." }, 400);
  }
  if (!isAllowedRedirectUri(redirectUri, c.env.MCP_EXTRA_REDIRECT_ORIGINS)) {
    return c.json({ error: "invalid_request", error_description: "Disallowed redirect_uri." }, 400);
  }

  const client = await c.env.DB.prepare(
    "SELECT client_id, client_name, redirect_uris_json FROM mcp_oauth_clients WHERE client_id = ?",
  )
    .bind(clientId)
    .first<McpClientRow>();
  if (!client) {
    return c.json({ error: "invalid_client", error_description: "Unknown client_id." }, 400);
  }
  const registeredUris = JSON.parse(client.redirect_uris_json) as string[];
  if (!registeredUris.includes(redirectUri)) {
    return c.json({ error: "invalid_request", error_description: "redirect_uri does not match client." }, 400);
  }

  const requestId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + REQUEST_TTL_MS).toISOString();

  await c.env.DB.prepare(
    "INSERT INTO mcp_oauth_requests (request_id, client_id, redirect_uri, state, code_challenge, code_challenge_method, scope, resource, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(
      requestId,
      clientId,
      redirectUri,
      state,
      codeChallenge,
      codeChallengeMethod,
      scope,
      resource,
      expiresAt,
      now.toISOString(),
    )
    .run();

  const pwaOrigin = c.env.PWA_ORIGIN.replace(/\/+$/, "");
  const consentUrl = new URL(`${pwaOrigin}/oauth/mcp-consent`);
  consentUrl.searchParams.set("request_id", requestId);
  consentUrl.searchParams.set("mcp_origin", getPublicOrigin(c.req.url, c.env));
  return c.redirect(consentUrl.toString(), 302);
});

// Returns non-sensitive consent details for the PWA consent screen
oauthRoutes.get("/oauth/request/:requestId", async (c) => {
  const requestId = c.req.param("requestId");
  const now = new Date().toISOString();
  const req = await c.env.DB.prepare(
    "SELECT r.request_id, r.client_id, r.scope, r.resource, r.expires_at, c.client_name FROM mcp_oauth_requests r JOIN mcp_oauth_clients c ON c.client_id = r.client_id WHERE r.request_id = ? AND r.expires_at > ?",
  )
    .bind(requestId, now)
    .first<{
      request_id: string;
      client_id: string;
      scope: string;
      resource: string | null;
      expires_at: string;
      client_name: string;
    }>();

  if (!req) {
    return c.json({ error: "REQUEST_EXPIRED" }, 404);
  }
  return c.json({
    requestId: req.request_id,
    clientName: req.client_name,
    scope: req.scope,
    resource: req.resource,
    expiresAt: req.expires_at,
  });
});

// Returns KDF params for consent login without leaking vault existence
oauthRoutes.post("/oauth/owner-params", async (c) => {
  const parsed = ownerParamsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "INVALID_INPUT" }, 400);

  const accountKey = normalizeAccountKey(parsed.data.accountKey);
  const vault = await c.env.DB.prepare(
    "SELECT vault_id, salt, kdf_params_json, totp_enabled FROM vaults WHERE account_key = ?",
  )
    .bind(accountKey)
    .first<Pick<VaultRow, "vault_id" | "salt" | "kdf_params_json" | "totp_enabled">>();

  if (!vault || !isOwnerVault(c.env, vault.vault_id)) {
    return c.json({
      salt: await fakeSaltForUnknownAccount(c.env.SERVER_ENC_KEY, accountKey),
      kdfParams: DEFAULT_KDF_PARAMS,
      totpEnabled: false,
    });
  }

  return c.json({
    salt: vault.salt,
    kdfParams: JSON.parse(vault.kdf_params_json),
    totpEnabled: vault.totp_enabled === 1,
  });
});

// Owner approves OAuth consent with master key -> wraps delegated dataKey with Split-Key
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

    // STRICT OWNER-ONLY GATE: verify vaultId from Dropbox itself against MCP_OWNER_VAULT_ID
    if (!isOwnerVault(c.env, remoteMeta.vaultId)) {
      return c.json(
        {
          error: "OWNER_ONLY",
          message: "El acceso MCP de Gemini está restringido exclusivamente a la bóveda principal del propietario.",
        },
        403,
      );
    }

    // Verify possession of the exact master password via authVerifierHash in vault-meta.json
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

    // STRICT OWNER-ONLY GATE: Only the configured master vault_id can authorize MCP.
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

  // Consume pending request atomically so it cannot be replayed
  const deletedReq = await c.env.DB.prepare("DELETE FROM mcp_oauth_requests WHERE request_id = ?")
    .bind(pending.request_id)
    .run();
  if (deletedReq.meta.changes !== 1) {
    return c.json({ error: "REQUEST_EXPIRED" }, 409);
  }

  const code = await issueSplitToken("code", grantSecret);
  const codeExpiresAt = new Date(now.getTime() + CODE_TTL_MS).toISOString();
  const grantedScope = data.scope?.trim() || pending.scope;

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

// OAuth 2.1 Token Endpoint (authorization_code with PKCE S256 + refresh_token with rotation)
oauthRoutes.post("/oauth/token", async (c) => {
  const contentType = c.req.header("content-type") ?? "";
  let form: Record<string, string> = {};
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

  // Support RFC 6749 client_secret_basic in Authorization header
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
      return c.json({ error: "invalid_grant", error_description: "Malformed authorization code or PKCE verifier." }, 400);
    }

    const codeHash = await hashOpaqueId(split.tokenId);
    const codeRow = await c.env.DB.prepare(
      "SELECT * FROM mcp_oauth_codes WHERE code_id_hash = ?",
    )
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
        "UPDATE mcp_oauth_grants SET access_token_hash = ?, access_expires_at = ?, refresh_token_hash = ?, refresh_expires_at = ?, last_used_at = ? WHERE grant_id = ? AND revoked_at IS NULL",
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
    if (!split) {
      return c.json({ error: "invalid_grant" }, 400);
    }
    const refreshHash = await hashOpaqueId(split.tokenId);
    const grant = await c.env.DB.prepare(
      "SELECT * FROM mcp_oauth_grants WHERE refresh_token_hash = ? AND revoked_at IS NULL AND refresh_expires_at > ?",
    )
      .bind(refreshHash, nowIso)
      .first<McpGrantRow>();

    if (!grant || !isOwnerVault(c.env, grant.vault_id)) {
      return c.json({ error: "invalid_grant" }, 400);
    }

    const access = await issueSplitToken("access", split.grantSecret);
    const refresh = await issueSplitToken("refresh", split.grantSecret);
    const accessExpiresAt = new Date(now.getTime() + ACCESS_TTL_SEC * 1000).toISOString();
    const refreshExpiresAt = new Date(now.getTime() + REFRESH_TTL_SEC * 1000).toISOString();

    const updated = await c.env.DB.prepare(
      "UPDATE mcp_oauth_grants SET access_token_hash = ?, access_expires_at = ?, refresh_token_hash = ?, refresh_expires_at = ?, last_used_at = ? WHERE grant_id = ? AND refresh_token_hash = ? AND revoked_at IS NULL",
    )
      .bind(access.idHash, accessExpiresAt, refresh.idHash, refreshExpiresAt, nowIso, grant.grant_id, refreshHash)
      .run();

    if (updated.meta.changes !== 1) {
      return c.json({ error: "invalid_grant" }, 400);
    }

    return c.json({
      access_token: access.token,
      token_type: "Bearer",
      expires_in: ACCESS_TTL_SEC,
      refresh_token: refresh.token,
      scope: grant.scope,
    });
  }

  return c.json({ error: "unsupported_grant_type" }, 400);
});

export { toBase64Url };
