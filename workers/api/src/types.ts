export interface Env {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  DB: D1Database;
  BLOBS: R2Bucket;
  SERVER_ENC_KEY: string;
  ADMIN_ACCESS_KEY?: string;
  ALLOWED_ORIGINS?: string;
  AI_PROXY_BASES?: string;
  SINGLE_USER_MODE?: string;
}

export type SessionScope = "full" | "sealed_only";

export interface SessionInfo {
  readonly sessionId: string;
  readonly vaultId: string;
  readonly deviceId: string;
  readonly deviceLabel: string;
  readonly scope: SessionScope;
}

export interface AppVariables {
  session: SessionInfo;
}

export interface VaultRow {
  vault_id: string;
  account_key: string;
  salt: string;
  kdf_params_json: string;
  sealed_box_public_key_json: string;
  auth_verifier_hash: string;
  server_salt: string;
  totp_enabled: number;
  totp_secret_enc: string | null;
  recovery_codes_hash_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  session_id: string;
  vault_id: string;
  device_id: string;
  device_label: string;
  scope: SessionScope;
  token_hash: string;
  expires_at: string;
  last_seen_at: string;
  created_at: string;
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

export interface SealedQueueRow {
  id: string;
  vault_id: string;
  created_at: string;
  sealed_box_json: string;
}
