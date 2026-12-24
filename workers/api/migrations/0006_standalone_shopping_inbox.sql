CREATE TABLE standalone_shopping_tokens(box_id TEXT PRIMARY KEY, read_token_hash TEXT UNIQUE NOT NULL, ingest_token_hash TEXT UNIQUE NOT NULL, rsa_public_key TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE standalone_sealed_inbox(id TEXT PRIMARY KEY, box_id TEXT NOT NULL REFERENCES standalone_shopping_tokens(box_id) ON DELETE CASCADE, envelope TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX standalone_shopping_queue ON standalone_sealed_inbox(box_id, expires);
