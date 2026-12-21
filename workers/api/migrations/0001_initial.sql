-- LaifOS zero-knowledge backend schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS vaults (
  vault_id TEXT PRIMARY KEY,
  account_key TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  kdf_params_json TEXT NOT NULL,
  sealed_box_public_key_json TEXT NOT NULL,
  auth_verifier_hash TEXT NOT NULL,
  server_salt TEXT NOT NULL,
  totp_enabled INTEGER NOT NULL DEFAULT 0,
  totp_secret_enc TEXT,
  recovery_codes_hash_json TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY,
  vault_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  device_label TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'full',
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (vault_id) REFERENCES vaults(vault_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_vault_id ON sessions(vault_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS sync_records (
  vault_id TEXT NOT NULL,
  record_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  version INTEGER NOT NULL,
  server_seq INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  envelope_json TEXT NOT NULL,
  PRIMARY KEY (vault_id, record_id),
  FOREIGN KEY (vault_id) REFERENCES vaults(vault_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sync_records_seq ON sync_records(vault_id, server_seq);

CREATE TABLE IF NOT EXISTS sealed_queue (
  id TEXT PRIMARY KEY,
  vault_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  sealed_box_json TEXT NOT NULL,
  FOREIGN KEY (vault_id) REFERENCES vaults(vault_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sealed_queue_vault_id ON sealed_queue(vault_id, created_at);

CREATE TABLE IF NOT EXISTS blobs_meta (
  blob_id TEXT PRIMARY KEY,
  vault_id TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (vault_id) REFERENCES vaults(vault_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_blobs_meta_vault_id ON blobs_meta(vault_id);
