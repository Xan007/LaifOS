import { resolveScopes } from "./scopes.ts";
import { DEFAULT_KDF_PARAMS, toBase64Url } from "@laifos/crypto";
import { Hono } from "hono";
import { z } from "zod";
import { generateGrantSecret, hashOpaqueId, isAllowedRedirectUri } from "../security/split-key.ts";
import { fakeSaltForUnknownAccount, isOwnerVault, normalizeAccountKey } from "../security/vault-auth.ts";
import type { Env, McpClientRow, VaultRow } from "../types.ts";
import { registerOAuthApprovalRoutes } from "./oauth-approve.ts";
import { registerOAuthTokenRoutes } from "./oauth-token.ts";

const REQUEST_TTL_MS = 10 * 60 * 1000;
const MAX_STATE_LEN = 8192;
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

export function buildWwwAuthenticateHeader(reqUrl: string, env: Env): string {
  const origin = getPublicOrigin(reqUrl, env);
  return `Bearer realm="LaifOS MCP", resource_metadata="${origin}/.well-known/oauth-protected-resource"`;
}

export const oauthRoutes = new Hono<{ Bindings: Env }>();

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

oauthRoutes.get("/oauth/authorize", async (c) => {
  const params = new URL(c.req.url).searchParams;
  const responseType = params.get("response_type");
  const clientId = params.get("client_id")?.trim() ?? "";
  const redirectUri = params.get("redirect_uri")?.trim() ?? "";
  const state = params.get("state");
  const codeChallenge = params.get("code_challenge")?.trim() ?? "";
  const codeChallengeMethod = params.get("code_challenge_method")?.trim() ?? "";
  const scope = resolveScopes(params.get("scope") ?? DEFAULT_SCOPES);
  if (!scope) return c.json({ error: "invalid_scope" }, 400);
  const resource = params.get("resource")?.trim() || null;

  if (responseType !== "code") return c.json({ error: "unsupported_response_type" }, 400);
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
  if (!client) return c.json({ error: "invalid_client", error_description: "Unknown client_id." }, 400);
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

  if (!req) return c.json({ error: "REQUEST_EXPIRED" }, 404);
  return c.json({
    requestId: req.request_id,
    clientName: req.client_name,
    scope: req.scope,
    resource: req.resource,
    expiresAt: req.expires_at,
  });
});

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

registerOAuthApprovalRoutes(oauthRoutes, getPublicOrigin);
registerOAuthTokenRoutes(oauthRoutes);

export { toBase64Url };
