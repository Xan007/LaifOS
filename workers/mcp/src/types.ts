export interface Env {
  DB: D1Database;
  BLOBS: R2Bucket;
  /** Exact vault_id allowed to authorize and use this MCP server. All others get 403. */
  MCP_OWNER_VAULT_ID: string;
  /** Optional SHA-256(authVerifier) Base64URL hash for Dropbox-only owner Kill Switch auth. */
  MCP_OWNER_AUTH_VERIFIER_HASH?: string;
  /** 256-bit+ server secret half for Split-Key wrapping of delegated dataKey. */
  MCP_KEK_SECRET: string;
  /** Shared server key with laifos-api for decrypting vault TOTP secrets if 2FA is enabled. */
  SERVER_ENC_KEY: string;
  /** Frontend origin hosting /oauth/mcp-consent. */
  PWA_ORIGIN: string;
  /** Comma-separated allowed browser origins for consent/admin CORS. */
  ALLOWED_ORIGINS: string;
  /** Public HTTPS origin of this worker (e.g. https://laifos-mcp.<subdominio>.workers.dev). */
  MCP_PUBLIC_URL?: string;
  /** Optional comma-separated extra redirect origins (e.g. http://localhost:6274 for MCP Inspector). */
  MCP_EXTRA_REDIRECT_ORIGINS?: string;
}

export interface VaultRow {
  vault_id: string;
  account_key: string;
  salt: string;
  kdf_params_json: string;
  auth_verifier_hash: string;
  server_salt: string;
  totp_enabled: number;
  totp_secret_enc: string | null;
  recovery_codes_hash_json: string | null;
}

export interface SyncRecordRow {
  vault_id: string;
  record_id: string;
  entity_type: string;
  version: number;
  server_seq: number;
  updated_at: string;
  deleted_at: string | null;
  envelope_json: string;
}

export interface McpClientRow {
  client_id: string;
  client_secret_hash: string | null;
  client_name: string;
  redirect_uris_json: string;
  created_at: string;
}

export interface McpRequestRow {
  request_id: string;
  client_id: string;
  redirect_uri: string;
  state: string | null;
  code_challenge: string;
  code_challenge_method: string;
  scope: string;
  resource: string | null;
  expires_at: string;
  created_at: string;
}

export interface McpCodeRow {
  code_id_hash: string;
  grant_id: string;
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: string;
  scope: string;
  resource: string | null;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
}

export interface McpGrantRow {
  grant_id: string;
  vault_id: string;
  client_id: string;
  client_name: string;
  scope: string;
  resource: string | null;
  wrapped_data_key_json: string;
  access_token_hash: string | null;
  access_expires_at: string | null;
  refresh_token_hash: string | null;
  refresh_expires_at: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface McpAuditRow {
  id: string;
  vault_id: string;
  grant_id: string | null;
  tool_name: string;
  entity_type: string | null;
  action: "read" | "write" | "auth" | "revoke";
  status: "ok" | "error" | "denied";
  detail: string | null;
  created_at: string;
}
