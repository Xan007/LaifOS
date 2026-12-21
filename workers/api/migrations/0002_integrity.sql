ALTER TABLE vaults ADD COLUMN last_totp_step INTEGER NOT NULL DEFAULT -1;
ALTER TABLE sessions ADD COLUMN pending_totp_hash TEXT;
ALTER TABLE sessions ADD COLUMN pending_until INTEGER;
CREATE TABLE auth_limits (bucket TEXT PRIMARY KEY, until_ms INTEGER NOT NULL, attempts INTEGER NOT NULL);
CREATE INDEX auth_expiry ON auth_limits(until_ms);

CREATE TABLE sealed_scoped (
  id TEXT NOT NULL, vault_id TEXT NOT NULL REFERENCES vaults(vault_id) ON DELETE CASCADE,
  created_at TEXT NOT NULL, sealed_box_json TEXT NOT NULL, PRIMARY KEY(vault_id,id)
);
INSERT INTO sealed_scoped SELECT id,vault_id,created_at,sealed_box_json FROM sealed_queue;
DROP TABLE sealed_queue;
ALTER TABLE sealed_scoped RENAME TO sealed_queue;
CREATE INDEX idx_sealed_queue_vault_id ON sealed_queue(vault_id,created_at);

CREATE TABLE blobs_scoped (
  blob_id TEXT NOT NULL, vault_id TEXT NOT NULL REFERENCES vaults(vault_id) ON DELETE CASCADE,
  size_bytes INTEGER NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(vault_id,blob_id)
);
INSERT INTO blobs_scoped SELECT blob_id,vault_id,size_bytes,created_at FROM blobs_meta;
DROP TABLE blobs_meta;
ALTER TABLE blobs_scoped RENAME TO blobs_meta;

-- Reissue tied sequences above every existing cursor for that vault.
WITH ranked AS MATERIALIZED (
 SELECT rowid AS rid, MAX(server_seq) OVER (PARTITION BY vault_id) +
 ROW_NUMBER() OVER (PARTITION BY vault_id ORDER BY server_seq,record_id) AS seq,
 COUNT(*) OVER (PARTITION BY vault_id,server_seq) AS copies FROM sync_records
)
UPDATE sync_records SET server_seq = ranked.seq FROM ranked
WHERE sync_records.rowid = ranked.rid AND ranked.copies > 1;
CREATE UNIQUE INDEX unique_vault_seq ON sync_records(vault_id,server_seq);
