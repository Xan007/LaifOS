-- LaifOS Gemini Remote MCP (OAuth 2.1 + Split-Key Delegated Vault + Audit Log)
-- Works with both Dropbox-backed vaults and D1-backed vaults (no FK to vaults table).

CREATE TABLE IF NOT EXISTS mcp_oauth_clients (
  client_id TEXT PRIMARY KEY,
  client_secret_hash TEXT,
  client_name TEXT NOT NULL,
  redirect_uris_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS mcp_oauth_requests (
  request_id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  state TEXT,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL,
  scope TEXT NOT NULL,
  resource TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_oauth_requests_expires ON mcp_oauth_requests(expires_at);

CREATE TABLE IF NOT EXISTS mcp_oauth_codes (
  code_id_hash TEXT PRIMARY KEY,
  grant_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  code_challenge TEXT NOT NULL,
  code_challenge_method TEXT NOT NULL,
  scope TEXT NOT NULL,
  resource TEXT,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_oauth_codes_grant ON mcp_oauth_codes(grant_id);

CREATE TABLE IF NOT EXISTS mcp_oauth_grants (
  grant_id TEXT PRIMARY KEY,
  vault_id TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_name TEXT NOT NULL,
  scope TEXT NOT NULL,
  resource TEXT,
  wrapped_data_key_json TEXT NOT NULL,
  access_token_hash TEXT UNIQUE,
  access_expires_at TEXT,
  refresh_token_hash TEXT UNIQUE,
  refresh_expires_at TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_mcp_oauth_grants_vault ON mcp_oauth_grants(vault_id, created_at);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_grants_access ON mcp_oauth_grants(access_token_hash);
CREATE INDEX IF NOT EXISTS idx_mcp_oauth_grants_refresh ON mcp_oauth_grants(refresh_token_hash);

CREATE TABLE IF NOT EXISTS mcp_audit_log (
  id TEXT PRIMARY KEY,
  vault_id TEXT NOT NULL,
  grant_id TEXT,
  tool_name TEXT NOT NULL,
  entity_type TEXT,
  action TEXT NOT NULL,
  status TEXT NOT NULL,
  detail TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mcp_audit_log_vault ON mcp_audit_log(vault_id, created_at);
